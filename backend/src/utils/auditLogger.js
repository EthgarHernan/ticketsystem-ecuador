const prisma = require("../config/prisma");

async function logAudit({
  action,
  outcome,
  entityType,
  entityId,
  partyId,
  partyEmail,
  ipAddress,
  userAgent,
  sessionId,
  requestId,
  dataBefore,
  dataAfter,
  metadata,
  errorCode,
  errorDetail,
  duration,
}) {
  try {
    await prisma.auditLog.create({
      data: {
        action,
        outcome,
        entityType,
        entityId: entityId || null,
        partyId: partyId || null,
        partyEmail: partyEmail || null,
        ipAddress: ipAddress || null,
        userAgent: userAgent || null,
        sessionId: sessionId || null,
        requestId: requestId || null,
        dataBefore: dataBefore ?? null,
        dataAfter: dataAfter ?? null,
        metadata: metadata ?? null,
        errorCode: errorCode || null,
        errorDetail: errorDetail || null,
        duration: typeof duration === "number" ? duration : null,
      },
    });
  } catch (error) {
    console.error("AuditLog write failed:", error.message);
  }
}

module.exports = { logAudit };

