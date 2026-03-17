const { Prisma } = require("@prisma/client");
const { v4: uuidv4 } = require("uuid");

const prisma = require("../config/prisma");
const { AppError } = require("../utils/errors");
const { logAudit } = require("../utils/auditLogger");
const { calculatePricing, validatePromoCode } = require("../services/pricingService");
const { generateQR } = require("../services/qrService");
const payphoneService = require("../services/payphoneService");
const datafastService = require("../services/datafastService");
const deunaService = require("../services/deunaService");
const notificationService = require("../services/notificationService");
const sriService = require("../services/sriService");
const transferValidationService = require("../services/transferValidationService");

function toNumber(value) {
  return value == null ? 0 : Number(value);
}

function roundMoney(value) {
  return Number((Math.round((Number(value) + Number.EPSILON) * 100) / 100).toFixed(2));
}

function toDecimal(value) {
  return new Prisma.Decimal(roundMoney(value));
}

function getRequestMeta(req) {
  return {
    partyId: req.party?.id || null,
    partyEmail: req.party?.email || req.body?.buyerEmail || null,
    ipAddress: req.ip || null,
    userAgent: req.get("user-agent") || null,
    requestId: req.requestId || null,
  };
}

function buildBankDetails(orderNumber) {
  return {
    bankName: process.env.BANCO_NOMBRE || "Banco Pichincha",
    accountNumber: process.env.BANCO_CUENTA || "2200123456",
    accountType: process.env.BANCO_TIPO || "Cuenta Corriente",
    accountHolder: process.env.EMPRESA_NOMBRE || "Tu Empresa",
    ruc: process.env.EMPRESA_RUC || "0999999999001",
    reference: orderNumber,
  };
}

function mapBuyerIdType(buyerIdType, party) {
  if (buyerIdType) {
    if (buyerIdType === "CEDULA") return "05";
    if (buyerIdType === "PASSPORT") return "06";
    if (buyerIdType === "RUC" || buyerIdType === "RUC_NATURAL") return "04";
  }

  if (party?.organization?.ruc) {
    return "04";
  }
  if (party?.person?.idType === "CEDULA") {
    return "05";
  }
  if (party?.person?.idType === "PASSPORT") {
    return "06";
  }
  if (party?.person?.idType === "RUC_NATURAL") {
    return "04";
  }

  return "07";
}

function buildTicketHolders(ticketSelections = [], buyerName) {
  const holders = [];

  for (const selection of ticketSelections) {
    const quantity = Number(selection.quantity || 0);
    const holderNames = Array.isArray(selection.holderNames) ? selection.holderNames : [];

    for (let index = 0; index < quantity; index += 1) {
      holders.push({
        ticketTypeId: selection.ticketTypeId,
        holderName: holderNames[index] || buyerName || null,
      });
    }
  }

  return holders;
}

async function generateOrderNumber(tx) {
  const year = new Date().getUTCFullYear();
  const count = await tx.order.count({
    where: {
      createdAt: {
        gte: new Date(Date.UTC(year, 0, 1, 0, 0, 0)),
        lt: new Date(Date.UTC(year + 1, 0, 1, 0, 0, 0)),
      },
    },
  });

  return `ORD-${year}-${String(count + 1).padStart(5, "0")}`;
}

async function ensureCustomerRole(tx, partyId) {
  const customerRole = await tx.roleDefinition.findUnique({ where: { code: "CUSTOMER" } });
  if (!customerRole) {
    throw new AppError("SYSTEM_500");
  }

  const existing = await tx.partyRole.findFirst({
    where: {
      partyId,
      roleDefinitionId: customerRole.id,
    },
  });

  if (existing) {
    return existing;
  }

  return tx.partyRole.create({
    data: {
      partyId,
      roleDefinitionId: customerRole.id,
      isActive: true,
      customerProfile: {
        create: {
          favoriteCategories: [],
          favoriteCities: [],
        },
      },
    },
  });
}

async function findOrCreateBuyerParty(tx, payload, reqParty = null) {
  if (reqParty?.id) {
    await ensureCustomerRole(tx, reqParty.id);
    return tx.party.findUnique({
      where: { id: reqParty.id },
      include: {
        person: true,
        organization: true,
      },
    });
  }

  const email = String(payload.buyerEmail || "").trim().toLowerCase();
  let party = await tx.party.findUnique({
    where: { email },
    include: {
      person: true,
      organization: true,
    },
  });

  if (!party) {
    party = await tx.party.create({
      data: {
        partyType: "PERSON",
        displayName: payload.buyerName,
        email,
        phone: payload.buyerPhone || null,
        phoneIsWhatsapp: false,
        status: "ACTIVE",
      },
      include: {
        person: true,
        organization: true,
      },
    });
  } else {
    party = await tx.party.update({
      where: { id: party.id },
      data: {
        displayName: payload.buyerName || party.displayName,
        phone: payload.buyerPhone || party.phone,
      },
      include: {
        person: true,
        organization: true,
      },
    });
  }

  await ensureCustomerRole(tx, party.id);
  return party;
}

function serializeTicket(ticket) {
  return {
    id: ticket.id,
    qrCode: ticket.qrCode,
    qrImageBase64: ticket.qrImageBase64,
    holderName: ticket.holderName,
    seatInfo: ticket.seatInfo,
    status: ticket.status,
    ticketType: ticket.ticketType
      ? {
          id: ticket.ticketType.id,
          name: ticket.ticketType.name,
          description: ticket.ticketType.description,
          price: toNumber(ticket.ticketType.price),
          serviceFee: toNumber(ticket.ticketType.serviceFee),
        }
      : null,
  };
}

function serializeOrder(order) {
  const firstTicket = order.tickets?.[0];
  const event = firstTicket?.ticketType?.event;

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    channel: order.channel,
    buyerName: order.buyerName,
    buyerEmail: order.buyerEmail,
    buyerPhone: order.buyerPhone,
    buyerIdNumber: order.buyerIdNumber,
    subtotal: toNumber(order.subtotal),
    feesTotal: toNumber(order.feesTotal),
    taxTotal: toNumber(order.taxTotal),
    total: toNumber(order.total),
    status: order.status,
    paymentMethod: order.paymentMethod,
    createdAt: order.createdAt,
    transferRef: order.transferRef,
    transferBank: order.transferBank,
    shiftId: order.shiftId || null,
    event: event
      ? {
          id: event.id,
          slug: event.slug,
          name: event.name,
          date: event.date,
          time: event.time,
          venue: event.venue?.name || event.venueText || null,
          venueText: event.venueText || event.venue?.name || null,
          imageUrl: event.imageUrl,
          paymentConfig: event.paymentConfig
            ? {
                allowCard: event.paymentConfig.allowCard,
                allowTransfer: event.paymentConfig.allowTransfer,
                allowCash: event.paymentConfig.allowCash,
                reserveMinutes: event.paymentConfig.reserveMinutes,
                taxRate: event.paymentConfig.taxRate
                  ? {
                      id: event.paymentConfig.taxRate.id,
                      name: event.paymentConfig.taxRate.name,
                      rate: toNumber(event.paymentConfig.taxRate.rate),
                    }
                  : null,
              }
            : null,
        }
      : null,
    bankDetails: order.paymentMethod === "TRANSFER" || order.status === "AWAITING_TRANSFER"
      ? buildBankDetails(order.orderNumber)
      : null,
    tickets: (order.tickets || []).map(serializeTicket),
    feeDetails: (order.feeDetails || []).map((detail) => ({
      id: detail.id,
      name: detail.name,
      code: detail.code,
      amount: toNumber(detail.amount),
      isTax: detail.isTax,
      isVisible: detail.isVisible,
    })),
    invoice: order.invoice
      ? {
          id: order.invoice.id,
          status: order.invoice.status,
          invoiceNumber: order.invoice.invoiceNumber,
          accessKey: order.invoice.accessKey,
          pdfUrl: order.invoice.pdfUrl,
          xmlUrl: order.invoice.xmlUrl,
        }
      : null,
    transferValidation: order.transferValidation
      ? {
          id: order.transferValidation.id,
          aiAnalysisStatus: order.transferValidation.aiAnalysisStatus,
          aiVerdict: order.transferValidation.aiVerdict,
          reviewDecision: order.transferValidation.reviewDecision,
        }
      : null,
  };
}

async function loadOrderWithRelations(orderId) {
  return prisma.order.findUnique({
    where: { id: orderId },
    include: {
      party: {
        include: {
          person: true,
          organization: true,
          roles: {
            include: {
              customerProfile: true,
            },
          },
        },
      },
      tickets: {
        include: {
          ticketType: {
            include: {
              event: {
                include: {
                  venue: true,
                  paymentConfig: {
                    include: {
                      taxRate: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
      feeDetails: true,
      invoice: true,
      transferValidation: true,
    },
  });
}

async function createFeeDetails(tx, orderId, pricing, discount = null) {
  for (const fee of pricing.fees || []) {
    await tx.orderFeeDetail.create({
      data: {
        orderId,
        feeTypeId: fee.feeTypeId || null,
        name: fee.label,
        code: fee.isAbsorbed ? "ABSORBED_FEE" : "FEE",
        calculationType: "PERCENTAGE",
        amount: toDecimal(fee.amount),
        isTax: false,
        isVisible: true,
      },
    });
  }

  await tx.orderFeeDetail.create({
    data: {
      orderId,
      feeTypeId: null,
      name: pricing.tax.label,
      code: "TAX",
      calculationType: "PERCENTAGE",
      amount: toDecimal(pricing.tax.amount),
      isTax: true,
      isVisible: true,
    },
  });

  if (discount && discount.valid && discount.discountAmount > 0) {
    await tx.orderFeeDetail.create({
      data: {
        orderId,
        feeTypeId: null,
        name: discount.label || "Descuento promocional",
        code: "PROMO_DISCOUNT",
        calculationType: "FIXED",
        amount: new Prisma.Decimal(-Math.abs(roundMoney(discount.discountAmount))),
        isTax: false,
        isVisible: true,
      },
    });
  }
}

async function createElectronicInvoice(tx, order, party, buyerIdType) {
  return tx.electronicInvoice.create({
    data: {
      orderId: order.id,
      partyId: party?.id || null,
      buyerName: order.buyerName,
      buyerIdType,
      buyerId: order.buyerIdNumber || party?.organization?.ruc || party?.person?.idNumber || "9999999999999",
      status: "PENDING",
    },
  });
}

async function fulfillImmediatePaidOrder(tx, orderId) {
  const tickets = await tx.ticket.findMany({
    where: { orderId },
  });

  for (const ticket of tickets) {
    const qr = await generateQR(ticket.qrCode);
    await tx.ticket.update({
      where: { id: ticket.id },
      data: {
        qrImageBase64: qr.imageBase64,
      },
    });
  }
}

function assertWebMethod(paymentMethod) {
  const allowed = ["PAYPHONE_CARD", "PAYPHONE_WALLET", "DATAFAST_WEB", "DEUNA_QR", "TRANSFER"];
  if (!allowed.includes(paymentMethod)) {
    throw new AppError("PAY_006", { paymentMethod, channel: "WEB" });
  }
}

function assertCashierMethod(paymentMethod) {
  const allowed = ["CASH", "PAYPHONE_CARD", "PAYPHONE_WALLET", "DATAFAST_POS", "DEUNA_QR"];
  if (!allowed.includes(paymentMethod)) {
    throw new AppError("PAY_006", { paymentMethod, channel: "CASHIER" });
  }
}

function buildPricingResponse(pricing, discount = null) {
  const discountAmount = discount?.valid ? roundMoney(discount.discountAmount) : 0;
  return {
    ...pricing,
    discount: discount
      ? {
          valid: discount.valid,
          promotionId: discount.promotionId,
          label: discount.label,
          amount: discountAmount,
        }
      : null,
    total: roundMoney(pricing.total - discountAmount),
  };
}

async function createWebOrder(req, res, next) {
  const auditBase = getRequestMeta(req);
  const payload = {
    ...(req.body || {}),
  };

  if (req.party) {
    payload.buyerEmail = payload.buyerEmail || req.party.email || null;
    payload.buyerName = payload.buyerName || req.party.displayName || req.party.email || "Cliente";
    payload.buyerPhone = payload.buyerPhone || req.party.phone || null;
  }

  try {
    if (!payload.buyerEmail) {
      throw new AppError("AUTH_005", { reason: "BUYER_EMAIL_REQUIRED" });
    }

    if (!payload.buyerName) {
      throw new AppError("AUTH_005", { reason: "BUYER_NAME_REQUIRED" });
    }

    assertWebMethod(payload.paymentMethod);

    await logAudit({
      ...auditBase,
      action: "ORDER_INITIATED",
      outcome: "SUCCESS",
      entityType: "Order",
      metadata: {
        eventId: payload.eventId,
        paymentMethod: payload.paymentMethod,
        channel: "WEB",
      },
    });

    const result = await prisma.$transaction(async (tx) => {
      const event = await tx.event.findUnique({
        where: { id: payload.eventId },
        include: {
          paymentConfig: {
            include: { taxRate: true },
          },
        },
      });

      if (!event || !["PUBLISHED", "PRESALE"].includes(event.status)) {
        throw new AppError("ORD_002");
      }

      for (const selection of payload.ticketSelections || []) {
        const ticketType = await tx.ticketType.findUnique({
          where: { id: selection.ticketTypeId },
        });

        if (!ticketType || ticketType.eventId !== payload.eventId || !ticketType.isActive) {
          throw new AppError("ORD_001", { ticketTypeId: selection.ticketTypeId });
        }
      }

      const pricing = await calculatePricing(payload.eventId, payload.ticketSelections, payload.paymentMethod, "WEB");
      const discount = payload.promoCode
        ? await validatePromoCode(payload.promoCode, payload.eventId, pricing.subtotal)
        : null;
      const pricingWithDiscount = buildPricingResponse(pricing, discount);

      const party = await findOrCreateBuyerParty(tx, payload, req.party);
      const orderNumber = await generateOrderNumber(tx);
      const buyerIdType = mapBuyerIdType(payload.buyerIdType, party);
      const total = pricingWithDiscount.total;

      const order = await tx.order.create({
        data: {
          orderNumber,
          partyId: party?.id || null,
          buyerName: payload.buyerName,
          buyerEmail: String(payload.buyerEmail).trim().toLowerCase(),
          buyerPhone: payload.buyerPhone || null,
          buyerIdNumber: payload.buyerId || null,
          subtotal: toDecimal(pricing.subtotal),
          feesTotal: toDecimal(pricing.feesTotal),
          taxTotal: toDecimal(pricing.taxTotal),
          total: toDecimal(total),
          status: payload.paymentMethod === "TRANSFER" ? "AWAITING_TRANSFER" : "PENDING",
          paymentMethod: payload.paymentMethod,
          channel: "WEB",
          transferRef: payload.transferRef || null,
          transferBank: payload.transferBank || null,
          expiresAt: payload.paymentMethod === "TRANSFER" ? null : new Date(Date.now() + ((event.paymentConfig?.reserveMinutes || 15) * 60 * 1000)),
        },
      });

      const ticketHolders = buildTicketHolders(payload.ticketSelections, payload.buyerName);
      for (const holder of ticketHolders) {
        await tx.ticket.create({
          data: {
            orderId: order.id,
            ticketTypeId: holder.ticketTypeId,
            qrCode: uuidv4(),
            holderName: holder.holderName,
          },
        });
      }

      for (const selection of payload.ticketSelections || []) {
        await tx.ticketType.update({
          where: { id: selection.ticketTypeId },
          data: {
            sold: {
              increment: Number(selection.quantity || 0),
            },
          },
        });
      }

      await createFeeDetails(tx, order.id, pricing, discount);

      if (discount?.valid && discount.promotionId) {
        await tx.promotion.update({
          where: { id: discount.promotionId },
          data: {
            usedCount: {
              increment: 1,
            },
          },
        });
      }

      await createElectronicInvoice(tx, order, party, buyerIdType);

      return {
        orderId: order.id,
        orderNumber,
        pricing: pricingWithDiscount,
      };
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });

    const createdOrder = await loadOrderWithRelations(result.orderId);

    await logAudit({
      ...auditBase,
      action: "ORDER_CREATED",
      outcome: "SUCCESS",
      entityType: "Order",
      entityId: createdOrder.id,
      partyId: createdOrder.partyId || auditBase.partyId,
      partyEmail: createdOrder.buyerEmail,
      metadata: {
        orderNumber: createdOrder.orderNumber,
        total: toNumber(createdOrder.total),
        paymentMethod: createdOrder.paymentMethod,
        ticketCount: createdOrder.tickets.length,
        channel: createdOrder.channel,
      },
    });

    if (createdOrder.paymentMethod === "PAYPHONE_CARD" || createdOrder.paymentMethod === "PAYPHONE_WALLET") {
      const payment = await payphoneService.createPayment(createdOrder, process.env.FRONTEND_URL || "http://localhost:3000");
      return res.status(201).json({
        orderNumber: createdOrder.orderNumber,
        paymentUrl: payment.paymentUrl,
        transactionId: payment.transactionId,
        pricing: result.pricing,
      });
    }

    if (createdOrder.paymentMethod === "DATAFAST_WEB") {
      const checkout = await datafastService.createCheckoutSession(createdOrder);
      return res.status(201).json({
        orderNumber: createdOrder.orderNumber,
        checkoutId: checkout.checkoutId,
        scriptUrl: checkout.scriptUrl,
        pricing: result.pricing,
      });
    }

    if (createdOrder.paymentMethod === "DEUNA_QR") {
      const qrSession = await deunaService.createQRPayment(createdOrder);
      await prisma.order.update({
        where: { id: createdOrder.id },
        data: {
          stripeSessionId: qrSession.sessionId || null,
        },
      });

      return res.status(201).json({
        orderNumber: createdOrder.orderNumber,
        qrImageBase64: qrSession.qrImageBase64,
        sessionId: qrSession.sessionId,
        expiresAt: qrSession.expiresAt,
        pricing: result.pricing,
      });
    }

    await logAudit({
      ...auditBase,
      action: "TRANSFER_SUBMITTED",
      outcome: "SUCCESS",
      entityType: "Order",
      entityId: createdOrder.id,
      partyId: createdOrder.partyId || null,
      partyEmail: createdOrder.buyerEmail,
      metadata: {
        orderNumber: createdOrder.orderNumber,
        stage: "INSTRUCTIONS_DELIVERED",
      },
    });

    return res.status(201).json({
      orderNumber: createdOrder.orderNumber,
      status: "AWAITING_TRANSFER",
      bankDetails: buildBankDetails(createdOrder.orderNumber),
      instructions: "Realiza la transferencia y sube tu comprobante",
      uploadUrl: `/api/v1/orders/${createdOrder.orderNumber}/transfer-voucher`,
      pricing: result.pricing,
    });
  } catch (error) {
    await logAudit({
      ...auditBase,
      action: "ORDER_CREATED",
      outcome: "FAILURE",
      entityType: "Order",
      errorCode: error.errorCode || "SYSTEM_500",
      errorDetail: error.message,
      metadata: {
        eventId: payload.eventId,
        paymentMethod: payload.paymentMethod,
        channel: "WEB",
      },
    });
    next(error);
  }
}

async function createCashOrder(req, res, next) {
  const auditBase = getRequestMeta(req);
  const payload = req.body || {};

  try {
    assertCashierMethod(payload.paymentMethod);

    const result = await prisma.$transaction(async (tx) => {
      const event = await tx.event.findUnique({
        where: { id: payload.eventId },
        include: {
          paymentConfig: { include: { taxRate: true } },
        },
      });

      if (!event || !["PUBLISHED", "PRESALE"].includes(event.status)) {
        throw new AppError("ORD_002");
      }

      for (const selection of payload.ticketSelections || []) {
        const ticketType = await tx.ticketType.findUnique({ where: { id: selection.ticketTypeId } });
        if (!ticketType || ticketType.eventId !== payload.eventId || !ticketType.isActive) {
          throw new AppError("ORD_001", { ticketTypeId: selection.ticketTypeId });
        }
      }

      const pricing = await calculatePricing(payload.eventId, payload.ticketSelections, payload.paymentMethod, "CASHIER");
      const party = payload.buyerEmail
        ? await findOrCreateBuyerParty(tx, {
            buyerEmail: payload.buyerEmail,
            buyerName: payload.buyerName,
            buyerPhone: payload.buyerPhone,
          })
        : null;
      const orderNumber = await generateOrderNumber(tx);
      const buyerIdType = mapBuyerIdType(payload.buyerIdType, party);
      const immediatePaid = ["CASH", "DATAFAST_POS"].includes(payload.paymentMethod);

      const order = await tx.order.create({
        data: {
          orderNumber,
          partyId: party?.id || null,
          buyerName: payload.buyerName,
          buyerEmail: payload.buyerEmail || `${orderNumber.toLowerCase()}@guest.local`,
          buyerPhone: payload.buyerPhone || null,
          buyerIdNumber: payload.buyerId || null,
          subtotal: toDecimal(pricing.subtotal),
          feesTotal: toDecimal(pricing.feesTotal),
          taxTotal: toDecimal(pricing.taxTotal),
          total: toDecimal(pricing.total),
          status: immediatePaid ? "PAID" : "PENDING",
          paymentMethod: payload.paymentMethod,
          channel: "CASHIER",
          shiftId: req.shift.id,
          expiresAt: immediatePaid ? null : new Date(Date.now() + ((event.paymentConfig?.reserveMinutes || 15) * 60 * 1000)),
        },
      });

      const ticketHolders = buildTicketHolders(payload.ticketSelections, payload.buyerName);
      for (const holder of ticketHolders) {
        await tx.ticket.create({
          data: {
            orderId: order.id,
            ticketTypeId: holder.ticketTypeId,
            qrCode: uuidv4(),
            holderName: holder.holderName,
          },
        });
      }

      for (const selection of payload.ticketSelections || []) {
        await tx.ticketType.update({
          where: { id: selection.ticketTypeId },
          data: {
            sold: {
              increment: Number(selection.quantity || 0),
            },
          },
        });
      }

      await createFeeDetails(tx, order.id, pricing, null);
      await createElectronicInvoice(tx, order, party, buyerIdType);

      if (immediatePaid) {
        await fulfillImmediatePaidOrder(tx, order.id);
      }

      return {
        orderId: order.id,
        pricing,
        immediatePaid,
      };
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });

    let createdOrder = await loadOrderWithRelations(result.orderId);

    if (createdOrder.paymentMethod === "DATAFAST_POS") {
      await datafastService.registerPOSVoucher(createdOrder, payload.voucherCode || createdOrder.orderNumber, createdOrder.total, req.party.id);
      createdOrder = await loadOrderWithRelations(result.orderId);
    }

    if (createdOrder.paymentMethod === "CASH") {
      sriService.processInvoice(createdOrder.id).catch(() => null);
      if (createdOrder.party) {
        notificationService.notify(createdOrder.party, "ticketConfirmation", {
          order: createdOrder,
          tickets: createdOrder.tickets,
          event: createdOrder.tickets?.[0]?.ticketType?.event,
        }).catch(() => null);
      }
    }

    await logAudit({
      ...auditBase,
      action: "CASH_SALE_CREATED",
      outcome: "SUCCESS",
      entityType: "Order",
      entityId: createdOrder.id,
      partyId: createdOrder.partyId || req.party?.id || null,
      partyEmail: createdOrder.buyerEmail,
      metadata: {
        orderNumber: createdOrder.orderNumber,
        paymentMethod: createdOrder.paymentMethod,
        shiftId: req.shift.id,
        total: toNumber(createdOrder.total),
      },
    });

    if (createdOrder.paymentMethod === "PAYPHONE_CARD" || createdOrder.paymentMethod === "PAYPHONE_WALLET") {
      const payment = await payphoneService.createPayment(createdOrder, process.env.FRONTEND_URL || "http://localhost:3000");
      return res.status(201).json({
        orderNumber: createdOrder.orderNumber,
        paymentUrl: payment.paymentUrl,
        transactionId: payment.transactionId,
        pricing: result.pricing,
      });
    }

    if (createdOrder.paymentMethod === "DEUNA_QR") {
      const qrSession = await deunaService.createQRPayment(createdOrder);
      await prisma.order.update({
        where: { id: createdOrder.id },
        data: { stripeSessionId: qrSession.sessionId || null },
      });
      return res.status(201).json({
        orderNumber: createdOrder.orderNumber,
        qrImageBase64: qrSession.qrImageBase64,
        sessionId: qrSession.sessionId,
        expiresAt: qrSession.expiresAt,
        pricing: result.pricing,
      });
    }

    return res.status(201).json({
      order: serializeOrder(createdOrder),
      tickets: createdOrder.tickets.map(serializeTicket),
      pricing: result.pricing,
    });
  } catch (error) {
    await logAudit({
      ...auditBase,
      action: "CASH_SALE_CREATED",
      outcome: "FAILURE",
      entityType: "Order",
      errorCode: error.errorCode || "SYSTEM_500",
      errorDetail: error.message,
      metadata: {
        eventId: payload.eventId,
        paymentMethod: payload.paymentMethod,
        shiftId: req.shift?.id || null,
      },
    });
    next(error);
  }
}

async function submitTransferVoucher(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const order = await prisma.order.findUnique({
      where: { orderNumber: req.params.orderNumber },
    });

    if (!order) {
      throw new AppError("ORD_002");
    }

    if (order.partyId && order.partyId !== req.party.id && !req.permissions?.includes("transfers.approve")) {
      throw new AppError("AUTH_005");
    }

    const voucherData = typeof req.body.voucherData === "string"
      ? JSON.parse(req.body.voucherData)
      : req.body;

    const result = await transferValidationService.submitVoucher(order.id, voucherData, req.file);
    res.status(200).json(result);
  } catch (error) {
    await logAudit({
      ...auditBase,
      action: "TRANSFER_VOUCHER_UPLOADED",
      outcome: "FAILURE",
      entityType: "Order",
      errorCode: error.errorCode || "SYSTEM_500",
      errorDetail: error.message,
      metadata: { orderNumber: req.params.orderNumber },
    });
    next(error);
  }
}

async function pricingPreview(req, res, next) {
  try {
    const tickets = req.query.tickets ? JSON.parse(req.query.tickets) : [];
    const pricing = await calculatePricing(req.query.eventId, tickets, req.query.method, req.query.channel || "WEB");
    res.status(200).json(pricing);
  } catch (error) {
    next(error);
  }
}

async function getMyOrders(req, res, next) {
  try {
    const page = Math.max(Number(req.query.page || 1), 1);
    const limit = Math.min(Math.max(Number(req.query.limit || 10), 1), 50);
    const skip = (page - 1) * limit;
    const where = {
      partyId: req.party.id,
      ...(req.query.status ? { status: req.query.status } : {}),
    };

    const [total, orders] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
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
          feeDetails: true,
          invoice: true,
          transferValidation: true,
        },
      }),
    ]);

    res.status(200).json({
      data: orders.map(serializeOrder),
      total,
      page,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    });
  } catch (error) {
    next(error);
  }
}

async function getOrderByNumber(req, res, next) {
  try {
    const order = await prisma.order.findUnique({
      where: { orderNumber: req.params.orderNumber },
      include: {
        party: true,
        tickets: {
          include: {
            ticketType: {
              include: {
                event: {
                  include: {
                    venue: true,
                    paymentConfig: {
                      include: {
                        taxRate: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
        feeDetails: true,
        invoice: true,
        transferValidation: true,
      },
    });

    if (!order) {
      throw new AppError("ORD_002");
    }

    const canView = req.party && (req.party.id === order.partyId || req.permissions?.includes("orders.view"));
    const tokenEmailMatches = req.query.email && String(req.query.email).trim().toLowerCase() === String(order.buyerEmail).trim().toLowerCase();

    if (!canView && !tokenEmailMatches) {
      throw new AppError("AUTH_005");
    }

    res.status(200).json({ data: serializeOrder(order) });
  } catch (error) {
    next(error);
  }
}

async function confirmTransfer(req, res, next) {
  try {
    const validation = await prisma.transferValidation.findUnique({
      where: { orderId: req.params.id },
    });

    if (!validation) {
      throw new AppError("ORD_002");
    }

    const result = await transferValidationService.approveTransfer(validation.id, req.party.id);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

async function rejectTransfer(req, res, next) {
  try {
    const validation = await prisma.transferValidation.findUnique({
      where: { orderId: req.params.id },
    });

    if (!validation) {
      throw new AppError("ORD_002");
    }

    const result = await transferValidationService.rejectTransfer(validation.id, req.party.id, req.body.reason, {
      markAsFraud: Boolean(req.body.markAsFraud),
    });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

async function requestVoid(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const order = await prisma.order.findUnique({ where: { id: req.params.id } });
    if (!order) {
      throw new AppError("ORD_002");
    }

    const updated = await prisma.order.update({
      where: { id: req.params.id },
      data: {
        voidRequestedById: req.party.id,
        voidReason: req.body.reason || null,
      },
    });

    await logAudit({
      ...auditBase,
      action: "ORDER_VOID_REQUESTED",
      outcome: "SUCCESS",
      entityType: "Order",
      entityId: updated.id,
      partyId: req.party.id,
      partyEmail: req.party.email,
      metadata: { reason: req.body.reason || null },
    });

    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
}

async function approveVoid(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: {
        tickets: true,
      },
    });

    if (!order) {
      throw new AppError("ORD_002");
    }

    const ticketCounts = order.tickets.reduce((accumulator, ticket) => {
      accumulator[ticket.ticketTypeId] = (accumulator[ticket.ticketTypeId] || 0) + 1;
      return accumulator;
    }, {});

    await prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: req.params.id },
        data: {
          status: "CANCELLED",
          voidApprovedById: req.party.id,
          voidReason: req.body.reason || order.voidReason,
        },
      });

      await tx.ticket.updateMany({
        where: { orderId: req.params.id },
        data: { status: "CANCELLED" },
      });

      for (const [ticketTypeId, quantity] of Object.entries(ticketCounts)) {
        await tx.ticketType.update({
          where: { id: ticketTypeId },
          data: {
            sold: {
              decrement: quantity,
            },
          },
        });
      }
    });

    await logAudit({
      ...auditBase,
      action: "ORDER_VOID_APPROVED",
      outcome: "SUCCESS",
      entityType: "Order",
      entityId: req.params.id,
      partyId: req.party.id,
      partyEmail: req.party.email,
      metadata: { reason: req.body.reason || order.voidReason || null },
    });

    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  buildBankDetails,
  serializeOrder,
  createWebOrder,
  createCashOrder,
  submitTransferVoucher,
  pricingPreview,
  getMyOrders,
  getOrderByNumber,
  confirmTransfer,
  rejectTransfer,
  requestVoid,
  approveVoid,
};
