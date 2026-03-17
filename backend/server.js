require("dotenv").config();

const cors = require("cors");
const express = require("express");
const helmet = require("helmet");

const prisma = require("./src/config/prisma");
const packageJson = require("./package.json");
const authRouter = require("./src/routes/auth");
const eventsRouter = require("./src/routes/events");
const venuesRouter = require("./src/routes/venues");
const taxonomiesRouter = require("./src/routes/taxonomies");
const ordersRouter = require("./src/routes/orders");
const paymentsRouter = require("./src/routes/payments");
const transfersRouter = require("./src/routes/transfers");
const cashierRouter = require("./src/routes/cashier");
const vaultRouter = require("./src/routes/vault");
const scannerRouter = require("./src/routes/scanner");
const accountingRouter = require("./src/routes/accounting");
const adminRouter = require("./src/routes/admin");
const customerRouter = require("./src/routes/customer");
const publicRouter = require("./src/routes/public");
const { requestId } = require("./src/middleware/requestId");
const { authenticate } = require("./src/middleware/auth");
const { apiLimiter } = require("./src/middleware/rateLimiter");
const { loadErrorCatalog, getErrorResponse, AppError } = require("./src/utils/errors");
const { logger } = require("./src/utils/systemLogger");
const { startInvoiceQueue, getQueueStatus } = require("./src/services/invoiceQueueService");

const app = express();
const PORT = Number(process.env.PORT || 3001);

function optionalAuth(req, res, next) {
  if (!req.headers.authorization) {
    return next();
  }

  return authenticate(req, res, (error) => {
    if (error) {
      return next(error);
    }

    return next();
  });
}

function jsonVerify(req, _res, buf) {
  const url = req.originalUrl || req.url || "";
  if (
    url.startsWith("/api/v1/payments/payphone/confirm")
    || url.startsWith("/api/v1/payments/datafast/confirm")
    || url.startsWith("/api/v1/payments/deuna/confirm")
  ) {
    req.rawBody = Buffer.from(buf);
  }
}

app.use(requestId);
app.use(
  cors({
    origin: process.env.FRONTEND_URL || true,
    credentials: true,
  }),
);
app.use(helmet());
app.use(express.json({ limit: "5mb", verify: jsonVerify }));
app.use(express.urlencoded({ extended: true, limit: "5mb" }));
app.use(apiLimiter);

app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: packageJson.version,
  });
});

app.get("/api/v1/health", optionalAuth, async (_req, res, next) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json({
      status: "ok",
      db: "connected",
      queue: getQueueStatus(),
    });
  } catch (error) {
    next(error);
  }
});

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/events", eventsRouter);
app.use("/api/v1/venues", venuesRouter);
app.use("/api/v1/taxonomies", taxonomiesRouter);
app.use("/api/v1/orders", ordersRouter);
app.use("/api/v1/payments", paymentsRouter);
app.use("/api/v1/transfers", transfersRouter);
app.use("/api/v1/cashier", cashierRouter);
app.use("/api/v1/vault", vaultRouter);
app.use("/api/v1/scanner", scannerRouter);
app.use("/api/v1/accounting", accountingRouter);
app.use("/api/v1/admin", adminRouter);
app.use("/api/v1/customer", customerRouter);
app.use("/api/v1/settings", publicRouter);

app.use((req, _res, next) => {
  next(new AppError("AUTH_005", { reason: "ROUTE_NOT_FOUND", path: req.originalUrl || req.url }));
});

app.use((error, req, res, _next) => {
  if (error instanceof AppError && !error.isLegacyError) {
    const response = getErrorResponse(error.errorCode, req.requestId || null);
    return res.status(response.status).json(response.body);
  }

  if (error instanceof AppError && error.isLegacyError) {
    return res.status(error.statusCode || 500).json({
      error: {
        code: error.errorCode || "ERROR",
        message: error.message || "Ocurrió un error inesperado.",
        action: null,
        retryable: false,
        requestId: req.requestId || null,
      },
    });
  }

  logger.error("server", "errorHandler", error.message || "Unhandled server error", {
    requestId: req.requestId || null,
    partyId: req.party?.id || null,
    entityType: "HTTP",
    entityId: req.originalUrl || req.url || null,
    stackTrace: error.stack || null,
    context: {
      method: req.method,
      path: req.originalUrl || req.url,
      message: error.message,
    },
  });

  const response = getErrorResponse("SYSTEM_001", req.requestId || null);
  return res.status(response.status || 500).json(
    response.body || {
      error: {
        code: "SYSTEM_001",
        message: "Ocurrió un error inesperado.",
        action: "Contacta a soporte con el código SYSTEM_001.",
        retryable: false,
        requestId: req.requestId || null,
      },
    },
  );
});

async function startServer() {
  try {
    await prisma.$connect();
    const loadedErrors = await loadErrorCatalog(prisma);
    console.log(`ErrorCatalog cargado: ${loadedErrors} registros activos`);
  } catch (error) {
    console.error("No se pudo iniciar el servidor: fallo al cargar ErrorCatalog o conectar Prisma", error);
    process.exit(1);
  }

  const server = app.listen(PORT, () => {
    console.log(`Backend escuchando en http://localhost:${PORT}`);
    startInvoiceQueue();
  });

  return server;
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error("No se pudo iniciar el servidor", error);
    process.exit(1);
  });
}

module.exports = { app, startServer };
