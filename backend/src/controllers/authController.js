const crypto = require("crypto");

const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const prisma = require("../config/prisma");
const { requireAuth } = require("../middleware/permissions");
const {
  generateAccessToken,
  generateRefreshToken,
  calculateDisplayName,
  sanitizeParty,
} = require("../utils/helpers");
const { AppError } = require("../utils/errors");
const { logAudit } = require("../utils/auditLogger");
const notificationService = require("../services/notificationService");

const SALT_ROUNDS = 12;
const ACCESS_PRIORITY = ["SUPER_ADMIN", "ADMIN", "ACCOUNTING", "BOX_OFFICE_MGR", "CASHIER", "VALIDATOR", "CUSTOMER"];
const REDIRECT_BY_ROLE = {
  SUPER_ADMIN: "/admin",
  ADMIN: "/admin",
  ACCOUNTING: "/accounting",
  BOX_OFFICE_MGR: "/box-office",
  CASHIER: "/cashier",
  VALIDATOR: "/scanner",
  CUSTOMER: "/mi-cuenta",
};

function getRequestMeta(req) {
  return {
    partyId: req.party?.id || null,
    partyEmail: req.party?.email || req.body?.email || null,
    ipAddress: req.ip,
    userAgent: req.get("user-agent") || null,
    requestId: req.requestId || null,
  };
}

function hashResetToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function getRefreshExpiresAt() {
  const expiresIn = process.env.JWT_REFRESH_EXPIRES_IN || "7d";
  const now = new Date();
  const match = String(expiresIn).match(/^(\d+)([dhms])$/i);

  if (!match) {
    const fallback = new Date(now);
    fallback.setDate(fallback.getDate() + 7);
    return fallback;
  }

  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const expiresAt = new Date(now);

  if (unit === "d") expiresAt.setDate(expiresAt.getDate() + value);
  if (unit === "h") expiresAt.setHours(expiresAt.getHours() + value);
  if (unit === "m") expiresAt.setMinutes(expiresAt.getMinutes() + value);
  if (unit === "s") expiresAt.setSeconds(expiresAt.getSeconds() + value);

  return expiresAt;
}

async function buildAuthPayload(partyId) {
  const party = await prisma.party.findUnique({
    where: { id: partyId },
    include: {
      auth: true,
      person: true,
      organization: true,
      roles: {
        where: {
          isActive: true,
          OR: [{ revokedAt: null }, { revokedAt: { gt: new Date() } }],
        },
        include: {
          roleDefinition: {
            include: {
              permissions: {
                include: { permission: true },
              },
            },
          },
          customerProfile: true,
          employment: true,
        },
      },
    },
  });

  if (!party) {
    return null;
  }

  const roles = party.roles.map((role) => role.roleDefinition.code);
  const permissions = [...new Set(
    party.roles.flatMap((role) => role.roleDefinition.permissions.map((entry) => entry.permission.code)),
  )];
  const highestRole = ACCESS_PRIORITY.find((roleCode) => roles.includes(roleCode));

  return {
    party,
    roles,
    permissions,
    redirectTo: REDIRECT_BY_ROLE[highestRole] || "/mi-cuenta",
  };
}

async function issueTokens(tx, party) {
  const accessToken = generateAccessToken(party.id);
  const refreshToken = generateRefreshToken(party.id);

  await tx.refreshToken.create({
    data: {
      authId: party.auth.id,
      token: refreshToken,
      expiresAt: getRefreshExpiresAt(),
    },
  });

  return { accessToken, refreshToken };
}

async function register(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const {
      email,
      password,
      firstName,
      middleName,
      lastName,
      secondLastName,
      idType,
      idNumber,
      phone,
      phoneIsWhatsapp,
      birthDate,
      gender,
    } = req.body;

    const normalizedEmail = String(email).trim().toLowerCase();
    const displayName = calculateDisplayName(firstName, middleName, lastName, secondLastName);

    const existingParty = await prisma.party.findUnique({ where: { email: normalizedEmail } });
    if (existingParty) {
      await logAudit({
        ...auditBase,
        action: "AUTH_REGISTER",
        outcome: "FAILURE",
        entityType: "Party",
        entityId: existingParty.id,
        errorCode: "AUTH_001",
        errorDetail: "Email already exists",
      });
      throw new AppError("AUTH_001");
    }

    const existingPerson = await prisma.naturalPerson.findUnique({ where: { idNumber } });
    if (existingPerson) {
      await logAudit({
        ...auditBase,
        action: "AUTH_REGISTER",
        outcome: "FAILURE",
        entityType: "NaturalPerson",
        entityId: existingPerson.id,
        errorCode: "AUTH_001",
        errorDetail: "Identification already exists",
      });
      throw new AppError("AUTH_001");
    }

    const customerRole = await prisma.roleDefinition.findUnique({ where: { code: "CUSTOMER" } });
    if (!customerRole) {
      await logAudit({
        ...auditBase,
        action: "AUTH_REGISTER",
        outcome: "FAILURE",
        entityType: "RoleDefinition",
        errorCode: "SYSTEM_500",
        errorDetail: "CUSTOMER role missing",
      });
      throw new AppError("SYSTEM_500");
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    const created = await prisma.$transaction(async (tx) => {
      const party = await tx.party.create({
        data: {
          partyType: "PERSON",
          displayName,
          email: normalizedEmail,
          phone: phone || null,
          phoneIsWhatsapp: Boolean(phoneIsWhatsapp),
          status: "ACTIVE",
          auth: {
            create: {
              passwordHash,
              requiresPasswordChange: false,
            },
          },
          person: {
            create: {
              firstName,
              middleName: middleName || null,
              lastName,
              secondLastName: secondLastName || null,
              idType,
              idNumber,
              birthDate: birthDate ? new Date(birthDate) : null,
              gender: gender || null,
            },
          },
          roles: {
            create: {
              roleDefinitionId: customerRole.id,
              isActive: true,
              customerProfile: {
                create: {
                  favoriteCategories: [],
                  favoriteCities: [],
                },
              },
            },
          },
        },
        include: {
          auth: true,
        },
      });

      const tokens = await issueTokens(tx, party);
      return { party, ...tokens };
    });

    const authPayload = await buildAuthPayload(created.party.id);

    await logAudit({
      ...auditBase,
      action: "AUTH_REGISTER",
      outcome: "SUCCESS",
      entityType: "Party",
      entityId: created.party.id,
      dataAfter: {
        partyId: created.party.id,
        email: created.party.email,
      },
    });

    res.status(201).json({
      party: sanitizeParty(authPayload.party),
      roles: authPayload.roles,
      permissions: authPayload.permissions,
      accessToken: created.accessToken,
      refreshToken: created.refreshToken,
      redirectTo: "/mi-cuenta",
    });
  } catch (error) {
    next(error);
  }
}

async function login(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    const party = await prisma.party.findUnique({
      where: { email },
      include: {
        auth: true,
      },
    });

    if (!party || !party.auth) {
      await logAudit({
        ...auditBase,
        action: "AUTH_LOGIN_FAILED",
        outcome: "FAILURE",
        entityType: "Party",
        partyEmail: email,
        errorCode: "AUTH_001",
        errorDetail: "Party not found for login",
      });
      throw new AppError("AUTH_001");
    }

    if (party.status !== "ACTIVE") {
      await logAudit({
        ...auditBase,
        action: "AUTH_LOGIN_FAILED",
        outcome: "FAILURE",
        entityType: "Party",
        entityId: party.id,
        partyId: party.id,
        partyEmail: party.email,
        errorCode: "AUTH_003",
        errorDetail: `Party status is ${party.status}`,
      });
      throw new AppError("AUTH_003");
    }

    if (party.auth.lockedUntil && party.auth.lockedUntil > new Date()) {
      await logAudit({
        ...auditBase,
        action: "AUTH_ACCOUNT_LOCKED",
        outcome: "FAILURE",
        entityType: "PartyAuth",
        entityId: party.auth.id,
        partyId: party.id,
        partyEmail: party.email,
        errorCode: "AUTH_002",
        metadata: { lockedUntil: party.auth.lockedUntil },
      });
      throw new AppError("AUTH_002");
    }

    const passwordMatches = await bcrypt.compare(password, party.auth.passwordHash);
    if (!passwordMatches) {
      const failedAttempts = party.auth.failedAttempts + 1;
      const shouldLock = failedAttempts >= 5;
      const lockedUntil = shouldLock ? new Date(Date.now() + 30 * 60 * 1000) : null;

      await prisma.partyAuth.update({
        where: { id: party.auth.id },
        data: {
          failedAttempts,
          lockedUntil,
        },
      });

      await logAudit({
        ...auditBase,
        action: "AUTH_LOGIN_FAILED",
        outcome: "FAILURE",
        entityType: "PartyAuth",
        entityId: party.auth.id,
        partyId: party.id,
        partyEmail: party.email,
        errorCode: shouldLock ? "AUTH_002" : "AUTH_001",
        metadata: { failedAttempts, lockedUntil },
      });

      throw new AppError(shouldLock ? "AUTH_002" : "AUTH_001");
    }

    await prisma.partyAuth.update({
      where: { id: party.auth.id },
      data: {
        failedAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
        lastLoginIp: req.ip,
      },
    });

    const tokens = await issueTokens(prisma, party);
    const authPayload = await buildAuthPayload(party.id);

    await logAudit({
      ...auditBase,
      action: "AUTH_LOGIN",
      outcome: "SUCCESS",
      entityType: "Party",
      entityId: party.id,
      partyId: party.id,
      partyEmail: party.email,
      metadata: {
        ip: req.ip,
        userAgent: req.get("user-agent") || null,
        roles: authPayload.roles,
      },
    });

    res.status(200).json({
      party: sanitizeParty(authPayload.party),
      roles: authPayload.roles,
      permissions: authPayload.permissions,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      requiresPasswordChange: Boolean(authPayload.party.auth?.requiresPasswordChange),
      redirectTo: authPayload.redirectTo,
    });
  } catch (error) {
    next(error);
  }
}

async function refresh(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const refreshToken = String(req.body.refreshToken || "");
    const tokenRecord = await prisma.refreshToken.findUnique({
      where: { token: refreshToken },
      include: {
        auth: {
          include: {
            party: true,
          },
        },
      },
    });

    if (!tokenRecord || tokenRecord.revokedAt || tokenRecord.expiresAt <= new Date()) {
      await logAudit({
        ...auditBase,
        action: "AUTH_LOGIN_FAILED",
        outcome: "FAILURE",
        entityType: "RefreshToken",
        errorCode: "AUTH_004",
        errorDetail: "Refresh token missing, revoked, or expired",
      });
      throw new AppError("AUTH_004");
    }

    let payload;
    try {
      payload = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    } catch (_error) {
      await logAudit({
        ...auditBase,
        action: "AUTH_LOGIN_FAILED",
        outcome: "FAILURE",
        entityType: "RefreshToken",
        entityId: tokenRecord.id,
        partyId: tokenRecord.auth.party.id,
        partyEmail: tokenRecord.auth.party.email,
        errorCode: "AUTH_004",
        errorDetail: "Refresh JWT invalid",
      });
      throw new AppError("AUTH_004");
    }

    if (payload.type !== "refresh" || payload.sub !== tokenRecord.auth.party.id) {
      await logAudit({
        ...auditBase,
        action: "AUTH_LOGIN_FAILED",
        outcome: "FAILURE",
        entityType: "RefreshToken",
        entityId: tokenRecord.id,
        partyId: tokenRecord.auth.party.id,
        partyEmail: tokenRecord.auth.party.email,
        errorCode: "AUTH_004",
        errorDetail: "Refresh JWT subject/type mismatch",
      });
      throw new AppError("AUTH_004");
    }

    const accessToken = generateAccessToken(tokenRecord.auth.party.id);
    res.status(200).json({ accessToken });
  } catch (error) {
    next(error);
  }
}

async function logout(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const refreshToken = String(req.body.refreshToken || "");
    await prisma.refreshToken.updateMany({
      where: {
        token: refreshToken,
        auth: { partyId: req.party.id },
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    await logAudit({
      ...auditBase,
      action: "AUTH_LOGOUT",
      outcome: "SUCCESS",
      entityType: "Party",
      entityId: req.party.id,
      partyId: req.party.id,
      partyEmail: req.party.email,
    });

    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
}

async function logoutAll(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    await prisma.refreshToken.updateMany({
      where: {
        auth: { partyId: req.party.id },
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    await logAudit({
      ...auditBase,
      action: "AUTH_LOGOUT",
      outcome: "SUCCESS",
      entityType: "Party",
      entityId: req.party.id,
      partyId: req.party.id,
      partyEmail: req.party.email,
      metadata: { allSessions: true },
    });

    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
}

async function me(req, res, next) {
  try {
    const authPayload = await buildAuthPayload(req.party.id);
    res.status(200).json({
      party: sanitizeParty(authPayload.party),
      roles: authPayload.roles,
      permissions: authPayload.permissions,
    });
  } catch (error) {
    next(error);
  }
}

async function changePassword(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const authRecord = await prisma.partyAuth.findUnique({
      where: { partyId: req.party.id },
      include: { party: true },
    });

    const passwordMatches = await bcrypt.compare(req.body.currentPassword, authRecord.passwordHash);
    if (!passwordMatches) {
      await logAudit({
        ...auditBase,
        action: "AUTH_PASSWORD_CHANGE",
        outcome: "FAILURE",
        entityType: "PartyAuth",
        entityId: authRecord.id,
        partyId: req.party.id,
        partyEmail: req.party.email,
        errorCode: "AUTH_001",
        errorDetail: "Current password mismatch",
      });
      throw new AppError("AUTH_001");
    }

    const passwordHash = await bcrypt.hash(req.body.newPassword, SALT_ROUNDS);
    await prisma.partyAuth.update({
      where: { id: authRecord.id },
      data: {
        passwordHash,
        requiresPasswordChange: false,
      },
    });

    await logAudit({
      ...auditBase,
      action: "AUTH_PASSWORD_CHANGE",
      outcome: "SUCCESS",
      entityType: "PartyAuth",
      entityId: authRecord.id,
      partyId: req.party.id,
      partyEmail: req.party.email,
    });

    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
}

async function forgotPassword(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const party = await prisma.party.findUnique({
      where: { email },
      include: {
        auth: true,
        roles: {
          include: { customerProfile: true },
        },
      },
    });

    if (party?.auth) {
      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = hashResetToken(rawToken);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

      await prisma.systemSetting.upsert({
        where: {
          group_key: {
            group: "auth_reset",
            key: party.id,
          },
        },
        update: {
          value: JSON.stringify({ tokenHash, expiresAt: expiresAt.toISOString() }),
          valueType: "JSON",
        },
        create: {
          group: "auth_reset",
          key: party.id,
          value: JSON.stringify({ tokenHash, expiresAt: expiresAt.toISOString() }),
          valueType: "JSON",
          updatedById: party.id,
        },
      });

      await notificationService.notify(party, "passwordReset", {
        party,
        tempPassword: rawToken,
      });
    }

    res.status(200).json({
      success: true,
      message: "Si el correo existe, recibiras instrucciones para restablecer tu contrasena.",
    });
  } catch (error) {
    await logAudit({
      ...auditBase,
      action: "AUTH_PASSWORD_RESET",
      outcome: "FAILURE",
      entityType: "Party",
      errorCode: "SYSTEM_500",
      errorDetail: error.message,
    });
    next(error);
  }
}

async function resetPassword(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const token = String(req.body.token || "");
    const tokenHash = hashResetToken(token);
    const settings = await prisma.systemSetting.findMany({
      where: { group: "auth_reset" },
    });

    let matchedSetting = null;
    for (const setting of settings) {
      try {
        const payload = JSON.parse(setting.value);
        if (payload.tokenHash === tokenHash && new Date(payload.expiresAt) > new Date()) {
          matchedSetting = setting;
          break;
        }
      } catch (_error) {
        // ignore malformed entries
      }
    }

    if (!matchedSetting) {
      await logAudit({
        ...auditBase,
        action: "AUTH_PASSWORD_RESET",
        outcome: "FAILURE",
        entityType: "SystemSetting",
        errorCode: "AUTH_004",
        errorDetail: "Reset token invalid or expired",
      });
      throw new AppError("AUTH_004");
    }

    const passwordHash = await bcrypt.hash(req.body.newPassword, SALT_ROUNDS);
    await prisma.partyAuth.update({
      where: { partyId: matchedSetting.key },
      data: {
        passwordHash,
        requiresPasswordChange: false,
        failedAttempts: 0,
        lockedUntil: null,
      },
    });

    await prisma.systemSetting.delete({ where: { id: matchedSetting.id } });

    await logAudit({
      ...auditBase,
      action: "AUTH_PASSWORD_RESET",
      outcome: "SUCCESS",
      entityType: "PartyAuth",
      entityId: matchedSetting.key,
      partyId: matchedSetting.key,
    });

    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  logoutAll,
  me,
  changePassword,
  forgotPassword,
  resetPassword,
  requireAuth,
};
