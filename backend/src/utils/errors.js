const prisma = require("../config/prisma");

class AppError extends Error {
  constructor(errorCode, details = null, legacyDetails = null) {
    if (typeof details === "number") {
      super(errorCode);
      this.name = "AppError";
      this.errorCode = errorCode;
      this.statusCode = details;
      this.details = legacyDetails;
      this.isLegacyError = true;
      return;
    }

    super(errorCode);
    this.errorCode = errorCode;
    this.details = details;
    this.name = "AppError";
    this.isLegacyError = false;
  }
}

let errorCatalogCache = {};

async function loadErrorCatalog(prismaClient = prisma) {
  const errors = await prismaClient.errorCatalog.findMany({
    where: { isActive: true },
  });

  errorCatalogCache = Object.fromEntries(errors.map((entry) => [entry.code, entry]));
  return Object.keys(errorCatalogCache).length;
}

function getErrorResponse(errorCode, requestId = null) {
  const catalog = errorCatalogCache[errorCode] || {
    httpStatus: 500,
    userMessage: "Ocurrió un error inesperado.",
    userAction: `Contacta a soporte con el código: ${errorCode}`,
    showCodeToUser: true,
    isRetryable: false,
  };

  return {
    status: catalog.httpStatus,
    body: {
      error: {
        code: catalog.showCodeToUser ? errorCode : "ERROR",
        message: catalog.userMessage,
        action: catalog.userAction || null,
        retryable: catalog.isRetryable,
        requestId,
      },
    },
  };
}

function errorHandler(error, req, res, _next) {
  if (error instanceof AppError && !error.isLegacyError) {
    const response = getErrorResponse(error.errorCode, req?.requestId || null);
    return res.status(response.status).json(response.body);
  }

  if (error instanceof AppError && error.isLegacyError) {
    return res.status(error.statusCode || 500).json({
      error: {
        code: error.errorCode || "ERROR",
        message: error.message,
        action: null,
        retryable: false,
        requestId: req?.requestId || null,
        details: error.details || null,
      },
    });
  }

  if (error?.statusCode) {
    return res.status(error.statusCode).json({
      error: {
        code: error.errorCode || "ERROR",
        message: error.message || "Solicitud inválida",
        action: null,
        retryable: false,
        requestId: req?.requestId || null,
        details: error.details || null,
      },
    });
  }

  const fallback = getErrorResponse("SYSTEM_500", req?.requestId || null);
  return res.status(fallback.status).json(fallback.body);
}

module.exports = { AppError, loadErrorCatalog, getErrorResponse, errorHandler };
