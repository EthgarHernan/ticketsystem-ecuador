const { validationResult } = require("express-validator");

function validateRequest(req, _res, next) {
  const errors = validationResult(req);

  if (errors.isEmpty()) {
    return next();
  }

  return next({
    statusCode: 422,
    message: "Errores de validación",
    details: errors.array(),
  });
}

module.exports = { validateRequest };
