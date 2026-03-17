const prisma = require("../config/prisma");
const { AppError } = require("../utils/errors");
const { logAudit } = require("../utils/auditLogger");
const { authenticate } = require("./auth");

function hasAny(values = [], expected = []) {
  return expected.some((value) => values.includes(value));
}

async function logAuthorizationFailure(req, metadata = {}, errorCode = null, errorDetail = null) {
  await logAudit({
    action: "AUTH_LOGIN_FAILED",
    outcome: "FAILURE",
    entityType: metadata.entityType || "Authorization",
    entityId: metadata.entityId || null,
    partyId: req.party?.id || null,
    partyEmail: req.party?.email || req.body?.email || null,
    ipAddress: req.ip || null,
    userAgent: req.headers["user-agent"] || null,
    requestId: req.requestId || null,
    metadata,
    errorCode,
    errorDetail,
  });
}

function requireAuth(req, res, next) {
  return authenticate(req, res, async (error) => {
    if (error) {
      await logAuthorizationFailure(
        req,
        {
          reason: "REQUIRE_AUTH_FAILED",
          required: "AUTHENTICATED",
        },
        error.errorCode || null,
        error.message,
      );
      return next(error);
    }

    return next();
  });
}

function requirePermission(...codes) {
  return async (req, res, next) => {
    if (!req.party) {
      return requireAuth(req, res, next);
    }

    if (hasAny(req.permissions || [], codes)) {
      return next();
    }

    await logAuthorizationFailure(req, {
      reason: "MISSING_PERMISSION",
      requiredPermissions: codes,
      grantedPermissions: req.permissions || [],
    });

    return next(new AppError("AUTH_005"));
  };
}

function requireRole(...roleCodes) {
  return async (req, res, next) => {
    if (!req.party) {
      return requireAuth(req, res, next);
    }

    if (hasAny(req.roles || [], roleCodes)) {
      return next();
    }

    await logAuthorizationFailure(req, {
      reason: "MISSING_ROLE",
      requiredRoles: roleCodes,
      grantedRoles: req.roles || [],
    });

    return next(new AppError("AUTH_005"));
  };
}

function requireOwnerOrPermission(permission) {
  return async (req, res, next) => {
    if (!req.party) {
      return requireAuth(req, res, next);
    }

    if (req.party.id === req.params.partyId || (req.permissions || []).includes(permission)) {
      return next();
    }

    await logAuthorizationFailure(req, {
      reason: "OWNER_OR_PERMISSION_DENIED",
      requiredPermission: permission,
      targetPartyId: req.params.partyId || null,
    });

    return next(new AppError("AUTH_005"));
  };
}

function requireOpenShift(req, res, next) {
  const ensureShift = async () => {
    if (!req.party) {
      throw new AppError("AUTH_004");
    }

    const shift = await prisma.cashShift.findFirst({
      where: {
        cashierId: req.party.id,
        status: "OPEN",
      },
      include: {
        register: true,
        vaultTransfers: true,
        differences: true,
      },
      orderBy: {
        openedAt: "desc",
      },
    });

    if (!shift) {
      await logAuthorizationFailure(req, {
        reason: "OPEN_SHIFT_REQUIRED",
        cashierId: req.party.id,
      }, "CAJ_001", "Cashier attempted action without an open shift");
      throw new AppError("CAJ_001");
    }

    req.shift = shift;
  };

  if (!req.party) {
    return requireAuth(req, res, async (error) => {
      if (error) {
        return next(error);
      }

      try {
        await ensureShift();
        return next();
      } catch (shiftError) {
        return next(shiftError);
      }
    });
  }

  return ensureShift()
    .then(() => next())
    .catch((error) => next(error));
}

module.exports = {
  requireAuth,
  requirePermission,
  requireRole,
  requireOwnerOrPermission,
  requireOpenShift,
};

