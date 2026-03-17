const express = require("express");

const orderController = require("../controllers/orderController");
const { authenticate } = require("../middleware/auth");
const { requireAuth, requirePermission, requireOpenShift } = require("../middleware/permissions");
const { voucherUpload } = require("../services/transferValidationService");

const router = express.Router();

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

router.get("/pricing-preview", orderController.pricingPreview);
router.get("/my", requireAuth, orderController.getMyOrders);

router.post("/", optionalAuth, orderController.createWebOrder);
router.post("/web", requireAuth, orderController.createWebOrder);
router.post("/cash", requireAuth, requirePermission("cashier.operate"), requireOpenShift, orderController.createCashOrder);
router.post(
  "/:orderNumber/transfer-voucher",
  requireAuth,
  voucherUpload.single("voucher"),
  orderController.submitTransferVoucher,
);
router.post("/:id/confirm-transfer", requireAuth, requirePermission("transfers.approve"), orderController.confirmTransfer);
router.post("/:id/reject-transfer", requireAuth, requirePermission("transfers.reject"), orderController.rejectTransfer);
router.post("/:id/request-void", requireAuth, requirePermission("cashier.operate"), orderController.requestVoid);
router.post("/:id/approve-void", requireAuth, requirePermission("cashier.void_sale"), orderController.approveVoid);

router.get("/:orderNumber", optionalAuth, orderController.getOrderByNumber);

module.exports = router;
