const prisma = require("../config/prisma");
const { AppError } = require("../utils/errors");

const WEB_METHODS = new Set([
  "PAYPHONE_CARD",
  "PAYPHONE_WALLET",
  "DATAFAST_WEB",
  "DEUNA_QR",
  "TRANSFER",
]);

const CASHIER_METHODS = new Set([
  "PAYPHONE_CARD",
  "PAYPHONE_WALLET",
  "DATAFAST_POS",
  "DEUNA_QR",
  "CASH",
]);

function toNumber(value) {
  return Number(value || 0);
}

function roundMoney(value) {
  return Number((Math.round((Number(value) + Number.EPSILON) * 100) / 100).toFixed(2));
}

function assertValidChannelMethod(paymentMethod, channel) {
  const normalizedChannel = String(channel || "WEB").toUpperCase();
  const normalizedMethod = String(paymentMethod || "").toUpperCase();

  if (normalizedChannel === "WEB" || normalizedChannel === "APP") {
    if (!WEB_METHODS.has(normalizedMethod)) {
      throw new AppError("PAY_006", {
        paymentMethod: normalizedMethod,
        channel: normalizedChannel,
      });
    }
    return;
  }

  if (normalizedChannel === "CASHIER") {
    if (!CASHIER_METHODS.has(normalizedMethod)) {
      throw new AppError("PAY_006", {
        paymentMethod: normalizedMethod,
        channel: normalizedChannel,
      });
    }
    return;
  }

  throw new AppError("PAY_006", {
    paymentMethod: normalizedMethod,
    channel: normalizedChannel,
  });
}

function matchesFeeScope(scope, paymentMethod) {
  const normalizedMethod = String(paymentMethod || "").toUpperCase();

  if (!scope || scope === "ALL" || scope === "ALL_PAYMENT_METHODS") {
    return true;
  }

  if (scope === "TRANSFER_ONLY") {
    return normalizedMethod === "TRANSFER";
  }

  if (scope === "CASH_ONLY") {
    return normalizedMethod === "CASH";
  }

  if (scope === "CARD_ONLY") {
    return [
      "PAYPHONE_CARD",
      "PAYPHONE_WALLET",
      "DATAFAST_WEB",
      "DATAFAST_POS",
      "DEUNA_QR",
    ].includes(normalizedMethod);
  }

  return false;
}

function paymentMethodAllowedByEventConfig(paymentMethod, paymentConfig) {
  if (!paymentConfig) {
    return true;
  }

  const normalizedMethod = String(paymentMethod || "").toUpperCase();

  if (normalizedMethod === "TRANSFER") {
    return paymentConfig.allowTransfer;
  }

  if (normalizedMethod === "CASH") {
    return paymentConfig.allowCash;
  }

  return paymentConfig.allowCard;
}

function buildSelectionMap(ticketSelections = []) {
  const selectionMap = new Map();

  for (const selection of ticketSelections) {
    const ticketTypeId = selection.ticketTypeId;
    const quantity = Number(selection.quantity || 0);

    if (!ticketTypeId || quantity <= 0) {
      continue;
    }

    selectionMap.set(ticketTypeId, (selectionMap.get(ticketTypeId) || 0) + quantity);
  }

  return selectionMap;
}

function ensureSaleWindow(ticketType, now) {
  if (ticketType.saleStartsAt && new Date(ticketType.saleStartsAt) > now) {
    throw new AppError("ORD_003", {
      ticketTypeId: ticketType.id,
      reason: "SALE_NOT_STARTED",
    });
  }

  if (ticketType.saleEndsAt && new Date(ticketType.saleEndsAt) < now) {
    throw new AppError("ORD_003", {
      ticketTypeId: ticketType.id,
      reason: "SALE_ENDED",
    });
  }
}

function buildBreakdown({ subtotal, fees, taxTotal, total, ticketCount, taxLabel }) {
  const feeText = fees.length
    ? fees.map((fee) => `${fee.label}: $${fee.amount.toFixed(2)}`).join(" | ")
    : "Sin cargos adicionales";

  return [
    `${ticketCount} ticket(s)`,
    `Subtotal: $${subtotal.toFixed(2)}`,
    feeText,
    `${taxLabel}: $${taxTotal.toFixed(2)}`,
    `Total: $${total.toFixed(2)}`,
  ].join(" · ");
}

async function calculatePricing(eventId, ticketSelections, paymentMethod, channel = "WEB") {
  assertValidChannelMethod(paymentMethod, channel);

  const selectionMap = buildSelectionMap(ticketSelections);
  if (!selectionMap.size) {
    throw new AppError("ORD_001", { reason: "NO_TICKETS_SELECTED" });
  }

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      paymentConfig: {
        include: {
          taxRate: true,
        },
      },
      feeConfigs: {
        where: { isActive: true },
        include: { feeType: true },
      },
      ticketTypes: {
        where: {
          id: { in: [...selectionMap.keys()] },
          isActive: true,
        },
      },
    },
  });

  if (!event) {
    throw new AppError("ORD_002", { eventId });
  }

  if (!paymentMethodAllowedByEventConfig(paymentMethod, event.paymentConfig)) {
    throw new AppError("PAY_007", {
      eventId,
      paymentMethod,
      channel,
    });
  }

  const ticketTypeMap = new Map(event.ticketTypes.map((ticketType) => [ticketType.id, ticketType]));
  const now = new Date();
  let subtotal = 0;
  let ticketCount = 0;

  for (const [ticketTypeId, quantity] of selectionMap.entries()) {
    const ticketType = ticketTypeMap.get(ticketTypeId);

    if (!ticketType) {
      throw new AppError("ORD_001", {
        ticketTypeId,
        reason: "TICKET_TYPE_NOT_FOUND",
      });
    }

    ensureSaleWindow(ticketType, now);

    if (quantity < ticketType.minPerOrder || quantity > ticketType.maxPerOrder) {
      throw new AppError("ORD_004", {
        ticketTypeId,
        quantity,
        minPerOrder: ticketType.minPerOrder,
        maxPerOrder: ticketType.maxPerOrder,
      });
    }

    const available = ticketType.quantity - ticketType.sold;
    if (available < quantity) {
      throw new AppError("ORD_001", {
        ticketTypeId,
        quantity,
        available,
      });
    }

    subtotal += toNumber(ticketType.price) * quantity;
    ticketCount += quantity;
  }

  subtotal = roundMoney(subtotal);

  let taxRate = event.paymentConfig?.taxRate || null;
  if (!taxRate) {
    taxRate = await prisma.taxRate.findFirst({
      where: {
        isDefault: true,
        isActive: true,
      },
      orderBy: { createdAt: "asc" },
    });
  }

  const fees = [];
  let feesTotal = 0;
  for (const feeConfig of event.feeConfigs || []) {
    const feeType = feeConfig.feeType;
    if (!feeType || !feeType.isActive || !matchesFeeScope(feeType.scope, paymentMethod)) {
      continue;
    }

    const calculationType = feeConfig.calculationType || feeType.calculationType;
    const value = feeConfig.valueOverride ?? feeType.value;
    let amount = 0;

    if (calculationType === "PERCENTAGE") {
      amount = subtotal * (toNumber(value) / 100);
    } else {
      amount = toNumber(value);
    }

    amount = roundMoney(amount);

    fees.push({
      label: feeType.name,
      amount,
      isAbsorbed: feeType.isAbsorbed,
      feeTypeId: feeType.id,
    });

    if (!feeType.isAbsorbed) {
      feesTotal += amount;
    }
  }

  feesTotal = roundMoney(feesTotal);

  const taxPercentage = taxRate ? toNumber(taxRate.rate) : 0;
  const taxableBase = roundMoney(subtotal + feesTotal);
  const taxAmount = roundMoney(taxableBase * (taxPercentage / 100));
  const total = roundMoney(subtotal + feesTotal + taxAmount);
  const taxLabel = taxRate ? taxRate.name : "Impuesto";

  return {
    subtotal,
    fees,
    feesTotal,
    tax: {
      label: taxLabel,
      amount: taxAmount,
      percentage: taxPercentage,
      taxRateId: taxRate?.id || null,
    },
    taxTotal: taxAmount,
    total,
    ticketCount,
    breakdown: buildBreakdown({
      subtotal,
      fees,
      taxTotal: taxAmount,
      total,
      ticketCount,
      taxLabel,
    }),
  };
}

async function validatePromoCode(code, eventId, subtotal) {
  const normalizedCode = String(code || "").trim().toUpperCase();
  if (!normalizedCode) {
    return {
      valid: false,
      promotionId: null,
      discountAmount: 0,
      label: null,
    };
  }

  const now = new Date();
  const promotion = await prisma.promotion.findFirst({
    where: {
      eventId,
      code: {
        equals: normalizedCode,
        mode: "insensitive",
      },
      isActive: true,
      startsAt: { lte: now },
      OR: [{ endsAt: null }, { endsAt: { gte: now } }],
    },
  });

  if (!promotion) {
    return {
      valid: false,
      promotionId: null,
      discountAmount: 0,
      label: null,
    };
  }

  if (promotion.usageLimit && promotion.usedCount >= promotion.usageLimit) {
    return {
      valid: false,
      promotionId: promotion.id,
      discountAmount: 0,
      label: promotion.name,
    };
  }

  let discountAmount = 0;
  if (promotion.discountType === "PERCENTAGE") {
    discountAmount = roundMoney(toNumber(subtotal) * (toNumber(promotion.value) / 100));
  } else {
    discountAmount = roundMoney(toNumber(promotion.value));
  }

  if (discountAmount > toNumber(subtotal)) {
    discountAmount = roundMoney(subtotal);
  }

  return {
    valid: true,
    promotionId: promotion.id,
    discountAmount,
    label: promotion.name,
  };
}

module.exports = {
  calculatePricing,
  validatePromoCode,
};
