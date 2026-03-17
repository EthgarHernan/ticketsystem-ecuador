const prisma = require("../config/prisma");
const { AppError } = require("../utils/errors");
const { logAudit } = require("../utils/auditLogger");
const { logger } = require("../utils/systemLogger");
const { generateQR } = require("./qrService");
const sriService = require("./sriService");
const notificationService = require("./notificationService");

const PAYPHONE_PREPARE_URL = "https://pay.payphone.app/api/button/Prepare";
const PAYPHONE_CONFIRM_URL = "https://pay.payphone.app/api/button/Confirm";
const PAYPHONE_TRANSACTIONS_URL = "https://pay.payphone.app/api/button/V2/Transactions";

function isConfigured() {
  return Boolean(process.env.PAYPHONE_TOKEN && process.env.PAYPHONE_STORE_ID);
}

function assertConfigured() {
  if (isConfigured()) {
    return;
  }

  if (process.env.NODE_ENV === "development") {
    logger.warn("payphone", "configuration", "Payphone no configurado; se usará modo sandbox local", {
      context: { nodeEnv: process.env.NODE_ENV },
    });
    return;
  }

  throw new AppError("PAY_006", {
    reason: "PAYPHONE_NOT_CONFIGURED",
    message: "Payphone requiere configuración comercial antes de usarse en producción.",
  });
}

function computeAmountWithTax(order) {
  const total = Number(order.total || 0);
  const tax = Number(order.taxTotal || 0);
  return Math.max(Math.round((total - tax) * 100), 0);
}

async function createPayment(order, returnUrl) {
  assertConfigured();

  const auditMetadata = {
    orderId: order.id,
    orderNumber: order.orderNumber,
    total: Number(order.total || 0),
    paymentMethod: order.paymentMethod,
    channel: order.channel,
  };

  if (!isConfigured() && process.env.NODE_ENV === "development") {
    await logAudit({
      action: "PAYPHONE_PAYMENT_INITIATED",
      outcome: "SUCCESS",
      entityType: "Order",
      entityId: order.id,
      partyId: order.partyId || null,
      partyEmail: order.buyerEmail || null,
      metadata: { ...auditMetadata, sandbox: true },
    });

    return {
      paymentUrl: `${returnUrl}/sandbox/payphone/${order.orderNumber}`,
      transactionId: `sandbox-${order.id}`,
      sandbox: true,
    };
  }

  const payload = {
    amount: Math.round(Number(order.total || 0) * 100),
    amountWithTax: computeAmountWithTax(order),
    tax: Math.round(Number(order.taxTotal || 0) * 100),
    service: 0,
    tip: 0,
    currency: "USD",
    storeId: process.env.PAYPHONE_STORE_ID,
    reference: order.orderNumber,
    responseUrl: `${returnUrl}/confirm`,
    cancellationUrl: `${returnUrl}/cancel`,
    clientTransactionId: order.id,
  };

  const response = await fetch(PAYPHONE_PREPARE_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.PAYPHONE_TOKEN}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    await logAudit({
      action: "PAYPHONE_PAYMENT_FAILED",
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
      provider: "PAYPHONE",
      response: data,
    });
  }

  await logAudit({
    action: "PAYPHONE_PAYMENT_INITIATED",
    outcome: "SUCCESS",
    entityType: "Order",
    entityId: order.id,
    partyId: order.partyId || null,
    partyEmail: order.buyerEmail || null,
    metadata: { ...auditMetadata, payload, transactionId: data.transactionId || null },
  });

  return {
    paymentUrl: data.payWithPayPhone || data.payWithCard || data.url || null,
    transactionId: data.transactionId || data.id || null,
    raw: data,
  };
}

async function confirmPayment(clientTransactionId, transactionId) {
  assertConfigured();

  if (!isConfigured() && process.env.NODE_ENV === "development") {
    return {
      approved: true,
      statusCode: 200,
      message: "Sandbox confirmation",
      transactionId,
      sandbox: true,
    };
  }

  const response = await fetch(PAYPHONE_CONFIRM_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.PAYPHONE_TOKEN}`,
    },
    body: JSON.stringify({
      id: transactionId,
      clientTransactionId,
    }),
  });

  const data = await response.json().catch(() => ({}));
  return {
    approved: response.ok,
    statusCode: response.status,
    message: data.message || data.status || null,
    transactionId: data.transactionId || transactionId,
    raw: data,
  };
}

async function verifyTransaction(clientTransactionId) {
  assertConfigured();

  if (!isConfigured() && process.env.NODE_ENV === "development") {
    return {
      approved: true,
      transactionId: `sandbox-${clientTransactionId}`,
      status: "Approved",
      sandbox: true,
    };
  }

  const url = `${PAYPHONE_TRANSACTIONS_URL}?clientTransactionId=${encodeURIComponent(clientTransactionId)}`;
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${process.env.PAYPHONE_TOKEN}`,
    },
  });

  const data = await response.json().catch(() => ({}));
  return {
    approved: response.ok && (data.transactionStatus === "Approved" || data.status === "Approved"),
    transactionId: data.transactionId || null,
    status: data.transactionStatus || data.status || null,
    raw: data,
  };
}

async function finalizeApprovedOrder(order, transactionId) {
  const orderWithRelations = await prisma.order.findUnique({
    where: { id: order.id },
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
          ticketType: true,
        },
      },
      invoice: true,
    },
  });

  if (!orderWithRelations) {
    return null;
  }

  const updatedOrder = await prisma.order.update({
    where: { id: order.id },
    data: {
      status: "PAID",
      stripePaymentId: transactionId || order.stripePaymentId || null,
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
          ticketType: true,
        },
      },
      invoice: true,
    },
  });

  const tickets = [];
  for (const ticket of updatedOrder.tickets) {
    const qr = await generateQR(ticket.qrCode);
    const updatedTicket = await prisma.ticket.update({
      where: { id: ticket.id },
      data: { qrImageBase64: qr.imageBase64 },
      include: { ticketType: true },
    });
    tickets.push(updatedTicket);
  }

  await logAudit({
    action: "PAYPHONE_PAYMENT_SUCCESS",
    outcome: "SUCCESS",
    entityType: "Order",
    entityId: updatedOrder.id,
    partyId: updatedOrder.partyId || null,
    partyEmail: updatedOrder.buyerEmail || null,
    metadata: {
      orderNumber: updatedOrder.orderNumber,
      transactionId,
    },
  });

  sriService.processInvoice(updatedOrder.id).catch((error) => {
    logger.error("payphone", "finalizeApprovedOrder", "Error procesando factura tras pago aprobado", {
      entityType: "Order",
      entityId: updatedOrder.id,
      context: { message: error.message },
    });
  });

  await notificationService.notify(updatedOrder.party, "ticketConfirmation", {
    order: updatedOrder,
    tickets,
    eventName: updatedOrder.tickets?.[0]?.ticketType?.name || "Evento",
  }).catch((error) => {
    logger.error("payphone", "notify", "Error enviando notificación Payphone", {
      entityType: "Order",
      entityId: updatedOrder.id,
      context: { message: error.message },
    });
  });

  return updatedOrder;
}

async function handleWebhook(payload) {
  const clientTransactionId = payload.clientTransactionId || payload.client_transacction_id || payload.clientTransactionID;
  const transactionStatus = payload.transactionStatus || payload.status;
  const transactionId = payload.transactionId || payload.id || null;

  if (!clientTransactionId) {
    throw new AppError("PAY_004", {
      provider: "PAYPHONE",
      reason: "MISSING_CLIENT_TRANSACTION_ID",
    });
  }

  const order = await prisma.order.findUnique({ where: { id: clientTransactionId } });
  if (!order) {
    throw new AppError("ORD_002", { orderId: clientTransactionId });
  }

  if (transactionStatus === "Approved") {
    return finalizeApprovedOrder(order, transactionId);
  }

  await logAudit({
    action: "PAYPHONE_PAYMENT_FAILED",
    outcome: "FAILURE",
    entityType: "Order",
    entityId: order.id,
    partyId: order.partyId || null,
    partyEmail: order.buyerEmail || null,
    metadata: { payload },
    errorCode: "PAY_001",
    errorDetail: JSON.stringify(payload),
  });

  return order;
}

module.exports = {
  createPayment,
  confirmPayment,
  verifyTransaction,
  handleWebhook,
};
