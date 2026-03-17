const prisma = require("../config/prisma");
const { AppError } = require("../utils/errors");
const { logAudit } = require("../utils/auditLogger");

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

function buildTransferNotes(note, denominations) {
  return JSON.stringify({
    note: note || null,
    denominations: denominations || null,
  });
}

async function getPendingShifts(req, res, next) {
  try {
    const data = await prisma.cashShift.findMany({
      where: { status: "PENDING_REVIEW" },
      include: {
        register: true,
        cashier: true,
        differences: true,
      },
      orderBy: { closedAt: "asc" },
    });

    res.status(200).json({ data, total: data.length });
  } catch (error) {
    next(error);
  }
}

async function createVaultTransfer(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const { shiftId, type, amount, denominations, note } = req.body;
    const shift = await prisma.cashShift.findUnique({ where: { id: shiftId } });

    if (!shift) {
      throw new AppError("Turno no encontrado", 404);
    }

    const transferType = ["TO_VAULT", "FROM_VAULT"].includes(type)
      ? type
      : type === "IN"
        ? "FROM_VAULT"
        : type === "OUT"
          ? "TO_VAULT"
          : null;

    if (!transferType) {
      throw new AppError("Tipo de transferencia inválido", 400);
    }

    const transfer = await prisma.vaultTransfer.create({
      data: {
        shiftId,
        transferType,
        amount: Number(amount || 0),
        notes: buildTransferNotes(note, denominations),
      },
    });

    await logAudit({
      ...auditBase,
      action: transferType === "FROM_VAULT" ? "VAULT_TRANSFER_IN" : "VAULT_TRANSFER_OUT",
      outcome: "SUCCESS",
      entityType: "VaultTransfer",
      entityId: transfer.id,
      metadata: {
        shiftId,
        amount: Number(amount || 0),
        transferType,
      },
    });

    res.status(201).json({ success: true, data: transfer });
  } catch (error) {
    await logAudit({
      ...auditBase,
      action: "VAULT_TRANSFER_OUT",
      outcome: "FAILURE",
      entityType: "VaultTransfer",
      metadata: { shiftId: req.body?.shiftId || null },
      errorCode: error.errorCode || null,
      errorDetail: error.message,
    });
    next(error);
  }
}

async function approveShift(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const existing = await prisma.cashShift.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new AppError("Turno no encontrado", 404);
    }

    const updated = await prisma.cashShift.update({
      where: { id: req.params.id },
      data: {
        status: "CLOSED",
        notes: JSON.stringify({
          ...parseNotes(existing.notes),
          vaultApproval: {
            receivedAmount: req.body.receivedAmount || null,
            receivedDenominations: req.body.receivedDenominations || null,
            approvedBy: req.party.id,
            approvedAt: new Date().toISOString(),
          },
        }),
      },
    });

    await logAudit({
      ...auditBase,
      action: "SHIFT_APPROVED",
      outcome: "SUCCESS",
      entityType: "CashShift",
      entityId: updated.id,
      metadata: {
        receivedAmount: req.body.receivedAmount || null,
      },
    });

    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    await logAudit({
      ...auditBase,
      action: "SHIFT_APPROVED",
      outcome: "FAILURE",
      entityType: "CashShift",
      entityId: req.params.id,
      errorCode: error.errorCode || null,
      errorDetail: error.message,
    });
    next(error);
  }
}

async function rejectShift(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const existing = await prisma.cashShift.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new AppError("Turno no encontrado", 404);
    }

    const updated = await prisma.cashShift.update({
      where: { id: req.params.id },
      data: {
        status: "OPEN",
        closedAt: null,
        actualClosingAmount: null,
        expectedClosingAmount: null,
        closedById: null,
        notes: JSON.stringify({
          ...parseNotes(existing.notes),
          vaultRejection: {
            reason: req.body.reason || null,
            rejectedBy: req.party.id,
            rejectedAt: new Date().toISOString(),
          },
        }),
      },
    });

    await logAudit({
      ...auditBase,
      action: "SHIFT_DISPUTED",
      outcome: "SUCCESS",
      entityType: "CashShift",
      entityId: updated.id,
      metadata: {
        reason: req.body.reason || null,
        schemaFallbackStatus: "OPEN",
      },
    });

    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    await logAudit({
      ...auditBase,
      action: "SHIFT_DISPUTED",
      outcome: "FAILURE",
      entityType: "CashShift",
      entityId: req.params.id,
      errorCode: error.errorCode || null,
      errorDetail: error.message,
    });
    next(error);
  }
}

async function getDailyVaultReport(req, res, next) {
  try {
    const date = req.query.date ? new Date(req.query.date) : new Date();
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);
    const end = new Date(date);
    end.setHours(23, 59, 59, 999);

    const [transfers, shifts, differences] = await Promise.all([
      prisma.vaultTransfer.findMany({
        where: { createdAt: { gte: start, lte: end } },
        include: {
          shift: {
            include: {
              cashier: true,
              register: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.cashShift.findMany({
        where: {
          OR: [
            { openedAt: { gte: start, lte: end } },
            { closedAt: { gte: start, lte: end } },
          ],
        },
        include: {
          cashier: true,
          register: true,
          differences: true,
        },
      }),
      prisma.cashierDifference.findMany({
        where: { createdAt: { gte: start, lte: end } },
        include: {
          shift: {
            include: {
              cashier: true,
              register: true,
            },
          },
        },
      }),
    ]);

    const delivered = transfers
      .filter((item) => item.transferType === "FROM_VAULT")
      .reduce((sum, item) => sum + decimalToNumber(item.amount), 0);

    const received = transfers
      .filter((item) => item.transferType === "TO_VAULT")
      .reduce((sum, item) => sum + decimalToNumber(item.amount), 0);

    const totalDifferences = differences.reduce((sum, item) => sum + decimalToNumber(item.differenceAmount), 0);

    res.status(200).json({
      date: start.toISOString().slice(0, 10),
      summary: {
        delivered,
        received,
        differenceCount: differences.length,
        totalDifferences,
        shiftCount: shifts.length,
      },
      data: {
        transfers,
        shifts,
        differences,
      },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getPendingShifts,
  createVaultTransfer,
  approveShift,
  rejectShift,
  getDailyVaultReport,
};
