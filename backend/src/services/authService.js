const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const prisma = require("../config/prisma");
const { AppError } = require("../utils/errors");
const { createAuthTokens, sanitizeUser } = require("../utils/helpers");

async function registerUser({ email, name, password, phone }) {
  const existingUser = await prisma.user.findUnique({ where: { email } });

  if (existingUser) {
    throw new AppError("Ya existe una cuenta registrada con ese correo", 409);
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: {
      email,
      name,
      password: hashedPassword,
      phone: phone || null,
    },
  });

  return {
    user: sanitizeUser(user),
    tokens: createAuthTokens(user),
  };
}

async function loginUser({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    throw new AppError("Credenciales invalidas", 401);
  }

  if (!user.isActive) {
    throw new AppError("Tu cuenta esta desactivada", 403);
  }

  const isPasswordValid = await bcrypt.compare(password, user.password);
  if (!isPasswordValid) {
    throw new AppError("Credenciales invalidas", 401);
  }

  const tokens = createAuthTokens(user);
  const requiresPasswordChange =
    user.role === "SUPER_ADMIN" &&
    user.email === (process.env.DEFAULT_ADMIN_EMAIL || "admin@tudominio.com") &&
    password === (process.env.DEFAULT_ADMIN_PASSWORD || "CambiarAhora123!");

  return {
    user: sanitizeUser(user),
    tokens,
    requiresPasswordChange,
  };
}

async function refreshSession(refreshToken) {
  try {
    const payload = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });

    if (!user || !user.isActive) {
      throw new AppError("Sesion no valida", 401);
    }

    return {
      user: sanitizeUser(user),
      tokens: createAuthTokens(user),
    };
  } catch (_error) {
    throw new AppError("refreshToken invalido o expirado", 401);
  }
}

async function lookupUserByEmail(email) {
  const user = await prisma.user.findFirst({
    where: {
      email: {
        equals: email,
        mode: "insensitive",
      },
    },
    select: {
      name: true,
      email: true,
      phone: true,
    },
  });

  return {
    exists: Boolean(user),
    user,
  };
}

module.exports = {
  loginUser,
  lookupUserByEmail,
  refreshSession,
  registerUser,
};

