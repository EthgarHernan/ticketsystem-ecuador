const crypto = require("crypto");
const jwt = require("jsonwebtoken");

function generateAccessToken(partyId) {
  return jwt.sign(
    { sub: partyId, type: "access", jti: crypto.randomUUID() },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || process.env.JWT_ACCESS_EXPIRES_IN || "1h" },
  );
}

function generateRefreshToken(partyId) {
  return jwt.sign(
    { sub: partyId, type: "refresh", jti: crypto.randomUUID() },
    process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d" },
  );
}

function createAuthTokens(party) {
  return {
    accessToken: generateAccessToken(party.id),
    refreshToken: generateRefreshToken(party.id),
  };
}

function generateTempPassword() {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const numbers = "23456789";
  const symbols = "!@#$%^&*_-+=?";
  const all = upper + lower + numbers + symbols;

  const required = [
    upper[randomIndex(upper.length)],
    lower[randomIndex(lower.length)],
    numbers[randomIndex(numbers.length)],
    symbols[randomIndex(symbols.length)],
  ];

  while (required.length < 12) {
    required.push(all[randomIndex(all.length)]);
  }

  return shuffle(required).join("");
}

function randomIndex(max) {
  return crypto.randomInt(0, max);
}

function shuffle(items) {
  const cloned = [...items];
  for (let index = cloned.length - 1; index > 0; index -= 1) {
    const swapIndex = crypto.randomInt(0, index + 1);
    [cloned[index], cloned[swapIndex]] = [cloned[swapIndex], cloned[index]];
  }
  return cloned;
}

function slugify(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ñ/gi, (match) => (match === "Ñ" ? "N" : "n"))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

function calculateDisplayName(firstName, middleName, lastName, secondLastName) {
  return [firstName, middleName, lastName, secondLastName]
    .filter((part) => typeof part === "string" && part.trim())
    .map((part) => part.trim())
    .join(" ");
}

function sanitizeParty(party) {
  if (!party || typeof party !== "object") {
    return party;
  }

  const cloned = JSON.parse(JSON.stringify(party));

  const sanitized = {
    id: cloned.id,
    partyType: cloned.partyType,
    displayName: cloned.displayName,
    email: cloned.email || null,
    phone: cloned.phone || null,
    phoneIsWhatsapp: Boolean(cloned.phoneIsWhatsapp),
    status: cloned.status,
    country: cloned.country,
    createdAt: cloned.createdAt,
    person: cloned.person
      ? {
          firstName: cloned.person.firstName,
          middleName: cloned.person.middleName || null,
          lastName: cloned.person.lastName,
          secondLastName: cloned.person.secondLastName || null,
          idType: cloned.person.idType,
          nationality: cloned.person.nationality,
          birthDate: cloned.person.birthDate || null,
          gender: cloned.person.gender || null,
        }
      : null,
    organization: cloned.organization
      ? {
          legalName: cloned.organization.legalName,
          tradeName: cloned.organization.tradeName || null,
          legalType: cloned.organization.legalType,
          ruc: cloned.organization.ruc,
          website: cloned.organization.website || null,
          logoUrl: cloned.organization.logoUrl || null,
          fiscalAddress: cloned.organization.fiscalAddress || null,
          fiscalCity: cloned.organization.fiscalCity || null,
          obligatedToAccountancy: Boolean(cloned.organization.obligatedToAccountancy),
        }
      : null,
  };

  return sanitized;
}

module.exports = {
  createAuthTokens,
  generateAccessToken,
  generateRefreshToken,
  generateTempPassword,
  slugify,
  calculateDisplayName,
  sanitizeParty,
};




