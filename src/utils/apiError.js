/**
 * Normalizes axios/network errors into a single user-facing string.
 * @param {unknown} error
 * @param {string} [fallback]
 */
export function getApiErrorMessage(error, fallback = "Something went wrong") {
  if (error == null) return fallback;

  const data = error.response?.data;
  if (data != null) {
    const m = data.message;
    if (Array.isArray(m)) {
      const joined = m.map(String).filter(Boolean).join(" ").trim();
      if (joined) return joined;
    }
    if (typeof m === "string" && m.trim()) return m.trim();
    if (typeof data.error === "string" && data.error.trim()) return data.error.trim();
  }

  const status = error.response?.status;
  if (status === 401) return "Session expired or not authorized. Please sign in again.";
  if (status === 403) return "You don't have permission to do that.";
  if (status === 404) return "Not found.";
  if (status === 409) {
    const m409 = error.response?.data?.message;
    return typeof m409 === "string" && m409.trim() ? m409.trim() : "This action conflicts with existing data.";
  }
  if (status >= 500) return "Server error. Please try again later.";

  const code = error.code;
  if (code === "ERR_NETWORK" || error.message === "Network Error") {
    return "Cannot reach the server. Check that the API is running and your connection.";
  }
  if (code === "ECONNABORTED") return "Request timed out. Try again.";

  if (!error.response && typeof error.message === "string") {
    const msg = error.message;
    if (/Network Error/i.test(msg)) {
      return "Cannot reach the server. Check that the API is running and CORS settings.";
    }
    if (/Failed to fetch|Load failed|CORS/i.test(msg)) {
      return "Cannot reach the server (network or CORS). Ensure the API is running and allows this app.";
    }
  }

  if (typeof error.message === "string" && error.message.trim()) return error.message.trim();

  return fallback;
}

export const parseApiError = getApiErrorMessage;
