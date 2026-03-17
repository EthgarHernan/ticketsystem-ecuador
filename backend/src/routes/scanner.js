const express = require("express");

const prisma = require("../config/prisma");
const { requireAuth, requireRole } = require("../middleware/permissions");
const { AppError } = require("../utils/errors");
const { logAudit } = require("../utils/auditLogger");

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

async function findTicketByQr(qrCode) {
  return prisma.ticket.findUnique({
    where: { qrCode },
    include: {
      order: true,
      ticketType: {
        include: {
          event: {
            include: {
              venue: true,
            },
          },
        },
      },
    },
  });
}

function buildEventPayload(ticket) {
  return {
    name: ticket.ticketType.event.name,
    date: ticket.ticketType.event.date,
    venue: ticket.ticketType.event.venueText || ticket.ticketType.event.venue?.name || null,
  };
}

function buildInvalidResponse(reason, extra = {}) {
  const displayMap = {
    INVALID_CODE: {
      color: "red",
      icon: "✗",
      title: "CODIGO INVALIDO",
      subtitle: "No reconocido en el sistema",
    },
    ALREADY_USED: {
      color: "red",
      icon: "✗",
      title: "YA UTILIZADO",
      subtitle: extra.usedAt ? `Escaneado el ${new Date(extra.usedAt).toLocaleString("es-EC")}` : "Este boleto ya fue utilizado",
    },
    CANCELLED: {
      color: "orange",
      icon: "!",
      title: "BOLETO CANCELADO",
      subtitle: "El boleto fue anulado y no permite ingreso",
    },
    NOT_PAID: {
      color: "orange",
      icon: "!",
      title: "PAGO PENDIENTE",
      subtitle: "La orden aun no tiene pago confirmado",
    },
  };

  return {
    valid: false,
    reason,
    ...extra,
    display: displayMap[reason],
  };
}

router.post("/validate", requireAuth, requireRole("SUPER_ADMIN", "ADMIN", "VALIDATOR", "CASHIER", "BOX_OFFICE_MGR"), async (req, res, next) => {
  const auditBase = getRequestMeta(req);
  const startedAt = Date.now();
  const { qrCode, gate } = req.body || {};

  try {
    if (!qrCode) {
      throw new AppError("SCN_001");
    }

    const ticket = await findTicketByQr(qrCode);

    if (!ticket) {
      const response = buildInvalidResponse("INVALID_CODE");
      await logAudit({
        ...auditBase,
        action: "TICKET_SCANNED_INVALID",
        outcome: "FAILURE",
        entityType: "Ticket",
        metadata: { qrCode, gate: gate || null, reason: "INVALID_CODE" },
        errorCode: "SCN_001",
        duration: Date.now() - startedAt,
      });
      return res.status(404).json(response);
    }

    if (ticket.status === "USED") {
      const response = buildInvalidResponse("ALREADY_USED", {
        usedAt: ticket.scannedAt,
        usedGate: ticket.scannedGate,
      });
      await logAudit({
        ...auditBase,
        action: "TICKET_SCANNED_DUPLICATE",
        outcome: "FAILURE",
        entityType: "Ticket",
        entityId: ticket.id,
        metadata: { qrCode, gate: gate || null, usedAt: ticket.scannedAt, usedGate: ticket.scannedGate || null },
        errorCode: "SCN_002",
        duration: Date.now() - startedAt,
      });
      return res.status(409).json(response);
    }

    if (ticket.status === "CANCELLED") {
      const response = buildInvalidResponse("CANCELLED");
      await logAudit({
        ...auditBase,
        action: "TICKET_SCANNED_INVALID",
        outcome: "FAILURE",
        entityType: "Ticket",
        entityId: ticket.id,
        metadata: { qrCode, gate: gate || null, reason: "CANCELLED" },
        duration: Date.now() - startedAt,
      });
      return res.status(409).json(response);
    }

    if (ticket.order.status !== "PAID") {
      const response = buildInvalidResponse("NOT_PAID");
      await logAudit({
        ...auditBase,
        action: "TICKET_SCANNED_INVALID",
        outcome: "FAILURE",
        entityType: "Ticket",
        entityId: ticket.id,
        metadata: { qrCode, gate: gate || null, reason: "NOT_PAID", orderStatus: ticket.order.status },
        errorCode: "SCN_003",
        duration: Date.now() - startedAt,
      });
      return res.status(402).json(response);
    }

    const updatedTicket = await prisma.ticket.update({
      where: { id: ticket.id },
      data: {
        status: "USED",
        scannedAt: new Date(),
        scannedBy: req.party.id,
        scannedGate: gate || null,
      },
      include: {
        order: true,
        ticketType: {
          include: {
            event: {
              include: {
                venue: true,
              },
            },
          },
        },
      },
    });

    const payload = {
      valid: true,
      display: {
        color: "green",
        icon: "✓",
        title: "ENTRADA VALIDA",
        subtitle: `${updatedTicket.holderName || updatedTicket.order.buyerName} · ${updatedTicket.ticketType.name}`,
      },
      ticket: {
        holderName: updatedTicket.holderName || updatedTicket.order.buyerName,
        ticketTypeName: updatedTicket.ticketType.name,
        seatInfo: updatedTicket.seatInfo,
      },
      event: buildEventPayload(updatedTicket),
    };

    await logAudit({
      ...auditBase,
      action: "TICKET_SCANNED_VALID",
      outcome: "SUCCESS",
      entityType: "Ticket",
      entityId: updatedTicket.id,
      dataBefore: {
        status: ticket.status,
        scannedAt: ticket.scannedAt,
        scannedBy: ticket.scannedBy,
        scannedGate: ticket.scannedGate,
      },
      dataAfter: {
        status: updatedTicket.status,
        scannedAt: updatedTicket.scannedAt,
        scannedBy: updatedTicket.scannedBy,
        scannedGate: updatedTicket.scannedGate,
      },
      metadata: { qrCode, gate: gate || null },
      duration: Date.now() - startedAt,
    });

    return res.status(200).json(payload);
  } catch (error) {
    if (!(error instanceof AppError)) {
      await logAudit({
        ...auditBase,
        action: "TICKET_SCANNED_INVALID",
        outcome: "FAILURE",
        entityType: "Ticket",
        metadata: { qrCode: qrCode || null, gate: gate || null, reason: "UNEXPECTED_ERROR" },
        errorDetail: error.message,
        duration: Date.now() - startedAt,
      });
    }
    return next(error);
  }
});

router.get("/ticket/:qrCode", requireAuth, requireRole("SUPER_ADMIN", "ADMIN", "VALIDATOR", "CASHIER", "BOX_OFFICE_MGR"), async (req, res, next) => {
  try {
    const ticket = await findTicketByQr(req.params.qrCode);

    if (!ticket) {
      throw new AppError("SCN_001");
    }

    res.status(200).json({
      ticket: {
        id: ticket.id,
        qrCode: ticket.qrCode,
        holderName: ticket.holderName || ticket.order.buyerName,
        seatInfo: ticket.seatInfo,
        status: ticket.status,
        scannedAt: ticket.scannedAt,
        scannedBy: ticket.scannedBy,
        scannedGate: ticket.scannedGate,
      },
      ticketType: {
        id: ticket.ticketType.id,
        name: ticket.ticketType.name,
        description: ticket.ticketType.description,
      },
      event: buildEventPayload(ticket),
      order: {
        orderNumber: ticket.order.orderNumber,
        status: ticket.order.status,
      },
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;

