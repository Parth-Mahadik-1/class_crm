import axios from "axios";
import { getCookie } from "../utils/cookies";
import { getApiErrorCode } from "../utils/errors";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";

const MUTATING_METHODS = new Set(["post", "put", "patch", "delete"]);

let onUnauthorizedHandler: (() => void) | null = null;
let onPasswordChangeRequiredHandler: (() => void) | null = null;

export function registerAuthInterceptors(handlers: {
  onUnauthorized: () => void;
  onPasswordChangeRequired: () => void;
}) {
  onUnauthorizedHandler = handlers.onUnauthorized;
  onPasswordChangeRequiredHandler = handlers.onPasswordChangeRequired;
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use((config) => {
  const method = (config.method ?? "get").toLowerCase();
  if (MUTATING_METHODS.has(method)) {
    const csrfToken = getCookie("csrf_access_token");
    if (csrfToken) {
      config.headers.set("X-CSRF-TOKEN", csrfToken);
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url: string = error.config?.url ?? "";
    const code = getApiErrorCode(error);

    if (
      status === 401 &&
      !url.includes("/auth/login") &&
      !url.includes("/auth/me")
    ) {
      onUnauthorizedHandler?.();
    } else if (status === 403 && code === "PASSWORD_CHANGE_REQUIRED") {
      onPasswordChangeRequiredHandler?.();
    }

    return Promise.reject(error);
  }
);
