const prisma = require("../config/prisma");
const emailService = require("../services/emailService");
const { AppError } = require("../utils/errors");
const { logAudit } = require("../utils/auditLogger");
const { sanitizeParty } = require("../utils/helpers");

function getRequestMeta(req) {
  return {
    partyId: req.party?.id || null,
    partyEmail: req.party?.email || null,
    ipAddress: req.ip || null,
    userAgent: req.get("user-agent") || null,
    requestId: req.requestId || null,
  };
}

function toNumber(value) {
  return value == null ? 0 : Number(value);
}

function customerRole(party) {
  return (party?.roles || []).find((role) => role.roleDefinition?.code === "CUSTOMER") || null;
}

async function loadCustomerParty(partyId) {
  return prisma.party.findUnique({
    where: { id: partyId },
    include: {
      person: true,
      organization: true,
      roles: {
        include: {
          roleDefinition: true,
          customerProfile: true,
        },
      },
    },
  });
}

function serializeOrder(order) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    subtotal: order.subtotal,
    feesTotal: order.feesTotal,
    taxTotal: order.taxTotal,
    total: order.total,
    status: order.status,
    paymentMethod: order.paymentMethod,
    channel: order.channel,
    buyerName: order.buyerName,
    buyerEmail: order.buyerEmail,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    invoiceStatus: order.invoice?.status || null,
    tickets: (order.tickets || []).map((ticket) => ({
      id: ticket.id,
      qrCode: ticket.qrCode,
      qrImageBase64: ticket.qrImageBase64,
      holderName: ticket.holderName,
      seatInfo: ticket.seatInfo,
      status: ticket.status,
      scannedAt: ticket.scannedAt,
      ticketType: ticket.ticketType
        ? {
            id: ticket.ticketType.id,
            name: ticket.ticketType.name,
            event: ticket.ticketType.event
              ? {
                  id: ticket.ticketType.event.id,
                  name: ticket.ticketType.event.name,
                  slug: ticket.ticketType.event.slug,
                  date: ticket.ticketType.event.date,
                  venueText: ticket.ticketType.event.venueText,
                }
              : null,
          }
        : null,
    })),
  };
}

async function getProfile(req, res, next) {
  try {
    const party = await loadCustomerParty(req.party.id);
    if (!party) {
      throw new AppError("AUTH_003");
    }

    const profile = customerRole(party)?.customerProfile || null;
    const ordersAgg = await prisma.order.aggregate({
      where: { partyId: party.id, status: "PAID" },
      _count: { _all: true },
      _sum: { total: true },
      _max: { createdAt: true },
    });

    res.status(200).json({
      party: sanitizeParty(party),
      customerProfile: profile,
      stats: {
        totalOrders: profile?.totalOrders ?? ordersAgg._count._all,
        totalSpent: profile?.totalSpent ?? ordersAgg._sum.total ?? 0,
        lastPurchaseAt: profile?.lastPurchaseAt ?? ordersAgg._max.createdAt ?? null,
      },
    });
  } catch (error) {
    next(error);
  }
}

async function updateProfile(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const before = await loadCustomerParty(req.party.id);
    if (!before) {
      throw new AppError("AUTH_003");
    }

    const updated = await prisma.$transaction(async (tx) => {
      const party = await tx.party.update({
        where: { id: req.party.id },
        data: {
          ...(req.body.displayName !== undefined ? { displayName: req.body.displayName || before.displayName } : {}),
          ...(req.body.email !== undefined ? { email: req.body.email || null } : {}),
          ...(req.body.phone !== undefined ? { phone: req.body.phone || null } : {}),
          ...(req.body.phoneIsWhatsapp !== undefined ? { phoneIsWhatsapp: Boolean(req.body.phoneIsWhatsapp) } : {}),
          ...(req.body.address !== undefined ? { address: req.body.address || null } : {}),
          ...(req.body.city !== undefined ? { city: req.body.city || null } : {}),
          ...(req.body.province !== undefined ? { province: req.body.province || null } : {}),
          ...(req.body.country !== undefined ? { country: req.body.country || "EC" } : {}),
        },
      });

      if (before.person) {
        await tx.naturalPerson.update({
          where: { partyId: req.party.id },
          data: {
            ...(req.body.firstName !== undefined ? { firstName: req.body.firstName } : {}),
            ...(req.body.middleName !== undefined ? { middleName: req.body.middleName || null } : {}),
            ...(req.body.lastName !== undefined ? { lastName: req.body.lastName } : {}),
            ...(req.body.secondLastName !== undefined ? { secondLastName: req.body.secondLastName || null } : {}),
            ...(req.body.birthDate !== undefined ? { birthDate: req.body.birthDate ? new Date(req.body.birthDate) : null } : {}),
            ...(req.body.gender !== undefined ? { gender: req.body.gender || null } : {}),
            ...(req.body.nationality !== undefined ? { nationality: req.body.nationality || "EC" } : {}),
            ...(req.body.phoneSecondary !== undefined ? { phoneSecondary: req.body.phoneSecondary || null } : {}),
          },
        });
      }

      if (before.organization) {
        await tx.legalEntity.update({
          where: { partyId: req.party.id },
          data: {
            ...(req.body.tradeName !== undefined ? { tradeName: req.body.tradeName || null } : {}),
            ...(req.body.website !== undefined ? { website: req.body.website || null } : {}),
            ...(req.body.fiscalAddress !== undefined ? { fiscalAddress: req.body.fiscalAddress || null } : {}),
            ...(req.body.fiscalCity !== undefined ? { fiscalCity: req.body.fiscalCity || null } : {}),
          },
        });
      }

      return party;
    });

    const after = await loadCustomerParty(req.party.id);

    await logAudit({
      ...auditBase,
      action: "PARTY_UPDATED",
      outcome: "SUCCESS",
      entityType: "Party",
      entityId: req.party.id,
      dataBefore: sanitizeParty(before),
      dataAfter: sanitizeParty(after),
    });

    res.status(200).json({ success: true, party: sanitizeParty(after), updatedPartyId: updated.id });
  } catch (error) {
    next(error);
  }
}

async function updatePreferences(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const party = await loadCustomerParty(req.party.id);
    if (!party) {
      throw new AppError("AUTH_003");
    }

    const role = customerRole(party);
    if (!role?.customerProfile) {
      throw new AppError("AUTH_005", { reason: "CUSTOMER_PROFILE_MISSING" });
    }

    const before = role.customerProfile;
    const updated = await prisma.customerProfile.update({
      where: { partyRoleId: role.id },
      data: {
        ...(req.body.favoriteCategories !== undefined ? { favoriteCategories: req.body.favoriteCategories || [] } : {}),
        ...(req.body.favoriteCities !== undefined ? { favoriteCities: req.body.favoriteCities || [] } : {}),
        ...(req.body.receivePresaleAlerts !== undefined ? { receivePresaleAlerts: Boolean(req.body.receivePresaleAlerts) } : {}),
        ...(req.body.receiveRecommendations !== undefined ? { receiveRecommendations: Boolean(req.body.receiveRecommendations) } : {}),
        ...(req.body.receiveBirthdayOffers !== undefined ? { receiveBirthdayOffers: Boolean(req.body.receiveBirthdayOffers) } : {}),
        ...(req.body.notificationPreference !== undefined ? { notificationPreference: req.body.notificationPreference } : {}),
        ...(req.body.whatsappNumber !== undefined ? { whatsappNumber: req.body.whatsappNumber || null } : {}),
        ...(req.body.smsNumber !== undefined ? { smsNumber: req.body.smsNumber || null } : {}),
      },
    });

    await logAudit({
      ...auditBase,
      action: "PARTY_UPDATED",
      outcome: "SUCCESS",
      entityType: "CustomerProfile",
      entityId: updated.id,
      dataBefore: before,
      dataAfter: updated,
    });

    res.status(200).json({ success: true, customerProfile: updated });
  } catch (error) {
    next(error);
  }
}

async function getOrders(req, res, next) {
  try {
    const page = Math.max(Number(req.query.page || 1), 1);
    const limit = Math.min(Math.max(Number(req.query.limit || 20), 1), 100);
    const skip = (page - 1) * limit;

    const where = {
      partyId: req.party.id,
      ...(req.query.status ? { status: req.query.status } : {}),
    };

    const [total, data] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          invoice: true,
          transferValidation: true,
          tickets: {
            include: {
              ticketType: {
                include: {
                  event: true,
                },
              },
            },
          },
        },
      }),
    ]);

    res.status(200).json({
      data: data.map(serializeOrder),
      total,
      page,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    });
  } catch (error) {
    next(error);
  }
}

async function getTickets(req, res, next) {
  try {
    const now = new Date();
    const tickets = await prisma.ticket.findMany({
      where: { order: { partyId: req.party.id } },
      include: {
        order: true,
        ticketType: {
          include: {
            event: true,
          },
        },
      },
      orderBy: [{ ticketType: { event: { date: "asc" } } }, { createdAt: "desc" }],
    });

    const future = [];
    const past = [];

    tickets.forEach((ticket) => {
      const item = {
        id: ticket.id,
        qrCode: ticket.qrCode,
        qrImageBase64: ticket.qrImageBase64,
        holderName: ticket.holderName || ticket.order.buyerName,
        seatInfo: ticket.seatInfo,
        status: ticket.status,
        scannedAt: ticket.scannedAt,
        scannedGate: ticket.scannedGate,
        orderNumber: ticket.order.orderNumber,
        event: {
          id: ticket.ticketType.event.id,
          name: ticket.ticketType.event.name,
          slug: ticket.ticketType.event.slug,
          date: ticket.ticketType.event.date,
          venueText: ticket.ticketType.event.venueText,
        },
        ticketType: {
          id: ticket.ticketType.id,
          name: ticket.ticketType.name,
        },
      };

      if (new Date(ticket.ticketType.event.date) >= now) {
        future.push(item);
      } else {
        past.push(item);
      }
    });

    res.status(200).json({ data: [...future, ...past], total: tickets.length });
  } catch (error) {
    next(error);
  }
}

async function getInvoices(req, res, next) {
  try {
    const data = await prisma.electronicInvoice.findMany({
      where: {
        partyId: req.party.id,
      },
      include: {
        order: {
          include: {
            tickets: {
              include: {
                ticketType: {
                  include: {
                    event: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const serialized = data.map((invoice) => ({
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      accessKey: invoice.accessKey,
      authorizationNumber: invoice.authorizationNumber,
      status: invoice.status,
      xmlUrl: invoice.xmlUrl,
      pdfUrl: invoice.pdfUrl,
      issuedAt: invoice.issuedAt,
      authorizedAt: invoice.authorizedAt,
      createdAt: invoice.createdAt,
      buyerName: invoice.buyerName,
      buyerIdType: invoice.buyerIdType,
      buyerId: invoice.buyerId,
      order: invoice.order
        ? {
            id: invoice.order.id,
            orderNumber: invoice.order.orderNumber,
            total: invoice.order.total,
            buyerName: invoice.order.buyerName,
            buyerEmail: invoice.order.buyerEmail,
            createdAt: invoice.order.createdAt,
            event:
              invoice.order.tickets?.[0]?.ticketType?.event
                ? {
                    id: invoice.order.tickets[0].ticketType.event.id,
                    name: invoice.order.tickets[0].ticketType.event.name,
                    slug: invoice.order.tickets[0].ticketType.event.slug,
                    date: invoice.order.tickets[0].ticketType.event.date,
                    venueText: invoice.order.tickets[0].ticketType.event.venueText,
                  }
                : null,
          }
        : null,
    }));

    res.status(200).json({ data: serialized, total: serialized.length });
  } catch (error) {
    next(error);
  }
}

async function getRecommendations(req, res, next) {
  try {
    const party = await loadCustomerParty(req.party.id);
    if (!party) {
      throw new AppError("AUTH_003");
    }

    const role = customerRole(party);
    const profile = role?.customerProfile || null;

    const purchasedTickets = await prisma.ticket.findMany({
      where: { order: { partyId: req.party.id } },
      include: {
        ticketType: {
          include: {
            event: {
              include: {
                terms: {
                  include: {
                    term: {
                      include: {
                        taxonomy: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    const purchasedEventIds = new Set();
    const categorySlugs = new Set(profile?.favoriteCategories || []);
    const citySlugs = new Set(profile?.favoriteCities || []);

    purchasedTickets.forEach((ticket) => {
      const event = ticket.ticketType?.event;
      if (!event) return;
      purchasedEventIds.add(event.id);
      (event.terms || []).forEach((eventTerm) => {
        const taxonomySlug = eventTerm.term?.taxonomy?.slug;
        if (taxonomySlug === "category") categorySlugs.add(eventTerm.term.slug);
        if (taxonomySlug === "city") citySlugs.add(eventTerm.term.slug);
      });
    });

    const now = new Date();
    const orClauses = [];

    if (categorySlugs.size) {
      orClauses.push({
        terms: {
          some: {
            term: {
              taxonomy: { slug: "category" },
              slug: { in: [...categorySlugs] },
            },
          },
        },
      });
    }

    if (citySlugs.size) {
      orClauses.push({
        terms: {
          some: {
            term: {
              taxonomy: { slug: "city" },
              slug: { in: [...citySlugs] },
            },
          },
        },
      });
    }

    const where = {
      status: "PUBLISHED",
      date: { gte: now },
      ...(purchasedEventIds.size ? { id: { notIn: [...purchasedEventIds] } } : {}),
      ...(orClauses.length ? { OR: orClauses } : {}),
    };

    const data = await prisma.event.findMany({
      where,
      take: 6,
      orderBy: [{ isFeatured: "desc" }, { date: "asc" }],
      include: {
        venue: true,
        terms: {
          include: {
            term: {
              include: {
                taxonomy: true,
              },
            },
          },
        },
        ticketTypes: true,
      },
    });

    res.status(200).json({ data, total: data.length, basis: { favoriteCategories: [...categorySlugs], favoriteCities: [...citySlugs] } });
  } catch (error) {
    next(error);
  }
}

async function requestDeletion(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const before = await prisma.party.findUnique({ where: { id: req.party.id } });
    if (!before) {
      throw new AppError("AUTH_003");
    }

    const updated = await prisma.party.update({
      where: { id: req.party.id },
      data: { status: "DELETION_REQUESTED" },
    });

    await emailService.sendCriticalAlert("PARTY_DELETION_REQUESTED", {
      partyId: req.party.id,
      email: req.party.email,
      requestId: req.requestId,
    }).catch(() => null);

    await logAudit({
      ...auditBase,
      action: "PARTY_DELETION_REQUESTED",
      outcome: "SUCCESS",
      entityType: "Party",
      entityId: updated.id,
      dataBefore: { status: before.status },
      dataAfter: { status: updated.status },
    });

    res.status(200).json({ success: true, status: updated.status });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getProfile,
  updateProfile,
  updatePreferences,
  getOrders,
  getTickets,
  getInvoices,
  getRecommendations,
  requestDeletion,
};
