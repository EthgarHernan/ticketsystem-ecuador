const prisma = require("../config/prisma");
const { AppError } = require("../utils/errors");
const { logAudit } = require("../utils/auditLogger");
const { logger } = require("../utils/systemLogger");
const { generateQR } = require("./qrService");
const sriService = require("./sriService");
const notificationService = require("./notificationService");

const DATAFAST_CHECKOUT_URL = "https://ccapi.datafast.com.ec/v1/checkouts";

function isConfigured() {
  return Boolean(process.env.DATAFAST_ENTITY_ID && process.env.DATAFAST_AUTH_TOKEN);
}

function assertConfigured() {
  if (isConfigured()) {
    return;
  }

  if (process.env.NODE_ENV === "development") {
    logger.warn("datafast", "configuration", "Datafast no configurado; se usará modo sandbox local", {
      context: { nodeEnv: process.env.NODE_ENV },
    });
    return;
  }

  throw new AppError("PAY_006", {
    reason: "DATAFAST_NOT_CONFIGURED",
    message: "Datafast requiere configuración comercial antes de usarse en producción.",
  });
}

function buildAuditMetadata(order) {
  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    total: Number(order.total || 0),
    paymentMethod: order.paymentMethod,
    channel: order.channel,
  };
}

async function loadOrderForFulfillment(orderId) {
  return prisma.order.findUnique({
    where: { id: orderId },
    include: {
      party: {
        include: {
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
              event: true,
            },
          },
        },
      },
      invoice: true,
    },
  });
}

async function generateTicketQrs(order) {
  const tickets = [];

  for (const ticket of order.tickets || []) {
    const qr = await generateQR(ticket.qrCode);
    const updatedTicket = await prisma.ticket.update({
      where: { id: ticket.id },
      data: { qrImageBase64: qr.imageBase64 },
      include: {
        ticketType: {
          include: {
            event: true,
          },
        },
      },
    });

    tickets.push(updatedTicket);
  }

  return tickets;
}

async function finalizePaidOrder(orderId, transactionId, metadata = {}) {
  const existingOrder = await loadOrderForFulfillment(orderId);
  if (!existingOrder) {
    return null;
  }

  const updatedOrder = await prisma.order.update({
    where: { id: orderId },
    data: {
      status: "PAID",
      stripePaymentId: transactionId || existingOrder.stripePaymentId || null,
      notes: metadata.voucherCode
        ? [existingOrder.notes, `Datafast voucher: ${metadata.voucherCode}`].filter(Boolean).join(" | ")
        : existingOrder.notes,
    },
    include: {
      party: {
        include: {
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
              event: true,
            },
          },
        },
      },
      invoice: true,
    },
  });

  const tickets = await generateTicketQrs(updatedOrder);
  const event = tickets[0]?.ticketType?.event || null;

  await logAudit({
    action: "DATAFAST_PAYMENT_SUCCESS",
    outcome: "SUCCESS",
    entityType: "Order",
    entityId: updatedOrder.id,
    partyId: updatedOrder.partyId || null,
    partyEmail: updatedOrder.buyerEmail || null,
    metadata: {
      orderNumber: updatedOrder.orderNumber,
      transactionId,
      ...metadata,
    },
  });

  sriService.processInvoice(updatedOrder.id).catch((error) => {
    logger.error("datafast", "finalizePaidOrder", "Error procesando factura tras pago Datafast", {
      entityType: "Order",
      entityId: updatedOrder.id,
      context: { message: error.message },
    });
  });

  if (updatedOrder.party) {
    await notificationService.notify(updatedOrder.party, "ticketConfirmation", {
      order: updatedOrder,
      tickets,
      event,
    }).catch((error) => {
      logger.error("datafast", "notify", "Error enviando notificación Datafast", {
        entityType: "Order",
        entityId: updatedOrder.id,
        context: { message: error.message },
      });
    });
  }

  return {
    order: updatedOrder,
    tickets,
    event,
  };
}

async function createCheckoutSession(order) {
  assertConfigured();

  const auditMetadata = buildAuditMetadata(order);

  if (!isConfigured() && process.env.NODE_ENV === "development") {
    await logAudit({
      action: "DATAFAST_PAYMENT_INITIATED",
      outcome: "SUCCESS",
      entityType: "Order",
      entityId: order.id,
      partyId: order.partyId || null,
      partyEmail: order.buyerEmail || null,
      metadata: { ...auditMetadata, sandbox: true },
    });

    return {
      checkoutId: `sandbox-${order.id}`,
      scriptUrl: `https://sandbox.datafast.local/checkout/${order.orderNumber}`,
      sandbox: true,
    };
  }

  const payload = {
    entityId: process.env.DATAFAST_ENTITY_ID,
    amount: Number(order.total || 0).toFixed(2),
    currency: "USD",
    paymentType: "DB",
    merchantTransactionId: order.orderNumber,
    descriptor: `Entradas ${order.orderNumber}`,
  };

  const response = await fetch(DATAFAST_CHECKOUT_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.DATAFAST_AUTH_TOKEN}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    await logAudit({
      action: "DATAFAST_PAYMENT_FAILED",
      outcome: "FAILURE",
      entityType: "Order",
      entityId: order.id,
      partyId: order.partyId || null,
      partyEmail: order.buyerEmail || null,
      metadata: { ...auditMetadata, payload, response: data },
      errorCode: "PAY_004",
      errorDetail: JSON.stringify(data),
    });

    throw new AppError("PAY_004", {
      provider: "DATAFAST",
      response: data,
    });
  }

  await logAudit({
    action: "DATAFAST_PAYMENT_INITIATED",
    outcome: "SUCCESS",
    entityType: "Order",
    entityId: order.id,
    partyId: order.partyId || null,
    partyEmail: order.buyerEmail || null,
    metadata: {
      ...auditMetadata,
      payload,
      checkoutId: data.checkoutId || data.id || null,
    },
  });

  return {
    checkoutId: data.checkoutId || data.id || null,
    scriptUrl: data.scriptUrl || data.redirectUrl || null,
    raw: data,
  };
}

async function getPaymentStatus(checkoutId) {
  assertConfigured();

  if (!isConfigured() && process.env.NODE_ENV === "development") {
    return {
      success: true,
      resultCode: "000.100.110",
      resultDescription: "Sandbox approved",
      transactionId: checkoutId,
      sandbox: true,
    };
  }

  const response = await fetch(`${DATAFAST_CHECKOUT_URL}/${checkoutId}/payment`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${process.env.DATAFAST_AUTH_TOKEN}`,
    },
  });

  const data = await response.json().catch(() => ({}));
  return {
    success: response.ok,
    resultCode: data.resultCode || null,
    resultDescription: data.resultDescription || data.description || null,
    transactionId: data.transactionId || data.id || null,
    raw: data,
  };
}

async function registerPOSVoucher(order, voucherCode, amount, cashierId) {
  if (order.channel !== "CASHIER") {
    throw new AppError("PAY_006", {
      reason: "DATAFAST_POS_REQUIRES_CASHIER_CHANNEL",
      channel: order.channel,
    });
  }

  if (order.paymentMethod !== "DATAFAST_POS") {
    throw new AppError("PAY_006", {
      reason: "INVALID_PAYMENT_METHOD_FOR_POS",
      paymentMethod: order.paymentMethod,
    });
  }

  const declaredAmount = Number(amount || 0);
  const orderTotal = Number(order.total || 0);
  if (Math.abs(declaredAmount - orderTotal) > 0.01) {
    throw new AppError("PAY_004", {
      reason: "POS_AMOUNT_MISMATCH",
      declaredAmount,
      orderTotal,
    });
  }

  return finalizePaidOrder(order.id, voucherCode, {
    channel: "POS",
    voucherCode,
    cashierId,
    amount: declaredAmount,
  });
}

module.exports = {
  createCheckoutSession,
  getPaymentStatus,
  registerPOSVoucher,
  finalizePaidOrder,
};
