const express = require("express");

const customerController = require("../controllers/customerController");
const { requireAuth } = require("../middleware/permissions");
const { AppError } = require("../utils/errors");

const router = express.Router();

function ensureCustomer(req, _res, next) {
  if ((req.roles || []).includes("CUSTOMER")) {
    return next();
  }

  return next(new AppError("AUTH_005", { reason: "CUSTOMER_ROLE_REQUIRED" }));
}

router.use(requireAuth, ensureCustomer);

router.get("/profile", customerController.getProfile);
router.put("/profile", customerController.updateProfile);
router.put("/preferences", customerController.updatePreferences);
router.get("/orders", customerController.getOrders);
router.get("/tickets", customerController.getTickets);
router.get("/invoices", customerController.getInvoices);
router.get("/recommendations", customerController.getRecommendations);
router.post("/request-deletion", customerController.requestDeletion);

module.exports = router;
