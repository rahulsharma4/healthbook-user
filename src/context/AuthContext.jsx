import { useEffect, useMemo, useState } from "react";
import { api, dedupedAuthRefresh } from "../services/api.js";
import { AuthContext } from "./AuthContextBase.js";

const LS_USER = "hb_user";

export function AuthProvider({ children }) {
  /** Canonical user comes from cookie session via refresh — not trusted from localStorage alone (avoids role/cookie mismatch). */
  const [user, setUser] = useState(null);
  const [sessionReady, setSessionReady] = useState(false);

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

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // ignore; client-side cleanup still logs user out
    }
    setUser(null);
  };

  const updateUser = (patch) => {
    setUser((u) => {
      if (!u) return u;
      return { ...u, ...(patch ?? {}) };
    });
  };

  const value = useMemo(
    () => ({ user, sessionReady, logout, updateUser }),
    [user, sessionReady],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
