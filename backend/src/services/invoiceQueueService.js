const cron = require("node-cron");

const prisma = require("../config/prisma");
const { logAudit } = require("../utils/auditLogger");
const { logger } = require("../utils/systemLogger");
const sriService = require("./sriService");

let invoiceQueueTask = null;
let isProcessingBatch = false;

async function processInvoice(orderId) {
  return sriService.processInvoice(orderId);
}

async function processPendingInvoices() {
  if (isProcessingBatch) {
    logger.info("invoiceQueue", "processPendingInvoices", "Se omitió una ejecución porque ya hay otra corrida activa");
    return { skipped: true, reason: "ALREADY_RUNNING" };
  }

  isProcessingBatch = true;

  try {
    const invoices = await prisma.electronicInvoice.findMany({
      where: {
        status: "PENDING",
      },
      orderBy: {
        createdAt: "asc",
      },
      take: 25,
      include: {
        order: true,
      },
    });

    for (const invoice of invoices) {
      try {
        await logAudit({
          action: "INVOICE_RETRY",
          outcome: "SUCCESS",
          entityType: "ElectronicInvoice",
          entityId: invoice.id,
          partyId: invoice.partyId || invoice.order?.partyId || null,
          partyEmail: invoice.order?.buyerEmail || null,
          metadata: {
            orderId: invoice.orderId,
            invoiceStatus: invoice.status,
            queueSource: "invoiceQueueService",
          },
        });

        await processInvoice(invoice.orderId);
      } catch (error) {
        logger.error("invoiceQueue", "processPendingInvoices", "Error procesando factura pendiente", {
          entityType: "ElectronicInvoice",
          entityId: invoice.id,
          context: {
            orderId: invoice.orderId,
            message: error.message,
          },
        });

        await logAudit({
          action: "INVOICE_RETRY",
          outcome: "FAILURE",
          entityType: "ElectronicInvoice",
          entityId: invoice.id,
          partyId: invoice.partyId || invoice.order?.partyId || null,
          partyEmail: invoice.order?.buyerEmail || null,
          metadata: {
            orderId: invoice.orderId,
            invoiceStatus: invoice.status,
            queueSource: "invoiceQueueService",
          },
          errorCode: error.errorCode || null,
          errorDetail: error.message,
        });
      }
    }

    return {
      processed: invoices.length,
    };
  } finally {
    isProcessingBatch = false;
  }
}

function startInvoiceQueue() {
  if (invoiceQueueTask) {
    return invoiceQueueTask;
  }

  invoiceQueueTask = cron.schedule("*/5 * * * *", () => {
    processPendingInvoices().catch((error) => {
      logger.error("invoiceQueue", "cron", "Falló la ejecución programada de facturas", {
        context: { message: error.message },
      });
    });
  });

  logger.info("invoiceQueue", "startInvoiceQueue", "Cola de facturación SRI inicializada", {
    context: { schedule: "*/5 * * * *" },
  });

  return invoiceQueueTask;
}

module.exports = {
  processInvoice,
  processPendingInvoices,
  startInvoiceQueue,
};

