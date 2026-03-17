const express = require("express");

const prisma = require("../config/prisma");
const { requireAuth, requirePermission } = require("../middleware/permissions");
const { AppError } = require("../utils/errors");
const { slugify } = require("../utils/helpers");

const router = express.Router();

router.get("/", async (_req, res, next) => {
  try {
    const venues = await prisma.venue.findMany({
      where: { isActive: true },
      include: {
        venueTypeTerm: true,
      },
      orderBy: [{ city: "asc" }, { name: "asc" }],
    });

    res.status(200).json({ data: venues });
  } catch (error) {
    next(error);
  }
});

router.post("/", requireAuth, requirePermission("events.create"), async (req, res, next) => {
  try {
    const venue = await prisma.venue.create({
      data: {
        name: req.body.name,
        slug: slugify(req.body.slug || req.body.name),
        description: req.body.description || null,
        venueTypeTermId: req.body.venueTypeTermId || null,
        address: req.body.address || null,
        city: req.body.city || null,
        province: req.body.province || null,
        country: req.body.country || "EC",
        capacity: req.body.capacity ?? null,
        mapsUrl: req.body.mapsUrl || null,
        imageUrl: req.body.imageUrl || null,
        isActive: req.body.isActive !== false,
      },
      include: {
        venueTypeTerm: true,
      },
    });

    res.status(201).json({ data: venue });
  } catch (error) {
    next(error);
  }
});

router.put("/:id", requireAuth, requirePermission("events.edit"), async (req, res, next) => {
  try {
    const existing = await prisma.venue.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      throw new AppError("ORD_002");
    }

    const venue = await prisma.venue.update({
      where: { id: req.params.id },
      data: {
        name: req.body.name ?? existing.name,
        slug: req.body.slug || req.body.name ? slugify(req.body.slug || req.body.name) : existing.slug,
        description: req.body.description !== undefined ? req.body.description : existing.description,
        venueTypeTermId: req.body.venueTypeTermId !== undefined ? req.body.venueTypeTermId : existing.venueTypeTermId,
        address: req.body.address !== undefined ? req.body.address : existing.address,
        city: req.body.city !== undefined ? req.body.city : existing.city,
        province: req.body.province !== undefined ? req.body.province : existing.province,
        country: req.body.country !== undefined ? req.body.country : existing.country,
        capacity: req.body.capacity !== undefined ? req.body.capacity : existing.capacity,
        mapsUrl: req.body.mapsUrl !== undefined ? req.body.mapsUrl : existing.mapsUrl,
        imageUrl: req.body.imageUrl !== undefined ? req.body.imageUrl : existing.imageUrl,
        isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : existing.isActive,
      },
      include: {
        venueTypeTerm: true,
      },
    });

    res.status(200).json({ data: venue });
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", requireAuth, requirePermission("events.delete"), async (req, res, next) => {
  try {
    const venue = await prisma.venue.findUnique({
      where: { id: req.params.id },
      include: { events: { select: { id: true } } },
    });

    if (!venue) {
      throw new AppError("ORD_002");
    }

    if (venue.events.length) {
      throw new AppError("AUTH_005", { message: "Venue has related events" });
    }

    await prisma.venue.delete({ where: { id: req.params.id } });
    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
