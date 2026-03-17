import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";

import apiClient from "../lib/api";
import {
  clearSession,
  getParty,
  getPermissions,
  getRedirectTo,
  getRefreshToken,
  getRoles,
  getToken,
  setSession,
} from "../lib/auth";
import { AuthContext } from "./authContextObject";

function buildStateFromStorage() {
  return {
    party: getParty(),
    roles: getRoles(),
    permissions: getPermissions(),
    redirectTo: getRedirectTo(),
    requiresPasswordChange: false,
  };
}

function extractAuthPayload(payload = {}) {
  return {
    party: payload.party || null,
    roles: payload.roles || [],
    permissions: payload.permissions || [],
    accessToken: payload.accessToken || null,
    refreshToken: payload.refreshToken || null,
    redirectTo: payload.redirectTo || null,
    requiresPasswordChange: Boolean(payload.requiresPasswordChange),
  };
}

export function AuthProvider({ children }) {
  const [session, setSessionState] = useState(() => buildStateFromStorage());
  const [loading, setLoading] = useState(() => Boolean(getToken()));

  useEffect(() => {
    async function bootstrapSession() {
      const token = getToken();

      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const response = await apiClient.get("/auth/me");
        const payload = extractAuthPayload(response.data || response);

        setSession({
          accessToken: token,
          refreshToken: getRefreshToken(),
          party: payload.party,
          roles: payload.roles,
          permissions: payload.permissions,
          redirectTo: payload.redirectTo,
        });

        setSessionState(payload);
      } catch (error) {
        clearSession();
        setSessionState(buildStateFromStorage());
      } finally {
        setLoading(false);
      }
    }

    bootstrapSession();
  }, []);

  const value = useMemo(() => {
    const party = session.party;
    const roles = session.roles || [];
    const permissions = session.permissions || [];

    async function login(emailOrPayload, maybePassword) {
      const payload =
        typeof emailOrPayload === "string"
          ? { email: emailOrPayload, password: maybePassword }
          : emailOrPayload;

      const response = await apiClient.post("/auth/login", payload);
      const nextSession = extractAuthPayload(response.data || response);

      setSession({
        accessToken: nextSession.accessToken,
        refreshToken: nextSession.refreshToken,
        party: nextSession.party,
        roles: nextSession.roles,
        permissions: nextSession.permissions,
        redirectTo: nextSession.redirectTo,
      });

      setSessionState(nextSession);
      toast.success("Sesion iniciada correctamente");
      return nextSession;
    }

    async function register(payload) {
      const response = await apiClient.post("/auth/register", payload);
      const nextSession = extractAuthPayload(response.data || response);

      setSession({
        accessToken: nextSession.accessToken,
        refreshToken: nextSession.refreshToken,
        party: nextSession.party,
        roles: nextSession.roles,
        permissions: nextSession.permissions,
        redirectTo: nextSession.redirectTo,
      });

      setSessionState(nextSession);
      toast.success("Cuenta creada correctamente");
      return nextSession;
    }

    async function logout() {
      try {
        const refreshToken = getRefreshToken();

        if (refreshToken) {
          await apiClient.post("/auth/logout", { refreshToken });
        }
      } catch (error) {
        // No bloquea el cierre de sesion local.
      } finally {
        clearSession();
        setSessionState(buildStateFromStorage());
        toast.success("Sesion cerrada");
      }
    }

    return {
      party,
      user: party,
      roles,
      permissions,
      loading,
      myOrders: [],
      redirectTo: session.redirectTo,
      requiresPasswordChange: session.requiresPasswordChange,
      isAuthenticated: Boolean(getToken() && party),
      login,
      register,
      logout,
      hasPermission: (code) => permissions.includes(code),
      hasRole: (code) => {
        if (Array.isArray(code)) {
          return code.some((role) => roles.includes(role));
        }

        return roles.includes(code);
      },
    };
  }, [loading, session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
