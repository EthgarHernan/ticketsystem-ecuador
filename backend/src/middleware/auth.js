const jwt = require("jsonwebtoken");

const prisma = require("../config/prisma");
const { AppError } = require("../utils/errors");
const { logAudit } = require("../utils/auditLogger");

function extractBearerToken(authorizationHeader = "") {
  const [scheme, token] = authorizationHeader.split(" ");
  if (scheme !== "Bearer" || !token) {
    return null;
  }
  return token;
}

function collectRoles(party) {
  return (party.roles || [])
    .map((partyRole) => partyRole.roleDefinition?.code)
    .filter(Boolean);
}

function collectPermissions(party) {
  const permissionSet = new Set();

  for (const partyRole of party.roles || []) {
    for (const rolePermission of partyRole.roleDefinition?.permissions || []) {
      if (rolePermission.permission?.code) {
        permissionSet.add(rolePermission.permission.code);
      }
    }
  }

  return [...permissionSet];
}

async function auditAuthFailure(req, errorCode, errorDetail, metadata = {}) {
  await logAudit({
    action: "AUTH_LOGIN_FAILED",
    outcome: "FAILURE",
    entityType: "PartyAuth",
    entityId: null,
    partyId: null,
    partyEmail: req.body?.email || null,
    ipAddress: req.ip || null,
    userAgent: req.headers["user-agent"] || null,
    requestId: req.requestId || null,
    metadata,
    errorCode,
    errorDetail,
  });
}

async function authenticate(req, _res, next) {
  try {
    const token = extractBearerToken(req.headers.authorization || "");

    if (!token) {
      await auditAuthFailure(req, "AUTH_004", "Missing or malformed bearer token");
      throw new AppError("AUTH_004");
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
      await auditAuthFailure(req, "AUTH_004", error.message, {
        reason: "JWT_VERIFY_FAILED",
      });
      throw new AppError("AUTH_004");
    }

    if (decoded.type && decoded.type !== "access") {
      await auditAuthFailure(req, "AUTH_004", `Invalid token type: ${decoded.type}`, {
        reason: "INVALID_TOKEN_TYPE",
        tokenType: decoded.type,
      });
      throw new AppError("AUTH_004");
    }

    const party = await prisma.party.findUnique({
      where: { id: decoded.sub },
      include: {
        auth: true,
        roles: {
          where: {
            isActive: true,
            revokedAt: null,
          },
          include: {
            roleDefinition: {
              include: {
                permissions: {
                  include: {
                    permission: true,
                  },
                },
              },
            },
            customerProfile: true,
            employment: true,
          },
        },
      },
    });

    if (!party || !party.auth) {
      await auditAuthFailure(req, "AUTH_004", "Party or PartyAuth not found", {
        reason: "PARTY_NOT_FOUND",
        partyId: decoded.sub || null,
      });
      throw new AppError("AUTH_004");
    }

    if (party.status !== "ACTIVE") {
      await auditAuthFailure(req, "AUTH_003", `Party status is ${party.status}`, {
        reason: "PARTY_NOT_ACTIVE",
        partyId: party.id,
        partyStatus: party.status,
      });
      throw new AppError("AUTH_003");
    }

    if (party.auth.lockedUntil && new Date(party.auth.lockedUntil) > new Date()) {
      await auditAuthFailure(req, "AUTH_002", "PartyAuth is locked", {
        reason: "ACCOUNT_LOCKED",
        partyId: party.id,
        lockedUntil: party.auth.lockedUntil,
      });
      throw new AppError("AUTH_002");
    }

    const roles = collectRoles(party);
    const permissions = collectPermissions(party);

    req.party = {
      id: party.id,
      displayName: party.displayName,
      email: party.email,
      status: party.status,
      partyType: party.partyType,
    };
    req.roles = roles;
    req.permissions = permissions;

    // Temporary compatibility bridge while legacy routes/controllers still use req.user.
    req.user = {
      id: party.id,
      email: party.email,
      name: party.displayName,
      role: roles[0] || null,
      isActive: party.status === "ACTIVE",
    };

    next();
  } catch (error) {
    if (error instanceof AppError) {
      return next(error);
    }

    await auditAuthFailure(req, "AUTH_004", error.message, {
      reason: "AUTH_MIDDLEWARE_UNHANDLED",
    });
    return next(new AppError("AUTH_004"));
  }
}

module.exports = {
  authenticate,
};
