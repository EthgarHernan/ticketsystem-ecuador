const express = require("express");

const vaultController = require("../controllers/vaultController");
const { requireAuth, requirePermission } = require("../middleware/permissions");

const router = express.Router();

router.get("/shifts/pending", requireAuth, requirePermission("vault.approve_close"), vaultController.getPendingShifts);
router.post("/transfers", requireAuth, requirePermission("vault.deliver_funds"), vaultController.createVaultTransfer);
router.post("/shifts/:id/approve", requireAuth, requirePermission("vault.approve_close"), vaultController.approveShift);
router.post("/shifts/:id/reject", requireAuth, requirePermission("vault.approve_close"), vaultController.rejectShift);
router.get("/report/daily", requireAuth, requirePermission("vault.view_report"), vaultController.getDailyVaultReport);

module.exports = router;
