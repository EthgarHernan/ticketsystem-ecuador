const rateLimit = require("express-rate-limit");

function buildLimiter(windowMs, max, message) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: "AUTH_005",
        message,
        action: "Espera unos minutos e intenta nuevamente.",
        retryable: true,
        requestId: null,
      },
    },
  });
}

const authLimiter = buildLimiter(
  15 * 60 * 1000,
  10,
  "Demasiados intentos de autenticación. Espera unos minutos antes de volver a intentar.",
);

const apiLimiter = buildLimiter(
  15 * 60 * 1000,
  100,
  "Demasiadas solicitudes. Intenta nuevamente en unos minutos.",
);

const strictLimiter = buildLimiter(
  60 * 60 * 1000,
  5,
  "Has superado el límite permitido para este endpoint sensible. Intenta más tarde.",
);

module.exports = {
  authLimiter,
  apiLimiter,
  strictLimiter,
};
