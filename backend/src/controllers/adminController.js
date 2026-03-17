const bcrypt = require("bcrypt");
const fs = require("fs");
const path = require("path");
const multer = require("multer");

const prisma = require("../config/prisma");
const notificationService = require("../services/notificationService");
const { AppError } = require("../utils/errors");
const { logAudit } = require("../utils/auditLogger");
const { generateTempPassword, calculateDisplayName, sanitizeParty } = require("../utils/helpers");

const uploadDir = path.resolve(process.cwd(), "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const imageUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || "").toLowerCase() || ".bin";
      cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 10)}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if ((file.mimetype || "").startsWith("image/")) {
      return cb(null, true);
    }
    return cb(new Error("Solo se permiten imagenes"));
  },
});

function getRequestMeta(req) {
  return {
    partyId: req.party?.id || null,
    partyEmail: req.party?.email || null,
    ipAddress: req.ip || null,
    userAgent: req.get("user-agent") || null,
    requestId: req.requestId || null,
  };
}

function buildRoleSet(party) {
  return (party.roles || []).map((role) => role.roleDefinition?.code).filter(Boolean);
}

async function getAdminDashboard(req, res, next) {
  try {
    const [
      totalParties,
      activeEvents,
      paidOrders,
      pendingTransfers,
      openShifts,
      unresolvedFraud,
      pendingInvoices,
      recentAudit,
    ] = await Promise.all([
      prisma.party.count(),
      prisma.event.count({ where: { status: { in: ["PUBLISHED", "PRESALE"] } } }),
      prisma.order.aggregate({ where: { status: "PAID" }, _sum: { total: true }, _count: { _all: true } }),
      prisma.order.count({ where: { status: "AWAITING_TRANSFER" } }),
      prisma.cashShift.count({ where: { status: "OPEN" } }),
      prisma.fraudFlag.count({ where: { resolvedAt: null } }),
      prisma.electronicInvoice.count({ where: { status: { in: ["PENDING", "PROCESSING"] } } }),
      prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 10 }),
    ]);

    res.status(200).json({
      totals: {
        parties: totalParties,
        activeEvents,
        paidOrders: paidOrders._count._all,
        revenue: Number(paidOrders._sum.total || 0),
        pendingTransfers,
        openShifts,
        unresolvedFraud,
        pendingInvoices,
      },
      recentAudit,
    });
  } catch (error) {
    next(error);
  }
}

async function getUsers(req, res, next) {
  try {
    const data = await prisma.party.findMany({
      where: {
        roles: {
          some: {
            roleDefinition: {
              code: { not: "CUSTOMER" },
            },
          },
        },
      },
      include: {
        person: true,
        organization: true,
        auth: true,
        roles: {
          include: {
            roleDefinition: true,
            employment: true,
            customerProfile: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({
      data: data.map((party) => ({
        ...sanitizeParty(party),
        roles: buildRoleSet(party),
        lastLoginAt: party.auth?.lastLoginAt || null,
        requiresPasswordChange: Boolean(party.auth?.requiresPasswordChange),
      })),
      total: data.length,
    });
  } catch (error) {
    next(error);
  }
}
async function getUserById(req, res, next) {
  try {
    const party = await prisma.party.findUnique({
      where: { id: req.params.id },
      include: {
        person: true,
        organization: true,
        auth: true,
        roles: {
          include: {
            roleDefinition: true,
            employment: true,
            customerProfile: true,
          },
        },
      },
    });

    if (!party) {
      throw new AppError("ORD_002");
    }

    const employeeRole = (party.roles || []).find((role) => role.roleDefinition?.code !== "CUSTOMER");

    res.status(200).json({
      data: {
        id: party.id,
        partyType: party.partyType,
        displayName: party.displayName,
        email: party.email,
        phone: party.phone,
        phoneIsWhatsapp: party.phoneIsWhatsapp,
        status: party.status,
        country: party.country,
        createdAt: party.createdAt,
        person: party.person,
        organization: party.organization,
        roles: buildRoleSet(party),
        lastLoginAt: party.auth?.lastLoginAt || null,
        requiresPasswordChange: Boolean(party.auth?.requiresPasswordChange),
        employment: employeeRole?.employment || null,
      },
    });
  } catch (error) {
    next(error);
  }
}

async function createUser(req, res, next) {
  const auditBase = getRequestMeta(req);
  let createdParty = null;

  try {
    const {
      email,
      phone,
      phoneIsWhatsapp,
      firstName,
      middleName,
      lastName,
      secondLastName,
      idType,
      idNumber,
      birthDate,
      gender,
      nationality,
      roleCode,
      jobTitle,
      department,
      startDate,
      assignedRegisters,
      username,
      notes,
    } = req.body;

    const tempPassword = generateTempPassword();
    const passwordHash = await bcrypt.hash(tempPassword, 12);
    const roleDefinition = await prisma.roleDefinition.findUnique({ where: { code: roleCode } });

    if (!roleDefinition) {
      throw new AppError("AUTH_005", { reason: "ROLE_NOT_FOUND", roleCode });
    }

    const result = await prisma.$transaction(async (tx) => {
      const existingEmail = email ? await tx.party.findUnique({ where: { email } }) : null;
      if (existingEmail) {
        throw new AppError("Email ya registrado", 409, { email });
      }

      const existingId = await tx.naturalPerson.findUnique({ where: { idNumber } });
      if (existingId) {
        throw new AppError("Identificacion ya registrada", 409, { idNumber });
      }

      const party = await tx.party.create({
        data: {
          partyType: "PERSON",
          displayName: calculateDisplayName(firstName, middleName, lastName, secondLastName),
          email: email || null,
          phone: phone || null,
          phoneIsWhatsapp: Boolean(phoneIsWhatsapp),
          status: "ACTIVE",
          person: {
            create: {
              firstName,
              middleName: middleName || null,
              lastName,
              secondLastName: secondLastName || null,
              idType,
              idNumber,
              nationality: nationality || "EC",
              birthDate: birthDate ? new Date(birthDate) : null,
              gender: gender || null,
            },
          },
          auth: {
            create: {
              passwordHash,
              requiresPasswordChange: true,
            },
          },
          roles: {
            create: {
              roleDefinitionId: roleDefinition.id,
              assignedBy: req.party.id,
              employment: {
                create: {
                  jobTitle: jobTitle || roleDefinition.name,
                  department: department || null,
                  assignedRegisters: Array.isArray(assignedRegisters) ? assignedRegisters : [],
                  startDate: startDate ? new Date(startDate) : new Date(),
                  username: username || null,
                  notes: notes || null,
                },
              },
            },
          },
        },
        include: {
          person: true,
          organization: true,
          auth: true,
          roles: {
            include: {
              roleDefinition: true,
              employment: true,
              customerProfile: true,
            },
          },
        },
      });

      return party;
    });

    createdParty = result;

    await notificationService.notify(result, "passwordReset", {
      party: result,
      tempPassword,
    }).catch(() => null);

    await logAudit({
      ...auditBase,
      action: "PARTY_CREATED",
      outcome: "SUCCESS",
      entityType: "Party",
      entityId: result.id,
      dataAfter: {
        displayName: result.displayName,
        email: result.email,
        roles: buildRoleSet(result),
      },
    });

    await logAudit({
      ...auditBase,
      action: "ROLE_ASSIGNED",
      outcome: "SUCCESS",
      entityType: "PartyRole",
      entityId: result.roles[0]?.id || null,
      metadata: {
        partyId: result.id,
        roleCode,
      },
    });

    res.status(201).json({
      success: true,
      data: {
        party: sanitizeParty(result),
        roles: buildRoleSet(result),
        tempPassword,
      },
    });
  } catch (error) {
    await logAudit({
      ...auditBase,
      action: "PARTY_CREATED",
      outcome: "FAILURE",
      entityType: "Party",
      entityId: createdParty?.id || null,
      errorCode: error.errorCode || null,
      errorDetail: error.message,
      metadata: { email: req.body?.email || null, roleCode: req.body?.roleCode || null },
    });
    next(error);
  }
}

async function updateUser(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const before = await prisma.party.findUnique({
      where: { id: req.params.id },
      include: { person: true, organization: true, auth: true, roles: { include: { roleDefinition: true, employment: true } } },
    });

    if (!before) {
      throw new AppError("ORD_002");
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (req.body.email && req.body.email !== before.email) {
        const existingEmail = await tx.party.findUnique({ where: { email: req.body.email } });
        if (existingEmail && existingEmail.id !== before.id) {
          throw new AppError("Email ya registrado", 409, { email: req.body.email });
        }
      }

      if (req.body.idNumber && req.body.idNumber !== before.person?.idNumber) {
        const existingId = await tx.naturalPerson.findUnique({ where: { idNumber: req.body.idNumber } });
        if (existingId && existingId.partyId !== before.id) {
          throw new AppError("Identificacion ya registrada", 409, { idNumber: req.body.idNumber });
        }
      }

      const displayName = req.body.firstName || req.body.lastName
        ? calculateDisplayName(
            req.body.firstName ?? before.person?.firstName,
            req.body.middleName ?? before.person?.middleName,
            req.body.lastName ?? before.person?.lastName,
            req.body.secondLastName ?? before.person?.secondLastName,
          )
        : before.displayName;

      await tx.party.update({
        where: { id: req.params.id },
        data: {
          displayName,
          ...(req.body.email !== undefined ? { email: req.body.email || null } : {}),
          ...(req.body.phone !== undefined ? { phone: req.body.phone || null } : {}),
          ...(req.body.phoneIsWhatsapp !== undefined ? { phoneIsWhatsapp: Boolean(req.body.phoneIsWhatsapp) } : {}),
          ...(req.body.status !== undefined ? { status: req.body.status } : {}),
        },
      });

      if (before.person) {
        await tx.naturalPerson.update({
          where: { partyId: req.params.id },
          data: {
            ...(req.body.firstName !== undefined ? { firstName: req.body.firstName } : {}),
            ...(req.body.middleName !== undefined ? { middleName: req.body.middleName || null } : {}),
            ...(req.body.lastName !== undefined ? { lastName: req.body.lastName } : {}),
            ...(req.body.secondLastName !== undefined ? { secondLastName: req.body.secondLastName || null } : {}),
            ...(req.body.idType !== undefined ? { idType: req.body.idType } : {}),
            ...(req.body.idNumber !== undefined ? { idNumber: req.body.idNumber } : {}),
            ...(req.body.birthDate !== undefined ? { birthDate: req.body.birthDate ? new Date(req.body.birthDate) : null } : {}),
            ...(req.body.gender !== undefined ? { gender: req.body.gender || null } : {}),
          },
        });
      }

      const employeeRole = before.roles.find((role) => role.roleDefinition?.code !== "CUSTOMER");
      if (employeeRole) {
        const nextRoleCode = req.body.roleCode || employeeRole.roleDefinition?.code;
        const nextRole = await tx.roleDefinition.findUnique({ where: { code: nextRoleCode } });

        await tx.partyRole.update({
          where: { id: employeeRole.id },
          data: {
            ...(nextRole ? { roleDefinitionId: nextRole.id } : {}),
            ...(req.body.isActive !== undefined ? { isActive: Boolean(req.body.isActive) } : {}),
          },
        });

        if (employeeRole.employment) {
          await tx.employmentContract.update({
            where: { partyRoleId: employeeRole.id },
            data: {
              ...(req.body.jobTitle !== undefined ? { jobTitle: req.body.jobTitle || employeeRole.employment.jobTitle } : {}),
              ...(req.body.department !== undefined ? { department: req.body.department || null } : {}),
              ...(req.body.assignedRegisters !== undefined ? { assignedRegisters: Array.isArray(req.body.assignedRegisters) ? req.body.assignedRegisters : [] } : {}),
              ...(req.body.startDate !== undefined ? { startDate: req.body.startDate ? new Date(req.body.startDate) : employeeRole.employment.startDate } : {}),
              ...(req.body.username !== undefined ? { username: req.body.username || null } : {}),
              ...(req.body.notes !== undefined ? { notes: req.body.notes || null } : {}),
            },
          });
        }
      }

      return tx.party.findUnique({
        where: { id: req.params.id },
        include: { person: true, organization: true, auth: true, roles: { include: { roleDefinition: true, employment: true } } },
      });
    });

    await logAudit({
      ...auditBase,
      action: "PARTY_UPDATED",
      outcome: "SUCCESS",
      entityType: "Party",
      entityId: updated.id,
      dataBefore: sanitizeParty(before),
      dataAfter: {
        ...sanitizeParty(updated),
        roles: buildRoleSet(updated),
      },
    });

    res.status(200).json({
      success: true,
      data: {
        ...sanitizeParty(updated),
        roles: buildRoleSet(updated),
        lastLoginAt: updated.auth?.lastLoginAt || null,
      },
    });
  } catch (error) {
    next(error);
  }
}

async function toggleUserStatus(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const before = await prisma.party.findUnique({ where: { id: req.params.id } });
    if (!before) {
      throw new AppError("ORD_002");
    }

    const nextStatus = before.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    const updated = await prisma.party.update({
      where: { id: req.params.id },
      data: { status: nextStatus },
    });

    await logAudit({
      ...auditBase,
      action: "PARTY_UPDATED",
      outcome: "SUCCESS",
      entityType: "Party",
      entityId: updated.id,
      dataBefore: { status: before.status },
      dataAfter: { status: updated.status },
    });

    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
}

async function resetUserPassword(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const party = await prisma.party.findUnique({
      where: { id: req.params.id },
      include: { auth: true, roles: { include: { customerProfile: true, roleDefinition: true } } },
    });

    if (!party || !party.auth) {
      throw new AppError("ORD_002");
    }

    const tempPassword = generateTempPassword();
    const passwordHash = await bcrypt.hash(tempPassword, 12);

    await prisma.partyAuth.update({
      where: { partyId: party.id },
      data: {
        passwordHash,
        requiresPasswordChange: true,
        failedAttempts: 0,
        lockedUntil: null,
      },
    });

    await notificationService.notify(party, "passwordReset", { party, tempPassword }).catch(() => null);

    await logAudit({
      ...auditBase,
      action: "AUTH_PASSWORD_RESET",
      outcome: "SUCCESS",
      entityType: "PartyAuth",
      entityId: party.auth.id,
      metadata: { partyId: party.id },
    });

    res.status(200).json({ success: true, tempPassword });
  } catch (error) {
    next(error);
  }
}

async function getRoles(req, res, next) {
  try {
    const data = await prisma.roleDefinition.findMany({
      include: {
        permissions: { include: { permission: true } },
      },
      orderBy: { code: "asc" },
    });

    res.status(200).json({ data, total: data.length });
  } catch (error) {
    next(error);
  }
}

async function createRole(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const created = await prisma.roleDefinition.create({
      data: {
        code: req.body.code,
        name: req.body.name,
        description: req.body.description || null,
        isSystem: req.body.isSystem !== undefined ? Boolean(req.body.isSystem) : false,
      },
    });

    await logAudit({
      ...auditBase,
      action: "ROLE_ASSIGNED",
      outcome: "SUCCESS",
      entityType: "RoleDefinition",
      entityId: created.id,
      dataAfter: created,
    });

    res.status(201).json({ success: true, data: created });
  } catch (error) {
    next(error);
  }
}

async function updateRolePermissions(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const role = await prisma.roleDefinition.findUnique({
      where: { id: req.params.id },
      include: { permissions: true },
    });

    if (!role) {
      throw new AppError("ORD_002");
    }

    const permissionIds = Array.isArray(req.body.permissionIds) ? req.body.permissionIds : [];

    await prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      if (permissionIds.length) {
        await tx.rolePermission.createMany({
          data: permissionIds.map((permissionId) => ({ roleId: role.id, permissionId })),
          skipDuplicates: true,
        });
      }
    });

    await logAudit({
      ...auditBase,
      action: "SETTINGS_CHANGED",
      outcome: "SUCCESS",
      entityType: "RoleDefinition",
      entityId: role.id,
      dataBefore: { permissionIds: role.permissions.map((item) => item.permissionId) },
      dataAfter: { permissionIds },
    });

    res.status(200).json({ success: true, data: { roleId: role.id, permissionIds } });
  } catch (error) {
    next(error);
  }
}

async function getCustomers(req, res, next) {
  try {
    const data = await prisma.party.findMany({
      where: {
        roles: {
          some: {
            roleDefinition: {
              code: "CUSTOMER",
            },
          },
        },
      },
      include: {
        person: true,
        organization: true,
        orders: { orderBy: { createdAt: "desc" }, take: 10 },
        roles: {
          include: {
            roleDefinition: true,
            customerProfile: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({
      data: data.map((party) => {
        const sanitized = sanitizeParty(party);
        const profile = (party.roles || []).find((r) => r.roleDefinition?.code === "CUSTOMER")?.customerProfile;
        return {
          ...sanitized,
          person: sanitized.person ? { ...sanitized.person, idNumber: party.person?.idNumber || null } : null,
          totalOrders: profile?.totalOrders ?? party.orders.length,
          totalSpent: Number(profile?.totalSpent ?? party.orders.filter((o) => o.status === "PAID").reduce((sum, o) => sum + Number(o.total || 0), 0)),
          roles: buildRoleSet(party),
        };
      }),
      total: data.length,
    });
  } catch (error) {
    next(error);
  }
}

async function deleteCustomerData(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const party = await prisma.party.findUnique({
      where: { id: req.params.id },
      include: { person: true, organization: true },
    });

    if (!party) {
      throw new AppError("ORD_002");
    }

    await prisma.$transaction(async (tx) => {
      await tx.party.update({
        where: { id: party.id },
        data: {
          displayName: `ANON-${party.id.slice(0, 8)}`,
          email: null,
          phone: null,
          address: null,
          city: null,
          province: null,
          phoneIsWhatsapp: false,
          notifyByEmail: false,
          notifyByWhatsapp: false,
          notifyBySms: false,
          status: "ANONYMIZED",
        },
      });

      if (party.person) {
        await tx.naturalPerson.update({
          where: { partyId: party.id },
          data: {
            firstName: "ANONIMIZADO",
            middleName: null,
            lastName: "CLIENTE",
            secondLastName: null,
            idNumber: `ANON-${party.id.slice(0, 12)}`,
            birthDate: null,
            gender: null,
            phoneSecondary: null,
          },
        });
      }

      if (party.organization) {
        await tx.legalEntity.update({
          where: { partyId: party.id },
          data: {
            legalName: `ANON-${party.id.slice(0, 8)}`,
            tradeName: null,
            website: null,
            logoUrl: null,
            fiscalAddress: null,
            fiscalCity: null,
          },
        });
      }
    });

    await logAudit({
      ...auditBase,
      action: "PARTY_DELETED",
      outcome: "SUCCESS",
      entityType: "Party",
      entityId: party.id,
      dataBefore: sanitizeParty(party),
      dataAfter: { status: "ANONYMIZED" },
    });

    res.status(200).json({ success: true, message: "Datos personales anonimizados." });
  } catch (error) {
    next(error);
  }
}

async function getAuditLog(req, res, next) {
  try {
    const where = {
      ...(req.query.partyEmail ? { partyEmail: { contains: req.query.partyEmail, mode: "insensitive" } } : {}),
      ...(req.query.action ? { action: req.query.action } : {}),
      ...(req.query.outcome ? { outcome: req.query.outcome } : {}),
      ...(req.query.entityType ? { entityType: req.query.entityType } : {}),
      ...(req.query.entityId ? { entityId: req.query.entityId } : {}),
      ...(req.query.errorCode ? { errorCode: req.query.errorCode } : {}),
    };

    if (req.query.dateFrom || req.query.dateTo) {
      where.createdAt = {};
      if (req.query.dateFrom) where.createdAt.gte = new Date(req.query.dateFrom);
      if (req.query.dateTo) where.createdAt.lte = new Date(req.query.dateTo);
    }

    const data = await prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: Math.min(Number(req.query.limit || 100), 500),
    });

    res.status(200).json({ data, total: data.length });
  } catch (error) {
    next(error);
  }
}

async function getSystemLog(req, res, next) {
  try {
    const where = {
      ...(req.query.level ? { level: req.query.level } : {}),
      ...(req.query.service ? { service: req.query.service } : {}),
      ...(req.query.requestId ? { requestId: req.query.requestId } : {}),
    };

    const data = await prisma.systemLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: Math.min(Number(req.query.limit || 100), 500),
    });

    res.status(200).json({ data, total: data.length });
  } catch (error) {
    next(error);
  }
}

async function getErrorCatalog(req, res, next) {
  try {
    const data = await prisma.errorCatalog.findMany({ orderBy: [{ module: "asc" }, { code: "asc" }] });
    res.status(200).json({ data, total: data.length });
  } catch (error) {
    next(error);
  }
}

async function updateErrorCatalog(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const before = await prisma.errorCatalog.findUnique({ where: { id: req.params.id } });
    if (!before) {
      throw new AppError("ORD_002");
    }

    const updated = await prisma.errorCatalog.update({
      where: { id: req.params.id },
      data: {
        ...(req.body.userMessage !== undefined ? { userMessage: req.body.userMessage } : {}),
        ...(req.body.userAction !== undefined ? { userAction: req.body.userAction } : {}),
        updatedBy: req.party.id,
      },
    });

    await logAudit({
      ...auditBase,
      action: "SETTINGS_CHANGED",
      outcome: "SUCCESS",
      entityType: "ErrorCatalog",
      entityId: updated.id,
      dataBefore: { userMessage: before.userMessage, userAction: before.userAction },
      dataAfter: { userMessage: updated.userMessage, userAction: updated.userAction },
    });

    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
}

async function getSettings(req, res, next) {
  try {
    const data = await prisma.systemSetting.findMany({ orderBy: [{ group: "asc" }, { key: "asc" }] });
    res.status(200).json({ data, total: data.length });
  } catch (error) {
    next(error);
  }
}

async function updateSettings(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const updates = Array.isArray(req.body) ? req.body : req.body.settings;
    if (!Array.isArray(updates) || !updates.length) {
      throw new AppError("No se enviaron settings para actualizar", 400);
    }

    const keys = updates.map((item) => item.key);
    const before = await prisma.systemSetting.findMany({ where: { key: { in: keys } } });

    await prisma.$transaction(async (tx) => {
      for (const item of updates) {
        await tx.systemSetting.updateMany({
          where: { key: item.key },
          data: {
            value: item.value,
            updatedById: req.party.id,
          },
        });
      }
    });

    const after = await prisma.systemSetting.findMany({ where: { key: { in: keys } } });

    await logAudit({
      ...auditBase,
      action: "SETTINGS_CHANGED",
      outcome: "SUCCESS",
      entityType: "SystemSetting",
      metadata: { keys },
      dataBefore: before,
      dataAfter: after,
    });

    res.status(200).json({ success: true, data: after });
  } catch (error) {
    next(error);
  }
}

async function uploadAsset(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    if (!req.file) {
      throw new AppError("Archivo requerido", 400);
    }

    const url = `/uploads/${req.file.filename}`;

    await logAudit({
      ...auditBase,
      action: "SETTINGS_CHANGED",
      outcome: "SUCCESS",
      entityType: "Upload",
      metadata: {
        filename: req.file.filename,
        mimeType: req.file.mimetype,
        size: req.file.size,
      },
    });

    res.status(201).json({ url });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  imageUpload,
  getAdminDashboard,
  getUsers,
  getUserById,
  createUser,
  updateUser,
  toggleUserStatus,
  resetUserPassword,
  getRoles,
  createRole,
  updateRolePermissions,
  getCustomers,
  deleteCustomerData,
  getAuditLog,
  getSystemLog,
  getErrorCatalog,
  updateErrorCatalog,
  getSettings,
  updateSettings,
  uploadAsset,
};





