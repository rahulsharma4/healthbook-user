import axios from "axios";
import { getApiErrorMessage } from "../utils/apiError.js";

const BASE_URL = import.meta.env.VITE_API_BASE_URL;

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  withCredentials: true,
});

/** Single in-flight refresh for axios interceptor + AuthContext bootstrap (prevents refresh storms). */
let refreshPromise = null;

export function dedupedAuthRefresh() {
  refreshPromise ??= api.post("/auth/refresh").finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

function joinUrl(base, path) {
  const b = String(base || "").replace(/\/$/, "");
  const p = String(path || "");
  if (!p) return b;
  if (/^https?:\/\//i.test(p)) return p;
  return `${b}${p.startsWith("/") ? "" : "/"}${p}`;
}

/** Match auth routes whether axios stores a relative path, full URL, or combined baseURL + url. */
function isAuthEndpoint(config) {
  const full = joinUrl(config?.baseURL, config?.url);
  const hay = `${full} ${String(config?.url ?? "")}`;
  return (
    hay.includes("/auth/login") ||
    hay.includes("/auth/signup") ||
    hay.includes("/auth/refresh") ||
    hay.includes("/auth/logout") ||
    hay.includes("/auth/mfa/verify") ||
    hay.includes("/auth/forgot-password") ||
    hay.includes("/auth/reset-password")
  );
}

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    error.userMessage = getApiErrorMessage(error);
    const original = error.config;
    // Don't attempt refresh for auth endpoints themselves (prevents loops on /auth/refresh).
    if (error?.response?.status === 401 && original && !original._retry && !isAuthEndpoint(original)) {
      original._retry = true;
      try {
        await dedupedAuthRefresh();
        return api(original);
      } catch (e2) {
        return Promise.reject(e2);
      }
    }
    return Promise.reject(error);
  },
);

