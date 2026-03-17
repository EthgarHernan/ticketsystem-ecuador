const express = require("express");

const prisma = require("../config/prisma");
const { requireAuth, requirePermission } = require("../middleware/permissions");
const { AppError } = require("../utils/errors");
const { logAudit } = require("../utils/auditLogger");
const transferValidationService = require("../services/transferValidationService");

const router = express.Router();

function getRequestMeta(req) {
  return {
    partyId: req.party?.id || null,
    partyEmail: req.party?.email || null,
    ipAddress: req.ip || null,
    userAgent: req.get("user-agent") || null,
    requestId: req.requestId || null,
  };
}

router.get("/pending", requireAuth, requirePermission("transfers.view"), async (req, res, next) => {
  try {
    const result = await transferValidationService.getPendingReviews(req.query.page, req.query.limit);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

router.get("/fraud-flags", requireAuth, requirePermission("fraud.view"), async (req, res, next) => {
  try {
    const where = {
      ...(req.query.type ? { type: req.query.type } : {}),
      ...(req.query.resolved === "true" ? { resolvedAt: { not: null } } : {}),
      ...(req.query.resolved === "false" ? { resolvedAt: null } : {}),
      ...(req.query.partyEmail
        ? {
            party: {
              email: {
                contains: req.query.partyEmail,
                mode: "insensitive",
              },
            },
          }
        : {}),
    };

    const data = await prisma.fraudFlag.findMany({
      where,
      include: {
        party: true,
        resolver: true,
        order: true,
      },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({ data, total: data.length });
  } catch (error) {
    next(error);
  }
});

router.post("/fraud-flags/:id/resolve", requireAuth, requirePermission("fraud.manage"), async (req, res, next) => {
  const auditBase = getRequestMeta(req);

  try {
    const existing = await prisma.fraudFlag.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new AppError("ORD_002");
    }

    const updated = await prisma.fraudFlag.update({
      where: { id: req.params.id },
      data: {
        resolvedBy: req.party.id,
        resolvedAt: new Date(),
        resolution: req.body.resolution || null,
      },
    });

    await logAudit({
      ...auditBase,
      action: "FRAUD_FLAG_RESOLVED",
      outcome: "SUCCESS",
      entityType: "FraudFlag",
      entityId: updated.id,
      dataBefore: {
        resolvedAt: existing.resolvedAt,
        resolution: existing.resolution,
      },
      dataAfter: {
        resolvedAt: updated.resolvedAt,
        resolution: updated.resolution,
      },
    });

    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
});

router.get("/:id", requireAuth, requirePermission("transfers.view"), async (req, res, next) => {
  try {
    const validation = await prisma.transferValidation.findUnique({
      where: { id: req.params.id },
      include: {
        order: {
          include: {
            party: true,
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
        },
        reviewer: true,
      },
    });

    if (!validation) {
      throw new AppError("ORD_002");
    }

    res.status(200).json({ data: validation });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/approve", requireAuth, requirePermission("transfers.approve"), async (req, res, next) => {
  try {
    const result = await transferValidationService.approveTransfer(req.params.id, req.party.id, { note: req.body.note || null });
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/reject", requireAuth, requirePermission("transfers.reject"), async (req, res, next) => {
  try {
    const result = await transferValidationService.rejectTransfer(req.params.id, req.party.id, req.body.reason, {
      markAsFraud: Boolean(req.body.markAsFraud),
    });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

module.exports = router;

