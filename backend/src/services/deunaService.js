const prisma = require("../config/prisma");
const { AppError } = require("../utils/errors");
const { logAudit } = require("../utils/auditLogger");
const { logger } = require("../utils/systemLogger");
const { generateQR } = require("./qrService");
const sriService = require("./sriService");
const notificationService = require("./notificationService");

function isConfigured() {
  return Boolean(process.env.PAGOMEDIOS_API_KEY && process.env.PAGOMEDIOS_MERCHANT_ID);
}

function assertConfigured() {
  if (isConfigured()) {
    return;
  }

  if (process.env.NODE_ENV === "development") {
    logger.warn("deuna", "configuration", "Pagomedios/Deuna no configurado; se usará modo sandbox local", {
      context: { nodeEnv: process.env.NODE_ENV },
    });
    return;
  }

  throw new AppError("PAY_006", {
    reason: "DEUNA_NOT_CONFIGURED",
    message: "Deuna/MushucPai requiere contrato comercial y configuración de Pagomedios.",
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
    action: "DEUNA_PAYMENT_SUCCESS",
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
    logger.error("deuna", "finalizePaidOrder", "Error procesando factura tras pago DEUNA", {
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
      logger.error("deuna", "notify", "Error enviando notificación DEUNA", {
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

async function createQRPayment(order) {
  assertConfigured();

  const auditMetadata = buildAuditMetadata(order);

  if (!isConfigured() && process.env.NODE_ENV === "development") {
    const sandboxPayload = await generateQR(`deuna-sandbox:${order.id}`);

    await logAudit({
      action: "DEUNA_PAYMENT_INITIATED",
      outcome: "SUCCESS",
      entityType: "Order",
      entityId: order.id,
      partyId: order.partyId || null,
      partyEmail: order.buyerEmail || null,
      metadata: { ...auditMetadata, sandbox: true },
    });

    return {
      qrImageBase64: sandboxPayload.imageBase64,
      sessionId: `sandbox-${order.id}`,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      sandbox: true,
    };
  }

  throw new AppError("PAY_006", {
    reason: "DEUNA_REQUIRES_PROVIDER_INTEGRATION",
    message: "La integración Deuna/MushucPai requiere contrato y documentación final de Pagomedios.",
  });
}

async function checkPaymentStatus(sessionId) {
  assertConfigured();

  if (!isConfigured() && process.env.NODE_ENV === "development") {
    return {
      paid: false,
      transactionId: null,
      paidAt: null,
      sessionId,
      sandbox: true,
    };
  }

  throw new AppError("PAY_006", {
    reason: "DEUNA_STATUS_NOT_IMPLEMENTED",
    message: "La verificación de estado Deuna requiere el contrato activo con Pagomedios.",
  });
}

async function handleWebhook(payload) {
  const sessionId = payload.sessionId || payload.session_id || payload.id;
  const paid = payload.paid === true || payload.status === "PAID" || payload.transactionStatus === "PAID";
  const transactionId = payload.transactionId || payload.transaction_id || null;

  if (!sessionId) {
    throw new AppError("PAY_004", {
      provider: "DEUNA",
      reason: "MISSING_SESSION_ID",
    });
  }

  const order = await prisma.order.findFirst({
    where: {
      stripeSessionId: sessionId,
    },
  });

  if (!order) {
    throw new AppError("ORD_002", { sessionId });
  }

  if (paid) {
    return finalizePaidOrder(order.id, transactionId, { sessionId });
  }

  await logAudit({
    action: "DEUNA_PAYMENT_FAILED",
    outcome: "FAILURE",
    entityType: "Order",
    entityId: order.id,
    partyId: order.partyId || null,
    partyEmail: order.buyerEmail || null,
    metadata: { payload },
    errorCode: "PAY_004",
    errorDetail: JSON.stringify(payload),
  });

  return order;
}

module.exports = {
  createQRPayment,
  checkPaymentStatus,
  handleWebhook,
  finalizePaidOrder,
};
