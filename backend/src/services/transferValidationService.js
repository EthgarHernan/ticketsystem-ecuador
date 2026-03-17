const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

const prisma = require("../config/prisma");
const { AppError } = require("../utils/errors");
const { logAudit } = require("../utils/auditLogger");
const { logger } = require("../utils/systemLogger");
const { generateQR } = require("./qrService");
const sriService = require("./sriService");
const notificationService = require("./notificationService");
const emailService = require("./emailService");

const VOUCHERS_DIR = path.resolve(process.cwd(), "uploads", "vouchers");
const AI_TIMEOUT_MS = 30_000;
const AUTO_APPROVAL_CONFIDENCE = 0.85;
const MANUAL_REVIEW_CONFIDENCE = 0.7;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

fs.mkdirSync(VOUCHERS_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, VOUCHERS_DIR);
  },
  filename: (req, file, cb) => {
    const originalExt = path.extname(file.originalname || "").toLowerCase();
    const ext = originalExt || mimeToExtension(file.mimetype);
    const orderToken = req.body?.orderId || req.params?.orderId || req.params?.orderNumber || "voucher";
    cb(null, `${orderToken}-${Date.now()}${ext}`);
  },
});

const voucherUpload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(null, true);
    }
    return cb(new Error("Formato de archivo no permitido"));
  },
});

function mimeToExtension(mimeType) {
  if (mimeType === "image/jpeg") return ".jpg";
  if (mimeType === "image/png") return ".png";
  if (mimeType === "image/webp") return ".webp";
  if (mimeType === "application/pdf") return ".pdf";
  return "";
}

function resolveMediaType(filePath) {
  const ext = path.extname(filePath || "").toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".png") return "image/png";
  if (ext === ".pdf") return "application/pdf";
  if (ext === ".webp") return "image/webp";
  return "application/octet-stream";
}

function roundMoney(value) {
  return Number((Math.round((Number(value) + Number.EPSILON) * 100) / 100).toFixed(2));
}

function toleranceEquals(a, b, tolerance = 0.01) {
  return Math.abs(Number(a) - Number(b)) <= tolerance;
}

function normalizeDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date;
}

async function hashFile(filePath) {
  const buffer = await fs.promises.readFile(filePath);
  return crypto.createHash("md5").update(buffer).digest("hex");
}

async function createFraudFlagIfMissing({ partyId, orderId, type, description, evidence = {} }) {
  const existing = await prisma.fraudFlag.findFirst({
    where: {
      partyId,
      orderId: orderId || null,
      type,
      resolvedAt: null,
    },
  });

  if (existing) {
    return existing;
  }

  const fraudFlag = await prisma.fraudFlag.create({
    data: {
      partyId,
      orderId: orderId || null,
      type,
      description,
      evidence,
    },
  });

  await logAudit({
    action: "FRAUD_FLAG_CREATED",
    outcome: "SUCCESS",
    entityType: "FraudFlag",
    entityId: fraudFlag.id,
    partyId,
    metadata: { type, orderId, evidence },
  });

  return fraudFlag;
}

function buildTransferValidationData(order, voucherData, imageFile, voucherImageHash, flags = {}) {
  return {
    referenceNumber: String(voucherData.referenceNumber || "").trim(),
    bankName: String(voucherData.bankName || "").trim(),
    amount: roundMoney(voucherData.amount),
    transferDate: normalizeDate(voucherData.transferDate),
    voucherImageUrl: imageFile.path.replace(process.cwd(), "").replace(/\\/g, "/").replace(/^\//, "uploads/"),
    voucherImageHash,
    isDuplicateRef: Boolean(flags.isDuplicateRef),
    isPreviousDate: Boolean(flags.isPreviousDate),
    amountMatches: typeof flags.amountMatches === "boolean" ? flags.amountMatches : null,
    aiAnalysisStatus: "PENDING",
    aiExtractedData: null,
    aiVerdict: null,
    aiConfidence: null,
    aiNotes: null,
    reviewedBy: null,
    reviewedAt: null,
    reviewDecision: null,
    reviewNote: null,
    markedAsFraud: Boolean(flags.markedAsFraud),
    fraudNote: flags.fraudNote || null,
  };
}

async function loadOrderForTransfer(orderId) {
  return prisma.order.findUnique({
    where: { id: orderId },
    include: {
      transferValidation: true,
      party: {
        include: {
          roles: {
            include: {
              customerProfile: true,
            },
          },
          fraudFlags: {
            where: {
              resolvedAt: null,
            },
          },
        },
      },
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
  });
}

async function persistTransferValidation(order, voucherData, imageFile, validationFlags) {
  const voucherImageHash = await hashFile(imageFile.path);
  const duplicateHash = await prisma.transferValidation.findFirst({
    where: {
      voucherImageHash,
      orderId: { not: order.id },
    },
  });

  const data = buildTransferValidationData(order, voucherData, imageFile, voucherImageHash, {
    ...validationFlags,
    markedAsFraud: validationFlags.markedAsFraud || Boolean(duplicateHash),
    fraudNote: validationFlags.fraudNote || (duplicateHash ? "Voucher image hash already used in another order" : null),
  });

  const transferValidation = order.transferValidation
    ? await prisma.transferValidation.update({
        where: { orderId: order.id },
        data,
      })
    : await prisma.transferValidation.create({
        data: {
          orderId: order.id,
          ...data,
        },
      });

  return { transferValidation, duplicateHash };
}

async function submitVoucher(orderId, voucherData, imageFile) {
  const startedAt = Date.now();
  let order = null;
  let transferValidation = null;

  try {
    if (!imageFile?.path || !ALLOWED_MIME_TYPES.has(imageFile.mimetype)) {
      throw new AppError("TRF_004", { reason: "INVALID_FILE" });
    }

    order = await loadOrderForTransfer(orderId);
    if (!order) {
      throw new AppError("ORD_002", { orderId });
    }

    if (order.status !== "AWAITING_TRANSFER") {
      throw new AppError("TRF_005", {
        reason: "ORDER_NOT_AWAITING_TRANSFER",
        orderStatus: order.status,
      });
    }

    if (order.channel !== "WEB") {
      throw new AppError("PAY_006", {
        paymentMethod: order.paymentMethod,
        channel: order.channel,
      });
    }

    const unresolvedFraud = (order.party?.fraudFlags || []).find((flag) =>
      ["DUPLICATE_TRANSFER_REF", "FAKE_VOUCHER"].includes(flag.type),
    );
    if (unresolvedFraud) {
      throw new AppError("FRD_001", {
        fraudFlagId: unresolvedFraud.id,
        fraudType: unresolvedFraud.type,
      });
    }

    const normalizedTransferDate = normalizeDate(voucherData.transferDate);
    if (!voucherData.referenceNumber || !voucherData.bankName || !normalizedTransferDate || voucherData.amount == null) {
      throw new AppError("TRF_004", { reason: "MISSING_VOUCHER_DATA" });
    }

    const duplicateReference = await prisma.transferValidation.findFirst({
      where: {
        referenceNumber: String(voucherData.referenceNumber).trim(),
        orderId: { not: order.id },
      },
    });

    const isPreviousDate = normalizedTransferDate < new Date(order.createdAt);
    const amountMatches = toleranceEquals(voucherData.amount, order.total, 0.01);

    const { transferValidation: savedValidation, duplicateHash } = await persistTransferValidation(
      order,
      { ...voucherData, transferDate: normalizedTransferDate },
      imageFile,
      {
        isDuplicateRef: Boolean(duplicateReference),
        isPreviousDate,
        amountMatches,
      },
    );

    transferValidation = savedValidation;

    await logAudit({
      action: "TRANSFER_VOUCHER_UPLOADED",
      outcome: "SUCCESS",
      entityType: "TransferValidation",
      entityId: transferValidation.id,
      partyId: order.partyId || null,
      partyEmail: order.buyerEmail || order.party?.email || null,
      metadata: {
        referenceNumber: transferValidation.referenceNumber,
        bankName: transferValidation.bankName,
        amount: transferValidation.amount,
        transferDate: transferValidation.transferDate,
        duplicateHash: Boolean(duplicateHash),
      },
      duration: Date.now() - startedAt,
    });

    if (duplicateReference) {
      await createFraudFlagIfMissing({
        partyId: order.partyId,
        orderId: order.id,
        type: "DUPLICATE_TRANSFER_REF",
        description: "El número de comprobante ya fue usado en otra orden.",
        evidence: {
          referenceNumber: transferValidation.referenceNumber,
          previousOrderIds: [duplicateReference.orderId],
        },
      });

      throw new AppError("TRF_001", {
        validationId: transferValidation.id,
        referenceNumber: transferValidation.referenceNumber,
      });
    }

    if (isPreviousDate) {
      throw new AppError("TRF_003", {
        validationId: transferValidation.id,
        transferDate: transferValidation.transferDate,
        orderCreatedAt: order.createdAt,
      });
    }

    if (!amountMatches) {
      throw new AppError("TRF_002", {
        validationId: transferValidation.id,
        declaredAmount: roundMoney(voucherData.amount),
        orderTotal: roundMoney(order.total),
      });
    }

    if (duplicateHash) {
      await createFraudFlagIfMissing({
        partyId: order.partyId,
        orderId: order.id,
        type: "FAKE_VOUCHER",
        description: "La imagen del comprobante coincide con otra orden existente.",
        evidence: {
          imageUrl: transferValidation.voucherImageUrl,
          previousOrderIds: [duplicateHash.orderId],
          referenceNumber: transferValidation.referenceNumber,
        },
      });
    }

    analyzeVoucherWithAI(transferValidation.id).catch((error) => {
      logger.error("transferValidation", "analyzeVoucherWithAI", "La tarea de análisis IA terminó con error no controlado", {
        entityType: "TransferValidation",
        entityId: transferValidation.id,
        context: { message: error.message },
      });
    });

    return {
      validationId: transferValidation.id,
      status: "UNDER_REVIEW",
      message: "Comprobante recibido. Te notificaremos en máx 2 horas.",
      estimatedReviewTime: "2 horas hábiles",
    };
  } catch (error) {
    await logAudit({
      action: "TRANSFER_VOUCHER_UPLOADED",
      outcome: "FAILURE",
      entityType: "TransferValidation",
      entityId: transferValidation?.id || null,
      partyId: order?.partyId || null,
      partyEmail: order?.buyerEmail || order?.party?.email || null,
      metadata: {
        orderId,
        referenceNumber: voucherData?.referenceNumber || null,
      },
      errorCode: error.errorCode || null,
      errorDetail: error.message,
      duration: Date.now() - startedAt,
    });

    throw error;
  }
}

function buildAnthropicPrompt(validation) {
  return `Eres un sistema de validación de comprobantes bancarios de Ecuador. Analiza esta imagen y extrae los datos. Luego compara con los valores esperados.

VALORES ESPERADOS:
- Número de referencia: ${validation.referenceNumber}
- Monto: $${Number(validation.amount).toFixed(2)}
- Fecha: ${new Date(validation.transferDate).toISOString()}
- Banco: ${validation.bankName}

INSTRUCCIONES:
1. Extrae el número de referencia/comprobante visible
2. Extrae el monto de la transferencia
3. Extrae la fecha
4. Identifica el banco emisor
5. Detecta señales de manipulación:
   - Números o texto pixelados o borrosos
   - Fuentes inconsistentes
   - Fondos editados o inconsistentes
   - Marcas de agua faltantes o alteradas
   - Recortes sospechosos

Responde ÚNICAMENTE con JSON válido, sin texto adicional:
{
  "referenceFound": "string o null",
  "amountFound": "número o null",
  "dateFound": "string o null",
  "bankFound": "string o null",
  "referenceMatches": boolean,
  "amountMatches": boolean,
  "dateMatches": boolean,
  "suspiciousFlags": ["lista de señales"],
  "verdict": "MATCH|MISMATCH|SUSPICIOUS|UNREADABLE",
  "confidence": 0.0,
  "notes": "observación para el revisor"
}`;
}

async function callAnthropicVision(filePath, validation) {
  const mediaType = resolveMediaType(filePath);
  const fileBuffer = await fs.promises.readFile(filePath);
  const fileBase64 = fileBuffer.toString("base64");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-opus-4-5",
        max_tokens: 1024,
        messages: [
          {
            role: "user",
            content: [
              {
                type: mediaType === "application/pdf" ? "document" : "image",
                source: {
                  type: "base64",
                  media_type: mediaType,
                  data: fileBase64,
                },
              },
              {
                type: "text",
                text: buildAnthropicPrompt(validation),
              },
            ],
          },
        ],
      }),
      signal: controller.signal,
    });

    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload?.error?.message || `Anthropic HTTP ${response.status}`);
    }

    const text = payload.content?.[0]?.text || "";
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error("Anthropic response did not contain parseable JSON");
    }

    return JSON.parse(jsonMatch[0]);
  } finally {
    clearTimeout(timeout);
  }
}

async function markManualReview(validationId, metadata = {}, options = {}) {
  const updated = await prisma.transferValidation.update({
    where: { id: validationId },
    data: {
      aiAnalysisStatus: options.aiAnalysisStatus || "DONE",
      aiVerdict: options.aiVerdict || null,
      aiConfidence: options.aiConfidence ?? null,
      aiNotes: options.aiNotes || null,
      aiExtractedData: options.aiExtractedData ?? null,
    },
  });

  await logAudit({
    action: "TRANSFER_MANUAL_REVIEW",
    outcome: "SUCCESS",
    entityType: "TransferValidation",
    entityId: validationId,
    partyId: null,
    metadata,
  });

  return updated;
}

async function analyzeVoucherWithAI(validationId) {
  const validation = await prisma.transferValidation.findUnique({
    where: { id: validationId },
    include: {
      order: {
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
              ticketType: {
                include: {
                  event: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!validation) {
    return null;
  }

  await prisma.transferValidation.update({
    where: { id: validationId },
    data: { aiAnalysisStatus: "PROCESSING" },
  });

  if (!process.env.ANTHROPIC_API_KEY) {
    await prisma.transferValidation.update({
      where: { id: validationId },
      data: { aiAnalysisStatus: "FAILED" },
    });

    logger.error("transferValidation", "analyzeVoucherWithAI", "ANTHROPIC_API_KEY no configurado; revisión manual automática", {
      entityType: "TransferValidation",
      entityId: validationId,
      context: { orderId: validation.orderId },
    });

    await logAudit({
      action: "TRANSFER_MANUAL_REVIEW",
      outcome: "SUCCESS",
      entityType: "TransferValidation",
      entityId: validationId,
      partyId: validation.order.partyId || null,
      partyEmail: validation.order.buyerEmail || validation.order.party?.email || null,
      metadata: { reason: "AI_NOT_CONFIGURED" },
    });

    return { status: "MANUAL_REVIEW" };
  }

  try {
    const aiResult = await callAnthropicVision(path.resolve(process.cwd(), validation.voucherImageUrl), validation);
    const verdict = aiResult.verdict || "UNREADABLE";
    const confidence = Number(aiResult.confidence || 0);

    await prisma.transferValidation.update({
      where: { id: validationId },
      data: {
        aiExtractedData: aiResult,
        aiVerdict: verdict,
        aiConfidence: confidence,
        aiNotes: aiResult.notes || null,
        aiAnalysisStatus: "DONE",
      },
    });

    await logAudit({
      action: "TRANSFER_AI_ANALYSIS_DONE",
      outcome: "SUCCESS",
      entityType: "TransferValidation",
      entityId: validationId,
      partyId: validation.order.partyId || null,
      partyEmail: validation.order.buyerEmail || validation.order.party?.email || null,
      metadata: {
        verdict,
        confidence,
        suspiciousFlags: aiResult.suspiciousFlags || [],
      },
    });

    if (verdict === "MATCH" && confidence >= AUTO_APPROVAL_CONFIDENCE) {
      await logAudit({
        action: "TRANSFER_AUTO_APPROVED",
        outcome: "SUCCESS",
        entityType: "TransferValidation",
        entityId: validationId,
        partyId: validation.order.partyId || null,
        partyEmail: validation.order.buyerEmail || validation.order.party?.email || null,
        metadata: { confidence, verdict },
      });

      await approveTransfer(validationId, "AUTO_AI");
      return { status: "AUTO_APPROVED" };
    }

    if (verdict === "SUSPICIOUS") {
      await createFraudFlagIfMissing({
        partyId: validation.order.partyId,
        orderId: validation.orderId,
        type: "FAKE_VOUCHER",
        description: "La IA detectó posible manipulación en el comprobante.",
        evidence: {
          imageUrl: validation.voucherImageUrl,
          referenceNumber: validation.referenceNumber,
          suspiciousFlags: aiResult.suspiciousFlags || [],
        },
      });

      await prisma.transferValidation.update({
        where: { id: validationId },
        data: {
          markedAsFraud: true,
          fraudNote: aiResult.notes || "AI_SUSPICIOUS",
        },
      });

      await emailService.sendCriticalAlert("TRF_006", {
        validationId,
        orderId: validation.orderId,
        suspiciousFlags: aiResult.suspiciousFlags || [],
      });

      await markManualReview(validationId, {
        reason: "AI_SUSPICIOUS",
        flags: aiResult.suspiciousFlags || [],
      }, {
        aiAnalysisStatus: "DONE",
        aiVerdict: verdict,
        aiConfidence: confidence,
        aiNotes: aiResult.notes || null,
        aiExtractedData: aiResult,
      });

      return { status: "MANUAL_REVIEW" };
    }

    if (verdict === "MISMATCH") {
      await createFraudFlagIfMissing({
        partyId: validation.order.partyId,
        orderId: validation.orderId,
        type: "AMOUNT_MISMATCH",
        description: "La IA detectó inconsistencias entre los datos declarados y el comprobante.",
        evidence: {
          imageUrl: validation.voucherImageUrl,
          referenceNumber: validation.referenceNumber,
          declaredAmount: Number(validation.amount),
          aiExtractedData: aiResult,
        },
      });

      await notificationService.notify(validation.order.party, "transferRejected", {
        order: validation.order,
        event: validation.order.tickets?.[0]?.ticketType?.event,
        reason: "Los datos del comprobante no coinciden con la imagen subida.",
      }).catch((error) => {
        logger.error("transferValidation", "notifyMismatch", "No se pudo notificar al cliente por mismatch", {
          entityType: "TransferValidation",
          entityId: validationId,
          context: { message: error.message },
        });
      });

      await markManualReview(validationId, {
        reason: "AI_MISMATCH",
      }, {
        aiAnalysisStatus: "DONE",
        aiVerdict: verdict,
        aiConfidence: confidence,
        aiNotes: aiResult.notes || null,
        aiExtractedData: aiResult,
      });

      return { status: "MANUAL_REVIEW" };
    }

    if (verdict === "UNREADABLE") {
      await notificationService.notify(validation.order.party, "transferRejected", {
        order: validation.order,
        event: validation.order.tickets?.[0]?.ticketType?.event,
        reason: "No pudimos leer tu comprobante correctamente. Sube una imagen más clara.",
      }).catch((error) => {
        logger.error("transferValidation", "notifyUnreadable", "No se pudo notificar al cliente por voucher ilegible", {
          entityType: "TransferValidation",
          entityId: validationId,
          context: { message: error.message },
        });
      });

      await markManualReview(validationId, {
        reason: "AI_UNREADABLE",
      }, {
        aiAnalysisStatus: "DONE",
        aiVerdict: verdict,
        aiConfidence: confidence,
        aiNotes: aiResult.notes || null,
        aiExtractedData: aiResult,
      });

      return { status: "MANUAL_REVIEW" };
    }

    if (confidence >= MANUAL_REVIEW_CONFIDENCE && confidence < AUTO_APPROVAL_CONFIDENCE) {
      await markManualReview(validationId, {
        reason: "LOW_CONFIDENCE",
        confidence,
      }, {
        aiAnalysisStatus: "DONE",
        aiVerdict: verdict,
        aiConfidence: confidence,
        aiNotes: aiResult.notes || null,
        aiExtractedData: aiResult,
      });

      return { status: "MANUAL_REVIEW" };
    }

    await markManualReview(validationId, {
      reason: "DEFAULT_MANUAL_REVIEW",
      verdict,
      confidence,
    }, {
      aiAnalysisStatus: "DONE",
      aiVerdict: verdict,
      aiConfidence: confidence,
      aiNotes: aiResult.notes || null,
      aiExtractedData: aiResult,
    });

    return { status: "MANUAL_REVIEW" };
  } catch (error) {
    await prisma.transferValidation.update({
      where: { id: validationId },
      data: { aiAnalysisStatus: "FAILED" },
    });

    logger.error("transferValidation", "analyzeVoucherWithAI", "Fallo la llamada a Anthropic o el parseo de la respuesta", {
      entityType: "TransferValidation",
      entityId: validationId,
      context: { message: error.message },
    });

    await logAudit({
      action: "TRANSFER_MANUAL_REVIEW",
      outcome: "SUCCESS",
      entityType: "TransferValidation",
      entityId: validationId,
      partyId: validation.order.partyId || null,
      partyEmail: validation.order.buyerEmail || validation.order.party?.email || null,
      metadata: { reason: "AI_FAILED" },
      errorDetail: error.message,
    });

    return { status: "MANUAL_REVIEW" };
  }
}

async function approveTransfer(validationId, reviewerId, options = {}) {
  const validation = await prisma.transferValidation.findUnique({
    where: { id: validationId },
    include: {
      order: {
        include: {
          party: {
            include: {
              person: true,
              organization: true,
              roles: {
                include: {
                  customerProfile: true,
                },
              },
            },
          },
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
    },
  });

  if (!validation) {
    throw new AppError("ORD_002", { validationId });
  }

  const updatedOrder = await prisma.order.update({
    where: { id: validation.orderId },
    data: { status: "PAID" },
    include: {
      party: {
        include: {
          person: true,
          organization: true,
          roles: {
            include: {
              customerProfile: true,
            },
          },
        },
      },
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
  });

  const tickets = [];
  for (const ticket of updatedOrder.tickets) {
    const qr = await generateQR(ticket.qrCode);
    const updatedTicket = await prisma.ticket.update({
      where: { id: ticket.id },
      data: { qrImageBase64: qr.imageBase64 },
      include: {
        ticketType: {
          include: {
            event: true,
          },
        },
      },
    });
    tickets.push(updatedTicket);
  }

  const event = tickets[0]?.ticketType?.event || null;

  const invoice = updatedOrder.invoice
    ? updatedOrder.invoice
    : await prisma.electronicInvoice.create({
        data: {
          orderId: updatedOrder.id,
          partyId: updatedOrder.partyId || null,
          buyerName: updatedOrder.party?.displayName || updatedOrder.buyerName,
          buyerIdType: updatedOrder.party?.organization?.ruc
            ? "04"
            : updatedOrder.party?.person?.idType === "CEDULA"
              ? "05"
              : updatedOrder.party?.person?.idType === "PASSPORT"
                ? "06"
                : updatedOrder.party?.person?.idType === "RUC_NATURAL"
                  ? "04"
                  : "07",
          buyerId: updatedOrder.party?.organization?.ruc || updatedOrder.party?.person?.idNumber || updatedOrder.buyerIdNumber || "9999999999999",
          status: "PENDING",
        },
      });

  if (reviewerId !== "AUTO_AI") {
    await prisma.transferValidation.update({
      where: { id: validationId },
      data: {
        reviewedBy: reviewerId,
        reviewedAt: new Date(),
        reviewDecision: "APPROVED",
      },
    });
  }

  sriService.processInvoice(updatedOrder.id).catch((error) => {
    logger.error("transferValidation", "approveTransfer", "Error procesando factura tras aprobación de transferencia", {
      entityType: "Order",
      entityId: updatedOrder.id,
      context: { message: error.message, invoiceId: invoice.id },
    });
  });

  await notificationService.notify(updatedOrder.party, "transferApproved", {
    order: updatedOrder,
    tickets,
    event,
  }).catch((error) => {
    logger.error("transferValidation", "approveTransferNotify", "No se pudo notificar la aprobación de transferencia", {
      entityType: "Order",
      entityId: updatedOrder.id,
      context: { message: error.message },
    });
  });

  await logAudit({
    action: "TRANSFER_APPROVED",
    outcome: "SUCCESS",
    entityType: "TransferValidation",
    entityId: validationId,
    partyId: updatedOrder.partyId || null,
    partyEmail: updatedOrder.buyerEmail || updatedOrder.party?.email || null,
    metadata: {
      approvedBy: reviewerId,
      wasAutomatic: reviewerId === "AUTO_AI",
      orderId: updatedOrder.id,
    },
  });

  return {
    order: updatedOrder,
    tickets,
    event,
  };
}

async function rejectTransfer(validationId, reviewerId, reason, options = {}) {
  const validation = await prisma.transferValidation.findUnique({
    where: { id: validationId },
    include: {
      order: {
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
              ticketType: {
                include: {
                  event: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!validation) {
    throw new AppError("ORD_002", { validationId });
  }

  const ticketCounts = validation.order.tickets.reduce((accumulator, ticket) => {
    accumulator[ticket.ticketTypeId] = (accumulator[ticket.ticketTypeId] || 0) + 1;
    return accumulator;
  }, {});

  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: validation.orderId },
      data: { status: "CANCELLED" },
    });

    for (const [ticketTypeId, quantity] of Object.entries(ticketCounts)) {
      await tx.ticketType.update({
        where: { id: ticketTypeId },
        data: {
          sold: {
            decrement: quantity,
          },
        },
      });
    }

    await tx.ticket.updateMany({
      where: { orderId: validation.orderId },
      data: { status: "CANCELLED" },
    });

    await tx.transferValidation.update({
      where: { id: validationId },
      data: {
        reviewedBy: reviewerId === "AUTO_AI" ? null : reviewerId,
        reviewedAt: new Date(),
        reviewDecision: "REJECTED",
        reviewNote: reason,
        markedAsFraud: options.markAsFraud ?? validation.markedAsFraud,
      },
    });
  });

  if (options.markAsFraud || validation.markedAsFraud) {
    await createFraudFlagIfMissing({
      partyId: validation.order.partyId,
      orderId: validation.orderId,
      type: "MANUAL_FLAG",
      description: "La transferencia fue marcada manualmente como fraudulenta.",
      evidence: {
        validationId,
        reason,
      },
    });
  }

  await notificationService.notify(validation.order.party, "transferRejected", {
    order: validation.order,
    event: validation.order.tickets?.[0]?.ticketType?.event,
    reason,
  }).catch((error) => {
    logger.error("transferValidation", "rejectTransferNotify", "No se pudo notificar el rechazo de transferencia", {
      entityType: "Order",
      entityId: validation.orderId,
      context: { message: error.message },
    });
  });

  await logAudit({
    action: "TRANSFER_REJECTED",
    outcome: "SUCCESS",
    entityType: "TransferValidation",
    entityId: validationId,
    partyId: validation.order.partyId || null,
    partyEmail: validation.order.buyerEmail || validation.order.party?.email || null,
    metadata: {
      rejectedBy: reviewerId,
      reason,
      markAsFraud: Boolean(options.markAsFraud || validation.markedAsFraud),
      orderId: validation.orderId,
    },
  });

  return { success: true };
}

async function getPendingReviews(page = 1, limit = 20) {
  const safePage = Math.max(Number(page || 1), 1);
  const safeLimit = Math.min(Math.max(Number(limit || 20), 1), 100);
  const skip = (safePage - 1) * safeLimit;

  const where = {
    reviewDecision: null,
    aiAnalysisStatus: "DONE",
    OR: [
      { aiVerdict: { not: "MATCH" } },
      { aiConfidence: { lt: AUTO_APPROVAL_CONFIDENCE } },
    ],
  };

  const [total, data] = await Promise.all([
    prisma.transferValidation.count({ where }),
    prisma.transferValidation.findMany({
      where,
      skip,
      take: safeLimit,
      orderBy: { createdAt: "asc" },
      include: {
        order: {
          include: {
            party: true,
          },
        },
        reviewer: true,
      },
    }),
  ]);

  return {
    data,
    total,
    page: safePage,
    totalPages: Math.max(Math.ceil(total / safeLimit), 1),
  };
}

module.exports = {
  voucherUpload,
  submitVoucher,
  analyzeVoucherWithAI,
  approveTransfer,
  rejectTransfer,
  getPendingReviews,
};

