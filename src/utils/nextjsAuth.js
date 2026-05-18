/** Base URL of the Next.js app (sign-in lives there). No trailing slash. */
export function getNextjsAppOrigin() {
  const raw = import.meta.env.VITE_NEXTJS_APP_URL;
  if (typeof raw === "string" && raw.trim()) return raw.trim().replace(/\/+$/, "");
  return "http://localhost:3000";
}

export function getNextjsLoginUrl() {
  return `${getNextjsAppOrigin()}/login`;
}

/**
 * @param {string} [returnUrl] full URL or path to return to after sign-in (stored as `from` on Next.js login).
 */
export function redirectToNextjsLogin(returnUrl) {
  if (typeof window === "undefined") return;
  const url = new URL(getNextjsLoginUrl());
  const ret = returnUrl != null && String(returnUrl).trim() ? String(returnUrl).trim() : "";
  if (ret) url.searchParams.set("from", ret);
  window.location.replace(url.toString());
}

/** After session refresh fails on 401 — Next.js login shows the expiry message. */
export function redirectSessionExpiredToNextjs() {
  if (typeof window === "undefined") return;
  const url = new URL(getNextjsLoginUrl());
  url.searchParams.set("session", "expired");
  url.searchParams.set("from", window.location.href);
  window.location.replace(url.toString());
}
