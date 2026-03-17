const express = require("express");

const adminController = require("../controllers/adminController");
const { requireAuth, requirePermission } = require("../middleware/permissions");

const router = express.Router();

router.get("/dashboard", requireAuth, requirePermission("reports.view"), adminController.getAdminDashboard);
router.get("/users", requireAuth, requirePermission("users.view"), adminController.getUsers);
router.get("/users/:id", requireAuth, requirePermission("users.view"), adminController.getUserById);
router.post("/users", requireAuth, requirePermission("users.create"), adminController.createUser);
router.put("/users/:id", requireAuth, requirePermission("users.edit"), adminController.updateUser);
router.put("/users/:id/toggle-status", requireAuth, requirePermission("users.edit"), adminController.toggleUserStatus);
router.post("/users/:id/reset-password", requireAuth, requirePermission("users.reset_password"), adminController.resetUserPassword);
router.get("/roles", requireAuth, requirePermission("roles.view"), adminController.getRoles);
router.post("/roles", requireAuth, requirePermission("roles.manage"), adminController.createRole);
router.put("/roles/:id/permissions", requireAuth, requirePermission("roles.manage"), adminController.updateRolePermissions);
router.get("/customers", requireAuth, requirePermission("users.view"), adminController.getCustomers);
router.post("/customers/:id/delete-data", requireAuth, requirePermission("users.delete"), adminController.deleteCustomerData);
router.get("/audit-log", requireAuth, requirePermission("audit.view"), adminController.getAuditLog);
router.get("/system-log", requireAuth, requirePermission("audit.full"), adminController.getSystemLog);
router.get("/error-catalog", requireAuth, requirePermission("settings.edit"), adminController.getErrorCatalog);
router.put("/error-catalog/:id", requireAuth, requirePermission("settings.edit"), adminController.updateErrorCatalog);
router.get("/settings", requireAuth, requirePermission("settings.view"), adminController.getSettings);
router.put("/settings", requireAuth, requirePermission("settings.edit"), adminController.updateSettings);
router.post("/upload", requireAuth, requirePermission("events.create"), adminController.imageUpload.single("file"), adminController.uploadAsset);

module.exports = router;
