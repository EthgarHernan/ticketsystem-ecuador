const { AppError } = require("../utils/errors");

function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError("Autenticación requerida", 401));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError("No tienes permisos para esta acción", 403));
    }

    return next();
  };
}

module.exports = { authorize };
