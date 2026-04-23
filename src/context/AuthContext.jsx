import { useEffect, useMemo, useState } from "react";
import { api, dedupedAuthRefresh } from "../services/api.js";
import { getApiErrorMessage } from "../utils/apiError.js";
import { AuthContext } from "./AuthContextBase.js";

const LS_USER = "hb_user";

export function AuthProvider({ children }) {
  /** Canonical user comes from cookie session via refresh — not trusted from localStorage alone (avoids role/cookie mismatch). */
  const [user, setUser] = useState(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user) localStorage.setItem(LS_USER, JSON.stringify(user));
    else localStorage.removeItem(LS_USER);
  }, [user]);

  // Always reconcile with server so access cookie + role match what we render (fixes 403 on patient routes).
  // Use the same deduped refresh promise as api.js so bootstrap + 401 retries cannot spam /auth/refresh.
  useEffect(() => {
    let alive = true;
    dedupedAuthRefresh()
      .then((res) => {
        if (!alive) return;
        const data = res?.data;
        if (data?.user) setUser(data.user);
        else setUser(null);
      })
      .catch(() => {
        if (!alive) return;
        setUser(null);
      })
      .finally(() => {
        if (alive) setSessionReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const login = async ({ email, password }) => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.post("/auth/login", { email, password });
      if (data?.mfaRequired) {
        return { mfaRequired: true, mfaToken: data.mfaToken, user: data.user };
      }
      setUser(data.user);
      return data.user;
    } catch (e) {
      const msg = e?.response?.data?.message || "Login failed";
      setError(msg);
      throw new Error(msg);
    } finally {
      setLoading(false);
    }
  };

  const verifyMfa = async ({ mfaToken, otp }) => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.post("/auth/mfa/verify", { mfaToken, otp });
      setUser(data.user);
      return data.user;
    } catch (e) {
      const msg = getApiErrorMessage(e, "OTP verification failed");
      setError(msg);
      throw new Error(msg);
    } finally {
      setLoading(false);
    }
  };

  const register = async (payload) => {
    const { name, email, password, role, doctorProfile, patientProfile } = payload ?? {};
    setLoading(true);
    setError("");
    try {
      const { data } = await api.post("/auth/signup", {
        name,
        email,
        password,
        role,
        ...(doctorProfile && typeof doctorProfile === "object" ? { doctorProfile } : {}),
        ...(patientProfile && typeof patientProfile === "object" ? { patientProfile } : {}),
      });
      setUser(data.user);
      return data.user;
    } catch (e) {
      const msg = getApiErrorMessage(e, "Registration failed");
      setError(msg);
      throw new Error(msg);
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      // revoke refresh token + clear cookie (best-effort)
      await api.post("/auth/logout");
    } catch {
      // ignore; client-side cleanup still logs user out
    }
    setUser(null);
    setError("");
  };

  const updateUser = (patch) => {
    setUser((u) => {
      if (!u) return u;
      return { ...u, ...(patch ?? {}) };
    });
  };

  const value = useMemo(
    () => ({ user, sessionReady, loading, error, login, verifyMfa, register, logout, updateUser }),
    [user, sessionReady, loading, error],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
