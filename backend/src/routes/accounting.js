const express = require("express");

const accountingController = require("../controllers/accountingController");
const { requireAuth, requirePermission } = require("../middleware/permissions");

const router = express.Router();

router.get("/dashboard", requireAuth, requirePermission("accounting.view"), accountingController.getAccountingDashboard);
router.get("/sales", requireAuth, requirePermission("accounting.view"), accountingController.getSales);
router.get("/invoices", requireAuth, requirePermission("invoices.view"), accountingController.getInvoices);
router.post("/invoices/:id/retry", requireAuth, requirePermission("invoices.retry"), accountingController.retryInvoice);
router.get("/invoices/:id/ride", requireAuth, requirePermission("invoices.download"), accountingController.downloadRide);
router.get("/invoices/:id/xml", requireAuth, requirePermission("invoices.download"), accountingController.downloadXml);
router.get("/cash-shifts", requireAuth, requirePermission("accounting.view"), accountingController.getCashShifts);
router.post("/cash-shifts/:id/write-off", requireAuth, requirePermission("accounting.full"), accountingController.writeOffCashShift);
router.get("/expenses", requireAuth, requirePermission("accounting.view"), accountingController.getExpenses);
router.post("/expenses", requireAuth, requirePermission("accounting.manage_expenses"), accountingController.createExpense);
router.put("/expenses/:id", requireAuth, requirePermission("accounting.manage_expenses"), accountingController.updateExpense);
router.get("/accounts", requireAuth, requirePermission("accounting.manage_accounts"), accountingController.getAccounts);
router.post("/accounts", requireAuth, requirePermission("accounting.manage_accounts"), accountingController.createAccount);
router.put("/accounts/:id", requireAuth, requirePermission("accounting.manage_accounts"), accountingController.updateAccount);
router.get("/journal", requireAuth, requirePermission("accounting.view"), accountingController.getJournal);
router.get("/reports/sales", requireAuth, requirePermission("reports.export"), accountingController.sendSalesReport);
router.get("/reports/tax", requireAuth, requirePermission("reports.export"), accountingController.sendTaxReport);
router.get("/reports/cashiers", requireAuth, requirePermission("reports.export"), accountingController.sendCashierReport);
router.get("/reports/attendees/:eventId", requireAuth, requirePermission("reports.export"), accountingController.sendAttendeesReport);

module.exports = router;
