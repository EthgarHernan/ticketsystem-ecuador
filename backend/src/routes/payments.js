const express = require("express");

const paymentController = require("../controllers/paymentController");
const { requireAuth } = require("../middleware/permissions");

const router = express.Router();

router.post("/payphone/initiate", requireAuth, paymentController.initiatePayphonePayment);
router.post("/datafast/initiate", requireAuth, paymentController.initiateDatafastPayment);
router.post("/deuna/initiate", requireAuth, paymentController.initiateDeunaPayment);
router.post("/payphone/confirm", express.raw({ type: "application/json" }), paymentController.handlePayphoneWebhook);
router.post("/datafast/confirm", express.raw({ type: "application/json" }), paymentController.handleDatafastWebhook);
router.post("/deuna/confirm", express.raw({ type: "application/json" }), paymentController.handleDeunaWebhook);
router.get("/status/:orderId", paymentController.getPaymentStatus);
router.get("/deuna/status/:sessionId", paymentController.getDeunaStatus);

module.exports = router;
