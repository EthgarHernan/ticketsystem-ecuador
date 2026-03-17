const STORAGE_KEYS = {
  accessToken: "accessToken",
  refreshToken: "refreshToken",
  party: "party",
  roles: "roles",
  permissions: "permissions",
  redirectTo: "redirectTo",
};

function readJson(key, fallback = null) {
  const value = localStorage.getItem(key);

  if (!value) {
    return fallback;
  }

  try {
    return JSON.parse(value);
  } catch (error) {
    return fallback;
  }
}

export function getToken() {
  return localStorage.getItem(STORAGE_KEYS.accessToken);
}

export function getRefreshToken() {
  return localStorage.getItem(STORAGE_KEYS.refreshToken);
}

export function getParty() {
  return readJson(STORAGE_KEYS.party, null);
}

export function getRoles() {
  return readJson(STORAGE_KEYS.roles, []);
}

export function getPermissions() {
  return readJson(STORAGE_KEYS.permissions, []);
}

export function getRedirectTo() {
  return localStorage.getItem(STORAGE_KEYS.redirectTo) || null;
}

export function setSession(data = {}) {
  if (data.accessToken) {
    localStorage.setItem(STORAGE_KEYS.accessToken, data.accessToken);
  }

  if (data.refreshToken) {
    localStorage.setItem(STORAGE_KEYS.refreshToken, data.refreshToken);
  }

  localStorage.setItem(STORAGE_KEYS.party, JSON.stringify(data.party || null));
  localStorage.setItem(STORAGE_KEYS.roles, JSON.stringify(data.roles || []));
  localStorage.setItem(STORAGE_KEYS.permissions, JSON.stringify(data.permissions || []));

  if (data.redirectTo) {
    localStorage.setItem(STORAGE_KEYS.redirectTo, data.redirectTo);
  } else {
    localStorage.removeItem(STORAGE_KEYS.redirectTo);
  }
}

export function clearSession() {
  Object.values(STORAGE_KEYS).forEach((key) => localStorage.removeItem(key));
}

export function hasPermission(code) {
  return getPermissions().includes(code);
}

export function hasRole(code) {
  return getRoles().includes(code);
}

export function isAuthenticated() {
  return Boolean(getToken());
}

export { STORAGE_KEYS };
