const express = require("express");

const eventController = require("../controllers/eventController");
const { authenticate } = require("../middleware/auth");
const { requireAuth, requirePermission } = require("../middleware/permissions");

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

router.get("/featured", eventController.getFeaturedEvents);
router.get("/presale", requireAuth, eventController.getPresaleEvents);
router.get("/filters", eventController.getEventFilters);
router.get("/", optionalAuth, eventController.listEvents);
router.get("/:slug", optionalAuth, eventController.getEventBySlug);

router.post("/", requireAuth, requirePermission("events.create"), eventController.createEvent);
router.put("/:id", requireAuth, requirePermission("events.edit"), eventController.updateEvent);
router.put("/:id/publish", requireAuth, requirePermission("events.publish"), eventController.togglePublish);
router.put("/:id/featured", requireAuth, requirePermission("events.featured"), eventController.toggleFeatured);
router.delete("/:id", requireAuth, requirePermission("events.delete"), eventController.deleteEvent);

module.exports = router;
