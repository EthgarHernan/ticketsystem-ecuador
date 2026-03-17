const express = require("express");

const prisma = require("../config/prisma");
const cashierController = require("../controllers/cashierController");
const { requireAuth, requirePermission, requireOpenShift } = require("../middleware/permissions");

const router = express.Router();

router.get("/registers", requireAuth, requirePermission("cashier.view_own", "users.view"), async (_req, res, next) => {
  try {
    const data = await prisma.cashRegister.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
    });

    res.status(200).json({ data, total: data.length });
  } catch (error) {
    next(error);
  }
});

router.post("/shifts/open", requireAuth, requirePermission("cashier.open_shift"), cashierController.openShift);
router.get("/shifts/current", requireAuth, requirePermission("cashier.view_own"), cashierController.getCurrentShift);
router.post("/shifts/close", requireAuth, requirePermission("cashier.close_shift"), requireOpenShift, cashierController.closeShift);
router.get("/shifts/:id/report", requireAuth, requirePermission("cashier.view_own", "accounting.view", "reports.view"), cashierController.getShiftReport);

module.exports = router;

