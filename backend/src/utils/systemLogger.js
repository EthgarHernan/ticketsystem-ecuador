const prisma = require("../config/prisma");

async function log(level, service, action, message, context = {}) {
  try {
    await prisma.systemLog.create({
      data: {
        level,
        service,
        action,
        message,
        stackTrace: context.stackTrace || null,
        requestId: context.requestId || null,
        partyId: context.partyId || null,
        entityType: context.entityType || null,
        entityId: context.entityId || null,
        context: context.context ?? null,
        duration: typeof context.duration === "number" ? context.duration : null,
      },
    });
  } catch (error) {
    console.error("SystemLog write failed:", error.message, message);
  }
}

const logger = {
  error: (service, action, message, ctx = {}) => log("ERROR", service, action, message, ctx),
  warn: (service, action, message, ctx = {}) => log("WARN", service, action, message, ctx),
  info: (service, action, message, ctx = {}) => log("INFO", service, action, message, ctx),
  debug: (service, action, message, ctx = {}) => log("DEBUG", service, action, message, ctx),
};

module.exports = { log, logger };

