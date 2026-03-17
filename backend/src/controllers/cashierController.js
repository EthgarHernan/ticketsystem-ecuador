const fs = require("fs");
const path = require("path");

const prisma = require("../config/prisma");
const { AppError } = require("../utils/errors");
const { logAudit } = require("../utils/auditLogger");
const { logger } = require("../utils/systemLogger");

const uploadsDir = path.resolve(__dirname, "../../uploads/shifts");
fs.mkdirSync(uploadsDir, { recursive: true });

function decimalToNumber(value) {
  return value == null ? 0 : Number(value);
}

function getRequestMeta(req) {
  return {
    partyId: req.party?.id || null,
    partyEmail: req.party?.email || null,
    ipAddress: req.ip || null,
    userAgent: req.get("user-agent") || null,
    requestId: req.requestId || null,
  };
}

function parseNotes(value) {
  if (!value) {
    return {};
  }

  try {
    return JSON.parse(value);
  } catch (_error) {
    return { noteText: value };
  }
}

function mergeNotes(existing, patch) {
  return JSON.stringify({
    ...parseNotes(existing),
    ...patch,
  });
}

function escapePdfText(text) {
  return String(text).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function writeSimplePdf(filePath, lines) {
  const content = lines
    .map((line, index) => `BT /F1 11 Tf 40 ${780 - index * 16} Td (${escapePdfText(line)}) Tj ET`)
    .join("\n");

  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Count 1 /Kids [3 0 R] >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj",
    "4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
    `5 0 obj << /Length ${Buffer.byteLength(content, "utf8")} >> stream\n${content}\nendstream endobj`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];

  objects.forEach((object) => {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${object}\n`;
  });

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  fs.writeFileSync(filePath, pdf, "utf8");
}

async function getCompanyName() {
  const setting = await prisma.systemSetting.findFirst({
    where: { key: "company_name" },
    select: { value: true },
  });

  return setting?.value || "TicketSystem";
}

async function buildShiftSummary(shiftId) {
  const orders = await prisma.order.findMany({
    where: { shiftId },
    select: {
      id: true,
      orderNumber: true,
      total: true,
      status: true,
      paymentMethod: true,
      buyerName: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  const totalsByMethod = orders.reduce((acc, order) => {
    const key = order.paymentMethod;
    acc[key] = (acc[key] || 0) + decimalToNumber(order.total);
    return acc;
  }, {});

  const paidCashTotal = orders
    .filter((order) => order.status === "PAID" && order.paymentMethod === "CASH")
    .reduce((sum, order) => sum + decimalToNumber(order.total), 0);

  const cancelledCashTotal = orders
    .filter((order) => order.status === "CANCELLED" && order.paymentMethod === "CASH")
    .reduce((sum, order) => sum + decimalToNumber(order.total), 0);

  return {
    orders,
    totalsByMethod,
    paidCashTotal,
    cancelledCashTotal,
  };
}

async function openShift(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const { registerId, openingAmount, openingDenominations } = req.body;

    const register = await prisma.cashRegister.findFirst({
      where: { id: registerId, isActive: true },
    });

    if (!register) {
      throw new AppError("Caja no encontrada o inactiva", 404, { registerId });
    }

    const existingCashierShift = await prisma.cashShift.findFirst({
      where: {
        cashierId: req.party.id,
        status: "OPEN",
      },
    });

    if (existingCashierShift) {
      throw new AppError("CAJ_001");
    }

    const existingRegisterShift = await prisma.cashShift.findFirst({
      where: {
        registerId,
        status: "OPEN",
      },
    });

    if (existingRegisterShift) {
      throw new AppError("CAJ_002");
    }

    const shift = await prisma.cashShift.create({
      data: {
        registerId,
        cashierId: req.party.id,
        openedById: req.party.id,
        openingAmount: Number(openingAmount || 0),
        notes: mergeNotes(null, {
          openingDenominations: openingDenominations || null,
        }),
      },
      include: {
        register: true,
        cashier: true,
      },
    });

    await logAudit({
      ...auditBase,
      action: "SHIFT_OPENED",
      outcome: "SUCCESS",
      entityType: "CashShift",
      entityId: shift.id,
      dataAfter: {
        registerId: shift.registerId,
        openingAmount: shift.openingAmount,
        openingDenominations: openingDenominations || null,
      },
    });

    res.status(201).json({ success: true, data: shift });
  } catch (error) {
    await logAudit({
      ...auditBase,
      action: "SHIFT_OPENED",
      outcome: "FAILURE",
      entityType: "CashShift",
      metadata: { registerId: req.body?.registerId || null },
      errorCode: error.errorCode || null,
      errorDetail: error.message,
    });
    next(error);
  }
}

async function getCurrentShift(req, res, next) {
  try {
    const shift = await prisma.cashShift.findFirst({
      where: {
        cashierId: req.party.id,
        status: "OPEN",
      },
      include: {
        register: true,
        vaultTransfers: true,
        differences: true,
      },
      orderBy: { openedAt: "desc" },
    });

    if (!shift) {
      throw new AppError("No existe un turno abierto para este cajero", 404);
    }

    const summary = await buildShiftSummary(shift.id);

    res.status(200).json({
      data: {
        ...shift,
        summary: {
          totalOrders: summary.orders.length,
          totalsByMethod: summary.totalsByMethod,
          paidCashTotal: summary.paidCashTotal,
          cancelledCashTotal: summary.cancelledCashTotal,
          latestTransfers: shift.vaultTransfers.slice(0, 5),
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

async function closeShift(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const currentShift = await prisma.cashShift.findUnique({
      where: { id: req.shift.id },
      include: {
        register: true,
        cashier: true,
      },
    });

    if (!currentShift || currentShift.status !== "OPEN") {
      throw new AppError("No existe un turno abierto para cerrar", 404);
    }

    const { closingAmount, closingDenominations, differenceNote } = req.body;
    const summary = await buildShiftSummary(currentShift.id);
    const expectedAmount = Number((decimalToNumber(currentShift.openingAmount) + summary.paidCashTotal - summary.cancelledCashTotal).toFixed(2));
    const actualAmount = Number(Number(closingAmount || 0).toFixed(2));
    const difference = Number((actualAmount - expectedAmount).toFixed(2));

    if (difference !== 0 && !differenceNote) {
      throw new AppError("Debes ingresar una nota cuando existe diferencia de caja", 400, {
        expectedAmount,
        actualAmount,
      });
    }

    const companyName = await getCompanyName();
    const reportPath = path.resolve(uploadsDir, `${currentShift.id}.pdf`);
    const reportLines = [
      companyName,
      "CIERRE DE CAJA",
      `Turno: ${currentShift.id}`,
      `Cajero: ${currentShift.cashier.displayName}`,
      `Ventanilla: ${currentShift.register.name}`,
      `Apertura: $${decimalToNumber(currentShift.openingAmount).toFixed(2)}`,
      `Esperado: $${expectedAmount.toFixed(2)}`,
      `Declarado: $${actualAmount.toFixed(2)}`,
      `Diferencia: $${difference.toFixed(2)}`,
      `Metodos: ${JSON.stringify(summary.totalsByMethod)}`,
      `Denominaciones: ${JSON.stringify(closingDenominations || null)}`,
      `Nota diferencia: ${differenceNote || "N/A"}`,
      "Firmas: __________________ / __________________",
    ];

    writeSimplePdf(reportPath, reportLines);

    const updatedShift = await prisma.$transaction(async (tx) => {
      const shift = await tx.cashShift.update({
        where: { id: currentShift.id },
        data: {
          expectedClosingAmount: expectedAmount,
          actualClosingAmount: actualAmount,
          closedById: req.party.id,
          closedAt: new Date(),
          status: "PENDING_REVIEW",
          notes: mergeNotes(currentShift.notes, {
            closingDenominations: closingDenominations || null,
            differenceNote: differenceNote || null,
            reportPath: `/uploads/shifts/${currentShift.id}.pdf`,
          }),
        },
      });

      if (difference !== 0) {
        await tx.cashierDifference.create({
          data: {
            shiftId: currentShift.id,
            expectedAmount,
            actualAmount,
            differenceAmount: difference,
            notes: differenceNote || null,
          },
        });
      }

      return shift;
    });

    await logAudit({
      ...auditBase,
      action: "SHIFT_CLOSED",
      outcome: "SUCCESS",
      entityType: "CashShift",
      entityId: updatedShift.id,
      metadata: {
        expectedAmount,
        closingAmount: actualAmount,
        difference,
      },
    });

    res.status(200).json({
      success: true,
      data: {
        ...updatedShift,
        reportUrl: `/uploads/shifts/${currentShift.id}.pdf`,
      },
    });
  } catch (error) {
    await logAudit({
      ...auditBase,
      action: "SHIFT_CLOSED",
      outcome: "FAILURE",
      entityType: "CashShift",
      entityId: req.shift?.id || null,
      errorCode: error.errorCode || null,
      errorDetail: error.message,
    });
    next(error);
  }
}

async function getShiftReport(req, res, next) {
  try {
    const shift = await prisma.cashShift.findUnique({
      where: { id: req.params.id },
      include: {
        register: true,
        cashier: true,
        vaultTransfers: true,
        differences: true,
      },
    });

    if (!shift) {
      throw new AppError("Turno no encontrado", 404);
    }

    const reportPath = path.resolve(uploadsDir, `${shift.id}.pdf`);
    if (fs.existsSync(reportPath)) {
      return res.sendFile(reportPath);
    }

    const summary = await buildShiftSummary(shift.id);
    return res.status(200).json({
      data: {
        shift,
        summary,
      },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  openShift,
  getCurrentShift,
  closeShift,
  getShiftReport,
};
