const express = require("express");
const { body } = require("express-validator");

const authController = require("../controllers/authController");
const { requireAuth } = require("../middleware/permissions");
const { authLimiter, strictLimiter } = require("../middleware/rateLimiter");
const { validateRequest } = require("../middleware/validator");

const router = express.Router();

router.post(
  "/register",
  authLimiter,
  [
    body("email").trim().isEmail().withMessage("Debes ingresar un correo valido").normalizeEmail(),
    body("password")
      .isLength({ min: 8 })
      .withMessage("La contrasena debe tener al menos 8 caracteres")
      .matches(/[A-Z]/)
      .withMessage("La contrasena debe incluir al menos una mayuscula")
      .matches(/\d/)
      .withMessage("La contrasena debe incluir al menos un numero"),
    body("firstName").trim().notEmpty().withMessage("El primer nombre es obligatorio"),
    body("lastName").trim().notEmpty().withMessage("El apellido es obligatorio"),
    body("middleName").optional({ values: "falsy" }).trim(),
    body("secondLastName").optional({ values: "falsy" }).trim(),
    body("idType").isIn(["CEDULA", "PASSPORT", "RUC_NATURAL"]).withMessage("Tipo de identificacion invalido"),
    body("idNumber").trim().notEmpty().withMessage("La identificacion es obligatoria"),
    body("phone").trim().notEmpty().withMessage("El telefono es obligatorio"),
    body("phoneIsWhatsapp").optional().isBoolean().withMessage("phoneIsWhatsapp debe ser booleano"),
    body("birthDate").optional({ values: "falsy" }).isISO8601().withMessage("birthDate invalida"),
    body("gender").optional({ values: "falsy" }).isIn(["MALE", "FEMALE", "OTHER", "PREFER_NOT_TO_SAY"]),
  ],
  validateRequest,
  authController.register,
);

router.post(
  "/login",
  authLimiter,
  [
    body("email").trim().isEmail().withMessage("Debes ingresar un correo valido").normalizeEmail(),
    body("password").notEmpty().withMessage("La contrasena es obligatoria"),
  ],
  validateRequest,
  authController.login,
);

router.post(
  "/refresh",
  [body("refreshToken").notEmpty().withMessage("refreshToken es obligatorio")],
  validateRequest,
  authController.refresh,
);

router.post(
  "/logout",
  requireAuth,
  [body("refreshToken").notEmpty().withMessage("refreshToken es obligatorio")],
  validateRequest,
  authController.logout,
);

router.post("/logout-all", requireAuth, authController.logoutAll);
router.get("/me", requireAuth, authController.me);

router.post(
  "/change-password",
  requireAuth,
  [
    body("currentPassword").notEmpty().withMessage("La contrasena actual es obligatoria"),
    body("newPassword")
      .isLength({ min: 8 })
      .withMessage("La nueva contrasena debe tener al menos 8 caracteres")
      .matches(/[A-Z]/)
      .withMessage("La nueva contrasena debe incluir al menos una mayuscula")
      .matches(/\d/)
      .withMessage("La nueva contrasena debe incluir al menos un numero"),
  ],
  validateRequest,
  authController.changePassword,
);

router.post(
  "/forgot-password",
  strictLimiter,
  [body("email").trim().isEmail().withMessage("Debes ingresar un correo valido").normalizeEmail()],
  validateRequest,
  authController.forgotPassword,
);

router.post(
  "/reset-password",
  [
    body("token").notEmpty().withMessage("El token es obligatorio"),
    body("newPassword")
      .isLength({ min: 8 })
      .withMessage("La nueva contrasena debe tener al menos 8 caracteres")
      .matches(/[A-Z]/)
      .withMessage("La nueva contrasena debe incluir al menos una mayuscula")
      .matches(/\d/)
      .withMessage("La nueva contrasena debe incluir al menos un numero"),
  ],
  validateRequest,
  authController.resetPassword,
);

module.exports = router;
