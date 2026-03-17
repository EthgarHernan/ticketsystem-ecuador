import axios from "axios";

import { clearSession, getToken } from "./auth";

function createRequestId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return `req-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function normalizeApiError(error) {
  const payload = error?.response?.data?.error;

  if (payload) {
    return {
      code: payload.code || "ERROR",
      message: payload.message || "Ocurrio un error inesperado.",
      action: payload.action || null,
      retryable: Boolean(payload.retryable),
      requestId: payload.requestId || null,
      status: error?.response?.status || 500,
      raw: error,
    };
  }

  return {
    code: "NETWORK_ERROR",
    message: error?.message || "No se pudo completar la solicitud.",
    action: "Intenta nuevamente en unos minutos.",
    retryable: true,
    requestId: null,
    status: error?.response?.status || 500,
    raw: error,
  };
}

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api/v1",
  timeout: 30000,
});

apiClient.interceptors.request.use((config) => {
  const token = getToken();
  const nextConfig = { ...config };

  nextConfig.headers = nextConfig.headers || {};
  nextConfig.headers["x-request-id"] = createRequestId();

  if (token) {
    nextConfig.headers.Authorization = `Bearer ${token}`;
  }

  return nextConfig;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401) {
      clearSession();

      if (typeof window !== "undefined" && window.location.pathname !== "/login") {
        window.location.assign("/login");
      }
    }

    return Promise.reject(normalizeApiError(error));
  },
);

export function get(url, params, config = {}) {
  return apiClient.get(url, { ...config, params }).then((response) => response.data);
}

export function post(url, data, config = {}) {
  return apiClient.post(url, data, config).then((response) => response.data);
}

export function put(url, data, config = {}) {
  return apiClient.put(url, data, config).then((response) => response.data);
}

export function del(url, config = {}) {
  return apiClient.delete(url, config).then((response) => response.data);
}

export function postForm(url, formData, config = {}) {
  return apiClient
    .post(url, formData, {
      ...config,
      headers: {
        ...(config.headers || {}),
        "Content-Type": "multipart/form-data",
      },
    })
    .then((response) => response.data);
}

export { normalizeApiError };

export default apiClient;
