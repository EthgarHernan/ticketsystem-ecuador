const express = require("express");

const prisma = require("../config/prisma");

const router = express.Router();

const DEFAULTS = {
  company_name: "TicketSystem",
  company_logo_url: null,
  primary_color: "#6B3FA0",
  secondary_color: "#FF6B35",
  accent_color: "#FFD700",
  favicon_url: null,
  company_tagline: "Tu plataforma de eventos",
};

router.get("/public", async (_req, res, next) => {
  try {
    const settings = await prisma.systemSetting.findMany({
      where: {
        key: {
          in: [
            "company_name",
            "company_logo_url",
            "primary_color",
            "secondary_color",
            "accent_color",
            "favicon_url",
            "company_tagline",
          ],
        },
      },
      select: {
        key: true,
        value: true,
      },
    });

    const map = Object.fromEntries(settings.map((setting) => [setting.key, setting.value]));

    res.status(200).json({
      companyName: map.company_name || DEFAULTS.company_name,
      logoUrl: map.company_logo_url || DEFAULTS.company_logo_url,
      primaryColor: map.primary_color || DEFAULTS.primary_color,
      secondaryColor: map.secondary_color || DEFAULTS.secondary_color,
      accentColor: map.accent_color || DEFAULTS.accent_color,
      faviconUrl: map.favicon_url || DEFAULTS.favicon_url,
      tagline: map.company_tagline || DEFAULTS.company_tagline,
    });
  } catch (error) {
    next(error);
  }
});

router.get("/tax-rates", async (_req, res, next) => {
  try {
    const taxRates = await prisma.taxRate.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        rate: true,
        isDefault: true,
      },
      orderBy: [{ isDefault: "desc" }, { rate: "asc" }, { name: "asc" }],
    });

    res.status(200).json({
      data: taxRates.map((taxRate) => ({
        id: taxRate.id,
        label: taxRate.name,
        percentage: Number(taxRate.rate || 0),
        isDefault: taxRate.isDefault,
      })),
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
