const prisma = require("../config/prisma");
const { AppError } = require("../utils/errors");
const { slugify } = require("../utils/helpers");
const { logAudit } = require("../utils/auditLogger");

function getRequestMeta(req) {
  return {
    partyId: req.party?.id || null,
    partyEmail: req.party?.email || null,
    ipAddress: req.ip || null,
    userAgent: req.get("user-agent") || null,
    requestId: req.requestId || null,
  };
}

function decimalToNumber(value) {
  return value == null ? null : Number(value);
}

function serializeTicketType(ticketType) {
  return {
    ...ticketType,
    price: decimalToNumber(ticketType.price),
    serviceFee: decimalToNumber(ticketType.serviceFee),
    available: Math.max((ticketType.quantity || 0) - (ticketType.sold || 0), 0),
  };
}

function serializeTerm(eventTerm) {
  return {
    id: eventTerm.term.id,
    name: eventTerm.term.name,
    slug: eventTerm.term.slug,
    icon: eventTerm.term.icon,
    color: eventTerm.term.color,
    taxonomy: {
      id: eventTerm.term.taxonomy.id,
      name: eventTerm.term.taxonomy.name,
      slug: eventTerm.term.taxonomy.slug,
    },
  };
}

function serializeEvent(event) {
  return {
    ...event,
    ticketTypes: (event.ticketTypes || []).map(serializeTicketType),
    feeConfigs: (event.feeConfigs || []).map((config) => ({
      ...config,
      valueOverride: decimalToNumber(config.valueOverride),
      feeType: config.feeType
        ? {
            ...config.feeType,
            value: decimalToNumber(config.feeType.value),
          }
        : null,
    })),
    promotions: (event.promotions || []).map((promotion) => ({
      ...promotion,
      value: decimalToNumber(promotion.value),
    })),
    terms: (event.terms || []).map(serializeTerm),
    paymentConfig: event.paymentConfig
      ? {
          ...event.paymentConfig,
          taxRate: event.paymentConfig.taxRate
            ? {
                ...event.paymentConfig.taxRate,
                rate: decimalToNumber(event.paymentConfig.taxRate.rate),
              }
            : null,
        }
      : null,
  };
}

function buildPublicStatusFilter(req) {
  return req.party ? { in: ["PUBLISHED", "PRESALE"] } : "PUBLISHED";
}

function buildDateFilter(query) {
  const dateFilter = {};
  if (query.dateFrom) {
    dateFilter.gte = new Date(query.dateFrom);
  }
  if (query.dateTo) {
    dateFilter.lte = new Date(query.dateTo);
  }
  return Object.keys(dateFilter).length ? dateFilter : undefined;
}

function buildEventWhere(query, req) {
  const where = {
    status: query.status || buildPublicStatusFilter(req),
  };

  if (!query.status) {
    where.date = { gte: new Date() };
  }

  const termFilters = [];
  if (query.category) {
    termFilters.push({ term: { slug: query.category, taxonomy: { slug: "category" } } });
  }
  if (query.city) {
    termFilters.push({ term: { slug: query.city, taxonomy: { slug: "city" } } });
  }
  if (query.audience) {
    termFilters.push({ term: { slug: query.audience, taxonomy: { slug: "audience" } } });
  }
  if (query.tag) {
    termFilters.push({ term: { slug: query.tag, taxonomy: { slug: "tag" } } });
  }

  if (termFilters.length) {
    where.AND = termFilters.map((filter) => ({ terms: { some: filter } }));
  }

  if (query.featured === "true") {
    where.isFeatured = true;
  }

  if (query.isFree !== undefined) {
    where.isFree = String(query.isFree) === "true";
  }

  const dateFilter = buildDateFilter(query);
  if (dateFilter) {
    where.date = {
      ...(where.date || {}),
      ...dateFilter,
    };
  }

  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: "insensitive" } },
      { description: { contains: query.search, mode: "insensitive" } },
      { synopsis: { contains: query.search, mode: "insensitive" } },
      { venueText: { contains: query.search, mode: "insensitive" } },
      { venue: { is: { name: { contains: query.search, mode: "insensitive" } } } },
      { organizerName: { contains: query.search, mode: "insensitive" } },
    ];
  }

  return where;
}

function eventInclude() {
  return {
    venue: true,
    ticketTypes: {
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { price: "asc" }],
    },
    terms: {
      orderBy: { sortOrder: "asc" },
      include: {
        term: {
          include: {
            taxonomy: true,
          },
        },
      },
    },
    schedules: {
      orderBy: { sortOrder: "asc" },
    },
    paymentConfig: {
      include: {
        taxRate: true,
      },
    },
    promotions: {
      where: {
        isActive: true,
        startsAt: { lte: new Date() },
        OR: [{ endsAt: null }, { endsAt: { gte: new Date() } }],
      },
      orderBy: { startsAt: "asc" },
    },
    feeConfigs: {
      where: { isActive: true },
      include: { feeType: true },
    },
  };
}

async function ensureUniqueSlug(baseSlug, ignoreId = null) {
  let slug = baseSlug;
  let suffix = 1;

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const existing = await prisma.event.findFirst({
      where: {
        slug,
        ...(ignoreId ? { id: { not: ignoreId } } : {}),
      },
      select: { id: true },
    });

    if (!existing) {
      return slug;
    }

    suffix += 1;
    slug = `${baseSlug}-${suffix}`;
  }
}

function sanitizeTicketTypeInput(ticketType) {
  return {
    name: ticketType.name,
    description: ticketType.description || null,
    price: ticketType.price,
    serviceFee: ticketType.serviceFee ?? 0,
    quantity: Number(ticketType.quantity || 0),
    sold: Number(ticketType.sold || 0),
    minPerOrder: Number(ticketType.minPerOrder || 1),
    maxPerOrder: Number(ticketType.maxPerOrder || 10),
    sortOrder: Number(ticketType.sortOrder || 0),
    color: ticketType.color || null,
    benefits: Array.isArray(ticketType.benefits) ? ticketType.benefits : [],
    saleStartsAt: ticketType.saleStartsAt ? new Date(ticketType.saleStartsAt) : null,
    saleEndsAt: ticketType.saleEndsAt ? new Date(ticketType.saleEndsAt) : null,
    isActive: ticketType.isActive !== false,
  };
}

async function listEvents(req, res, next) {
  try {
    const page = Math.max(Number(req.query.page || 1), 1);
    const limit = Math.min(Math.max(Number(req.query.limit || 12), 1), 48);
    const skip = (page - 1) * limit;
    const where = buildEventWhere(req.query, req);

    const [total, events] = await Promise.all([
      prisma.event.count({ where }),
      prisma.event.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ isFeatured: "desc" }, { date: "asc" }],
        include: eventInclude(),
      }),
    ]);

    res.status(200).json({
      events: events.map(serializeEvent),
      total,
      page,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    });
  } catch (error) {
    next(error);
  }
}

async function getFeaturedEvents(req, res, next) {
  try {
    const events = await prisma.event.findMany({
      where: {
        status: "PUBLISHED",
        isFeatured: true,
      },
      orderBy: { date: "asc" },
      take: 8,
      include: eventInclude(),
    });

    res.status(200).json({ data: events.map(serializeEvent) });
  } catch (error) {
    next(error);
  }
}

async function getPresaleEvents(req, res, next) {
  try {
    const events = await prisma.event.findMany({
      where: { status: "PRESALE" },
      orderBy: { date: "asc" },
      include: eventInclude(),
    });

    res.status(200).json({ data: events.map(serializeEvent) });
  } catch (error) {
    next(error);
  }
}

async function getEventFilters(_req, res, next) {
  try {
    const terms = await prisma.taxonomyTerm.findMany({
      where: {
        isActive: true,
        eventTerms: {
          some: {
            event: {
              status: "PUBLISHED",
            },
          },
        },
      },
      include: {
        taxonomy: true,
      },
      orderBy: [{ taxonomy: { name: "asc" } }, { sortOrder: "asc" }, { name: "asc" }],
    });

    const publishedEvents = await prisma.event.findMany({
      where: { status: "PUBLISHED" },
      select: { date: true },
      orderBy: { date: "asc" },
    });

    const byTaxonomy = {
      categories: terms.filter((term) => term.taxonomy.slug === "category"),
      cities: terms.filter((term) => term.taxonomy.slug === "city"),
      audiences: terms.filter((term) => term.taxonomy.slug === "audience"),
    };

    const monthsMap = new Map();
    for (const event of publishedEvents) {
      const date = new Date(event.date);
      const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
      if (!monthsMap.has(key)) {
        monthsMap.set(key, {
          year: date.getUTCFullYear(),
          month: date.getUTCMonth() + 1,
          label: new Intl.DateTimeFormat("es-EC", { month: "long", year: "numeric", timeZone: "UTC" }).format(date),
        });
      }
    }

    const serializeFilterTerm = (term) => ({
      id: term.id,
      name: term.name,
      slug: term.slug,
      icon: term.icon,
      color: term.color,
    });

    res.status(200).json({
      categories: byTaxonomy.categories.map(serializeFilterTerm),
      cities: byTaxonomy.cities.map(serializeFilterTerm),
      audiences: byTaxonomy.audiences.map(serializeFilterTerm),
      months: [...monthsMap.values()],
    });
  } catch (error) {
    next(error);
  }
}

async function getEventBySlug(req, res, next) {
  try {
    const event = await prisma.event.findUnique({
      where: { slug: req.params.slug },
      include: eventInclude(),
    });

    if (!event || (event.status !== "PUBLISHED" && event.status !== "PRESALE")) {
      throw new AppError("ORD_002");
    }

    if (event.status === "PRESALE" && !req.party) {
      throw new AppError("ORD_002");
    }

    res.status(200).json({ data: serializeEvent(event) });
  } catch (error) {
    next(error);
  }
}

async function createEvent(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const {
      ticketTypes = [],
      terms = [],
      schedules = [],
      paymentConfig,
      promotions = [],
      ...payload
    } = req.body;

    const baseSlug = slugify(payload.slug || payload.name);
    const slug = await ensureUniqueSlug(baseSlug);

    const event = await prisma.$transaction(async (tx) => tx.event.create({
      data: {
        name: payload.name,
        slug,
        description: payload.description,
        synopsis: payload.synopsis || null,
        imageUrl: payload.imageUrl,
        galleryUrls: Array.isArray(payload.galleryUrls) ? payload.galleryUrls : [],
        date: new Date(payload.date),
        time: payload.time,
        venueId: payload.venueId || null,
        venueText: payload.venueText || null,
        organizerName: payload.organizerName || null,
        notes: payload.notes || null,
        restrictions: payload.restrictions || null,
        minAge: payload.minAge ?? null,
        isFree: Boolean(payload.isFree),
        status: payload.status || "DRAFT",
        isFeatured: Boolean(payload.isFeatured),
        ticketTypes: {
          create: ticketTypes.map(sanitizeTicketTypeInput),
        },
        terms: {
          create: terms.map((termId, index) => ({ termId, sortOrder: index })),
        },
        schedules: {
          create: schedules.map((schedule, index) => ({
            label: schedule.label || null,
            startAt: new Date(schedule.startAt),
            endAt: schedule.endAt ? new Date(schedule.endAt) : null,
            doorsOpenAt: schedule.doorsOpenAt ? new Date(schedule.doorsOpenAt) : null,
            notes: schedule.notes || null,
            sortOrder: schedule.sortOrder ?? index,
          })),
        },
        paymentConfig: paymentConfig
          ? {
              create: {
                allowCard: paymentConfig.allowCard !== false,
                allowTransfer: paymentConfig.allowTransfer !== false,
                allowCash: paymentConfig.allowCash !== false,
                reserveMinutes: Number(paymentConfig.reserveMinutes || 15),
                taxRateId: paymentConfig.taxRateId || null,
              },
            }
          : undefined,
        promotions: {
          create: promotions.map((promotion) => ({
            code: promotion.code || null,
            name: promotion.name,
            description: promotion.description || null,
            discountType: promotion.discountType || "PERCENTAGE",
            value: promotion.value,
            startsAt: new Date(promotion.startsAt),
            endsAt: promotion.endsAt ? new Date(promotion.endsAt) : null,
            usageLimit: promotion.usageLimit ?? null,
            isActive: promotion.isActive !== false,
          })),
        },
      },
      include: eventInclude(),
    }));

    await logAudit({
      ...auditBase,
      action: "EVENT_CREATED",
      outcome: "SUCCESS",
      entityType: "Event",
      entityId: event.id,
      dataAfter: { id: event.id, slug: event.slug, status: event.status },
    });

    res.status(201).json({ data: serializeEvent(event) });
  } catch (error) {
    await logAudit({
      ...auditBase,
      action: "EVENT_CREATED",
      outcome: "FAILURE",
      entityType: "Event",
      errorCode: error.errorCode || "SYSTEM_500",
      errorDetail: error.message,
    });
    next(error);
  }
}

async function updateEvent(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const existing = await prisma.event.findUnique({
      where: { id: req.params.id },
      include: eventInclude(),
    });

    if (!existing) {
      throw new AppError("ORD_002");
    }

    const {
      ticketTypes,
      terms,
      schedules,
      paymentConfig,
      promotions,
      ...payload
    } = req.body;

    const slug = payload.slug || payload.name
      ? await ensureUniqueSlug(slugify(payload.slug || payload.name), req.params.id)
      : existing.slug;

    const event = await prisma.$transaction(async (tx) => {
      await tx.event.update({
        where: { id: req.params.id },
        data: {
          name: payload.name ?? existing.name,
          slug,
          description: payload.description ?? existing.description,
          synopsis: payload.synopsis ?? existing.synopsis,
          imageUrl: payload.imageUrl ?? existing.imageUrl,
          galleryUrls: payload.galleryUrls ?? existing.galleryUrls,
          date: payload.date ? new Date(payload.date) : existing.date,
          time: payload.time ?? existing.time,
          venueId: payload.venueId !== undefined ? payload.venueId : existing.venueId,
          venueText: payload.venueText !== undefined ? payload.venueText : existing.venueText,
          organizerName: payload.organizerName !== undefined ? payload.organizerName : existing.organizerName,
          notes: payload.notes !== undefined ? payload.notes : existing.notes,
          restrictions: payload.restrictions !== undefined ? payload.restrictions : existing.restrictions,
          minAge: payload.minAge !== undefined ? payload.minAge : existing.minAge,
          isFree: payload.isFree !== undefined ? Boolean(payload.isFree) : existing.isFree,
          status: payload.status ?? existing.status,
          isFeatured: payload.isFeatured !== undefined ? Boolean(payload.isFeatured) : existing.isFeatured,
        },
      });

      if (Array.isArray(ticketTypes)) {
        await tx.ticketType.deleteMany({ where: { eventId: req.params.id } });
        if (ticketTypes.length) {
          await tx.ticketType.createMany({
            data: ticketTypes.map((ticketType) => ({
              eventId: req.params.id,
              ...sanitizeTicketTypeInput(ticketType),
            })),
          });
        }
      }

      if (Array.isArray(terms)) {
        await tx.eventTerm.deleteMany({ where: { eventId: req.params.id } });
        if (terms.length) {
          await tx.eventTerm.createMany({
            data: terms.map((termId, index) => ({ eventId: req.params.id, termId, sortOrder: index })),
          });
        }
      }

      if (Array.isArray(schedules)) {
        await tx.eventSchedule.deleteMany({ where: { eventId: req.params.id } });
        if (schedules.length) {
          await tx.eventSchedule.createMany({
            data: schedules.map((schedule, index) => ({
              eventId: req.params.id,
              label: schedule.label || null,
              startAt: new Date(schedule.startAt),
              endAt: schedule.endAt ? new Date(schedule.endAt) : null,
              doorsOpenAt: schedule.doorsOpenAt ? new Date(schedule.doorsOpenAt) : null,
              notes: schedule.notes || null,
              sortOrder: schedule.sortOrder ?? index,
            })),
          });
        }
      }

      if (paymentConfig) {
        await tx.eventPaymentConfig.upsert({
          where: { eventId: req.params.id },
          update: {
            allowCard: paymentConfig.allowCard !== false,
            allowTransfer: paymentConfig.allowTransfer !== false,
            allowCash: paymentConfig.allowCash !== false,
            reserveMinutes: Number(paymentConfig.reserveMinutes || 15),
            taxRateId: paymentConfig.taxRateId || null,
          },
          create: {
            eventId: req.params.id,
            allowCard: paymentConfig.allowCard !== false,
            allowTransfer: paymentConfig.allowTransfer !== false,
            allowCash: paymentConfig.allowCash !== false,
            reserveMinutes: Number(paymentConfig.reserveMinutes || 15),
            taxRateId: paymentConfig.taxRateId || null,
          },
        });
      }

      if (Array.isArray(promotions)) {
        await tx.promotion.deleteMany({ where: { eventId: req.params.id } });
        if (promotions.length) {
          await tx.promotion.createMany({
            data: promotions.map((promotion) => ({
              eventId: req.params.id,
              code: promotion.code || null,
              name: promotion.name,
              description: promotion.description || null,
              discountType: promotion.discountType || "PERCENTAGE",
              value: promotion.value,
              startsAt: new Date(promotion.startsAt),
              endsAt: promotion.endsAt ? new Date(promotion.endsAt) : null,
              usageLimit: promotion.usageLimit ?? null,
              isActive: promotion.isActive !== false,
            })),
          });
        }
      }

      return tx.event.findUnique({
        where: { id: req.params.id },
        include: eventInclude(),
      });
    });

    res.status(200).json({ data: serializeEvent(event) });
  } catch (error) {
    next(error);
  }
}

async function togglePublish(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const existing = await prisma.event.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new AppError("ORD_002");
    }

    const nextStatus = existing.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
    const event = await prisma.event.update({
      where: { id: req.params.id },
      data: { status: nextStatus },
      include: eventInclude(),
    });

    await logAudit({
      ...auditBase,
      action: "EVENT_PUBLISHED",
      outcome: "SUCCESS",
      entityType: "Event",
      entityId: event.id,
      dataBefore: { status: existing.status },
      dataAfter: { status: event.status },
    });

    res.status(200).json({ data: serializeEvent(event) });
  } catch (error) {
    next(error);
  }
}

async function toggleFeatured(req, res, next) {
  try {
    const existing = await prisma.event.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new AppError("ORD_002");
    }

    const event = await prisma.event.update({
      where: { id: req.params.id },
      data: { isFeatured: req.body.isFeatured !== undefined ? Boolean(req.body.isFeatured) : !existing.isFeatured },
      include: eventInclude(),
    });

    res.status(200).json({ data: serializeEvent(event) });
  } catch (error) {
    next(error);
  }
}

async function deleteEvent(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const existing = await prisma.event.findUnique({
      where: { id: req.params.id },
      include: {
        ticketTypes: {
          include: {
            tickets: {
              include: {
                order: true,
              },
            },
          },
        },
      },
    });

    if (!existing) {
      throw new AppError("ORD_002");
    }

    const hasPaidOrders = existing.ticketTypes.some((ticketType) =>
      ticketType.tickets.some((ticket) => ticket.order.status === "PAID"),
    );

    if (hasPaidOrders) {
      const cancelled = await prisma.event.update({
        where: { id: req.params.id },
        data: { status: "CANCELLED" },
        include: eventInclude(),
      });

      await logAudit({
        ...auditBase,
        action: "EVENT_CANCELLED",
        outcome: "SUCCESS",
        entityType: "Event",
        entityId: cancelled.id,
        dataBefore: { status: existing.status },
        dataAfter: { status: cancelled.status },
      });

      return res.status(200).json({ data: serializeEvent(cancelled), deleted: false, cancelled: true });
    }

    await prisma.$transaction(async (tx) => {
      await tx.eventTerm.deleteMany({ where: { eventId: req.params.id } });
      await tx.eventSchedule.deleteMany({ where: { eventId: req.params.id } });
      await tx.eventPaymentConfig.deleteMany({ where: { eventId: req.params.id } });
      await tx.promotion.deleteMany({ where: { eventId: req.params.id } });
      await tx.ticketType.deleteMany({ where: { eventId: req.params.id } });
      await tx.event.delete({ where: { id: req.params.id } });
    });

    await logAudit({
      ...auditBase,
      action: "EVENT_CANCELLED",
      outcome: "SUCCESS",
      entityType: "Event",
      entityId: existing.id,
      dataBefore: { id: existing.id, status: existing.status },
      dataAfter: null,
    });

    res.status(200).json({ success: true, deleted: true });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listEvents,
  getFeaturedEvents,
  getPresaleEvents,
  getEventFilters,
  getEventBySlug,
  createEvent,
  updateEvent,
  togglePublish,
  toggleFeatured,
  deleteEvent,
};


