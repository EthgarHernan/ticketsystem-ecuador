const express = require("express");

const prisma = require("../config/prisma");
const { requireAuth, requirePermission } = require("../middleware/permissions");
const { AppError } = require("../utils/errors");
const { slugify } = require("../utils/helpers");

const router = express.Router();

router.get("/", async (_req, res, next) => {
  try {
    const taxonomies = await prisma.taxonomy.findMany({
      include: {
        terms: {
          where: { isActive: true },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        },
      },
      orderBy: { name: "asc" },
    });

    res.status(200).json({ data: taxonomies });
  } catch (error) {
    next(error);
  }
});

router.get("/:slug/terms", async (req, res, next) => {
  try {
    const taxonomy = await prisma.taxonomy.findUnique({
      where: { slug: req.params.slug },
      include: {
        terms: {
          where: { isActive: true },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        },
      },
    });

    if (!taxonomy) {
      throw new AppError("ORD_002");
    }

    res.status(200).json({ data: taxonomy.terms });
  } catch (error) {
    next(error);
  }
});

router.post("/", requireAuth, requirePermission("settings.edit"), async (req, res, next) => {
  try {
    const taxonomy = await prisma.taxonomy.create({
      data: {
        name: req.body.name,
        slug: slugify(req.body.slug || req.body.name),
        description: req.body.description || null,
        isSystem: Boolean(req.body.isSystem),
      },
    });

    res.status(201).json({ data: taxonomy });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/terms", requireAuth, requirePermission("settings.edit"), async (req, res, next) => {
  try {
    const term = await prisma.taxonomyTerm.create({
      data: {
        taxonomyId: req.params.id,
        name: req.body.name,
        slug: slugify(req.body.slug || req.body.name),
        description: req.body.description || null,
        icon: req.body.icon || null,
        color: req.body.color || null,
        sortOrder: Number(req.body.sortOrder || 0),
        isActive: req.body.isActive !== false,
      },
    });

    res.status(201).json({ data: term });
  } catch (error) {
    next(error);
  }
});

router.put("/terms/:termId", requireAuth, requirePermission("settings.edit"), async (req, res, next) => {
  try {
    const existing = await prisma.taxonomyTerm.findUnique({ where: { id: req.params.termId } });
    if (!existing) {
      throw new AppError("ORD_002");
    }

    const term = await prisma.taxonomyTerm.update({
      where: { id: req.params.termId },
      data: {
        name: req.body.name ?? existing.name,
        slug: req.body.slug || req.body.name ? slugify(req.body.slug || req.body.name) : existing.slug,
        description: req.body.description !== undefined ? req.body.description : existing.description,
        icon: req.body.icon !== undefined ? req.body.icon : existing.icon,
        color: req.body.color !== undefined ? req.body.color : existing.color,
        sortOrder: req.body.sortOrder !== undefined ? Number(req.body.sortOrder) : existing.sortOrder,
        isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : existing.isActive,
      },
    });

    res.status(200).json({ data: term });
  } catch (error) {
    next(error);
  }
});

router.delete("/terms/:termId", requireAuth, requirePermission("settings.edit"), async (req, res, next) => {
  try {
    const term = await prisma.taxonomyTerm.findUnique({
      where: { id: req.params.termId },
      include: { eventTerms: { select: { id: true } } },
    });

    if (!term) {
      throw new AppError("ORD_002");
    }

    if (term.eventTerms.length) {
      throw new AppError("AUTH_005", { message: "Term has related events" });
    }

    await prisma.taxonomyTerm.delete({ where: { id: req.params.termId } });
    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
});

router.put("/terms/reorder", requireAuth, requirePermission("settings.edit"), async (req, res, next) => {
  try {
    const updates = Array.isArray(req.body) ? req.body : [];
    await prisma.$transaction(
      updates.map((item) => prisma.taxonomyTerm.update({
        where: { id: item.id },
        data: { sortOrder: Number(item.order || 0) },
      })),
    );

    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
