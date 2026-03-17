const crypto = require("crypto");

const prisma = require("../config/prisma");
const { AppError } = require("../utils/errors");
const { logAudit } = require("../utils/auditLogger");
const { logger } = require("../utils/systemLogger");
const payphoneService = require("../services/payphoneService");
const datafastService = require("../services/datafastService");
const deunaService = require("../services/deunaService");
const { serializeOrder } = require("./orderController");

function getRequestMeta(req) {
  return {
    partyId: req.party?.id || null,
    partyEmail: req.party?.email || null,
    ipAddress: req.ip || null,
    userAgent: req.get("user-agent") || null,
    requestId: req.requestId || null,
  };
}

function getRawBody(req) {
  if (Buffer.isBuffer(req.body)) {
    return req.body;
  }

  if (typeof req.body === "string") {
    return Buffer.from(req.body, "utf8");
  }

  return Buffer.from(JSON.stringify(req.body || {}), "utf8");
}

function parseWebhookPayload(req) {
  const rawBody = getRawBody(req);
  try {
    return JSON.parse(rawBody.toString("utf8") || "{}");
  } catch (_error) {
    throw new AppError("PAY_004", { reason: "INVALID_WEBHOOK_PAYLOAD" });
  }
}

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(String(left || ""), "utf8");
  const rightBuffer = Buffer.from(String(right || ""), "utf8");

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function computeHmac(rawBody, secret) {
  return crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
}

function getFrontendBaseUrl(req) {
  return req.get("origin") || process.env.FRONTEND_URL || "http://localhost:3000";
}

async function loadOrderForInitiation(req) {
  const orderNumber = String(req.body?.orderNumber || "").trim();
  if (!orderNumber) {
    throw new AppError("PAY_006", { reason: "ORDER_NUMBER_REQUIRED" });
  }

  const order = await prisma.order.findUnique({
    where: { orderNumber },
  });

  if (!order) {
    throw new AppError("ORD_002", { orderNumber });
  }

  const canAccess = req.party && (req.party.id === order.partyId || req.permissions?.includes("orders.view"));
  if (!canAccess) {
    throw new AppError("AUTH_005");
  }

  if (["PAID", "CANCELLED", "REFUNDED"].includes(order.status)) {
    throw new AppError("PAY_006", {
      reason: "ORDER_NOT_INITIABLE",
      orderStatus: order.status,
      orderNumber: order.orderNumber,
    });
  }

  return order;
}

async function prepareOrderForProvider(order, paymentMethod) {
  const nextStatus = paymentMethod === "TRANSFER" ? "AWAITING_TRANSFER" : "PENDING";
  const nextExpiry = nextStatus === "PENDING" ? (order.expiresAt || new Date(Date.now() + 15 * 60 * 1000)) : null;

  if (order.paymentMethod === paymentMethod && order.status === nextStatus) {
    return order;
  }

  return prisma.order.update({
    where: { id: order.id },
    data: {
      paymentMethod,
      status: nextStatus,
      expiresAt: nextExpiry,
    },
  });
}

async function verifyWebhookSignature(provider, req) {
  const rawBody = getRawBody(req);
  const providerMap = {
    payphone: {
      secret: process.env.PAYPHONE_WEBHOOK_SECRET,
      header: req.get("x-payphone-signature") || req.get("x-signature") || "",
    },
    datafast: {
      secret: process.env.DATAFAST_WEBHOOK_SECRET,
      header: req.get("x-datafast-signature") || req.get("x-signature") || "",
    },
    deuna: {
      secret: process.env.PAGOMEDIOS_WEBHOOK_SECRET,
      header: req.get("x-pagomedios-signature") || req.get("x-signature") || "",
    },
  };

  const config = providerMap[provider];
  if (!config) {
    return false;
  }

  if (config.secret) {
    const expected = computeHmac(rawBody, config.secret);
    return safeEqual(expected, config.header);
  }

  if (process.env.NODE_ENV === "development") {
    return req.get("x-sandbox-signature") === `${provider}-sandbox`;
  }

  return false;
}

async function logWebhookFailure(provider, req, details = {}) {
  await logAudit({
    ...getRequestMeta(req),
    action: provider === "payphone"
      ? "PAYPHONE_PAYMENT_FAILED"
      : provider === "datafast"
        ? "DATAFAST_PAYMENT_FAILED"
        : "DEUNA_PAYMENT_FAILED",
    outcome: "FAILURE",
    entityType: "Webhook",
    metadata: {
      provider,
      ...details,
    },
    errorCode: "PAY_005",
    errorDetail: details.reason || "Webhook signature verification failed",
  });
}

async function initiatePayphonePayment(req, res, next) {
  try {
    const order = await loadOrderForInitiation(req);
    const requestedMethod = ["PAYPHONE_CARD", "PAYPHONE_WALLET"].includes(req.body?.paymentMethod)
      ? req.body.paymentMethod
      : (order.paymentMethod === "PAYPHONE_WALLET" ? "PAYPHONE_WALLET" : "PAYPHONE_CARD");
    const preparedOrder = await prepareOrderForProvider(order, requestedMethod);
    const payment = await payphoneService.createPayment(preparedOrder, getFrontendBaseUrl(req));

    res.status(200).json({
      orderNumber: preparedOrder.orderNumber,
      paymentUrl: payment.paymentUrl,
      transactionId: payment.transactionId,
      sandbox: Boolean(payment.sandbox),
    });
  } catch (error) {
    next(error);
  }
}

async function initiateDatafastPayment(req, res, next) {
  try {
    const order = await loadOrderForInitiation(req);
    const preparedOrder = await prepareOrderForProvider(order, "DATAFAST_WEB");
    const checkout = await datafastService.createCheckoutSession(preparedOrder);

    res.status(200).json({
      orderNumber: preparedOrder.orderNumber,
      checkoutId: checkout.checkoutId,
      scriptUrl: checkout.scriptUrl,
      sandbox: Boolean(checkout.sandbox),
    });
  } catch (error) {
    next(error);
  }
}

async function initiateDeunaPayment(req, res, next) {
  try {
    const order = await loadOrderForInitiation(req);
    const preparedOrder = await prepareOrderForProvider(order, "DEUNA_QR");
    const qrSession = await deunaService.createQRPayment(preparedOrder);

    await prisma.order.update({
      where: { id: preparedOrder.id },
      data: {
        stripeSessionId: qrSession.sessionId || preparedOrder.stripeSessionId || null,
      },
    });

    res.status(200).json({
      orderNumber: preparedOrder.orderNumber,
      qrImageBase64: qrSession.qrImageBase64,
      sessionId: qrSession.sessionId,
      expiresAt: qrSession.expiresAt,
      sandbox: Boolean(qrSession.sandbox),
    });
  } catch (error) {
    next(error);
  }
}

async function handleProviderWebhook(provider, req, res, next) {
  try {
    const validSignature = await verifyWebhookSignature(provider, req);
    if (!validSignature) {
      await logWebhookFailure(provider, req, { reason: "INVALID_SIGNATURE" });
      throw new AppError("PAY_005");
    }

    const payload = parseWebhookPayload(req);
    let result = null;

    if (provider === "payphone") {
      result = await payphoneService.handleWebhook(payload);
    } else if (provider === "datafast") {
      const orderId = payload.orderId || payload.clientTransactionId || payload.client_transaction_id;
      const success = payload.success === true || payload.status === "PAID" || payload.resultCode === "000.100.110";
      if (!orderId) {
        throw new AppError("PAY_004", { provider: "DATAFAST", reason: "MISSING_ORDER_ID" });
      }
      if (success) {
        result = await datafastService.finalizePaidOrder(orderId, payload.transactionId || payload.id || null, {
          providerPayload: payload,
        });
      } else {
        await logWebhookFailure(provider, req, { reason: "PAYMENT_NOT_APPROVED", payload });
      }
    } else if (provider === "deuna") {
      result = await deunaService.handleWebhook(payload);
    }

    res.status(200).json({ received: true, provider, processed: true, result: result ? true : false });
  } catch (error) {
    next(error);
  }
}

async function handlePayphoneWebhook(req, res, next) {
  return handleProviderWebhook("payphone", req, res, next);
}

async function handleDatafastWebhook(req, res, next) {
  return handleProviderWebhook("datafast", req, res, next);
}

async function handleDeunaWebhook(req, res, next) {
  return handleProviderWebhook("deuna", req, res, next);
}

async function getPaymentStatus(req, res, next) {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.orderId },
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
        invoice: true,
        transferValidation: true,
        feeDetails: true,
      },
    });

    if (!order) {
      throw new AppError("ORD_002");
    }

    res.status(200).json({
      orderStatus: order.status,
      invoiceStatus: order.invoice?.status || null,
      transferStatus: order.transferValidation
        ? {
            aiAnalysisStatus: order.transferValidation.aiAnalysisStatus,
            aiVerdict: order.transferValidation.aiVerdict,
            reviewDecision: order.transferValidation.reviewDecision,
          }
        : null,
      order: serializeOrder(order),
    });
  } catch (error) {
    next(error);
  }
}

async function getDeunaStatus(req, res, next) {
  try {
    const status = await deunaService.checkPaymentStatus(req.params.sessionId);
    res.status(200).json(status);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  initiatePayphonePayment,
  initiateDatafastPayment,
  initiateDeunaPayment,
  handlePayphoneWebhook,
  handleDatafastWebhook,
  handleDeunaWebhook,
  getPaymentStatus,
  getDeunaStatus,
};
