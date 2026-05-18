import { useEffect, useRef } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { Loader } from "./Loader.jsx";
import { useAuth } from "../context/useAuth.js";
import { redirectToNextjsLogin } from "../utils/nextjsAuth.js";

export function ProtectedRoute({ roles }) {
  const { user, sessionReady } = useAuth();
  const redirected = useRef(false);

  useEffect(() => {
    if (!sessionReady || user) return;
    if (redirected.current) return;
    redirected.current = true;
    redirectToNextjsLogin(window.location.href);
  }, [sessionReady, user]);

  if (!sessionReady) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center px-4">
        <Loader label="Checking session…" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center px-4">
        <Loader label="Redirecting to sign in…" />
      </div>
    );
  }

  if (Array.isArray(roles) && roles.length > 0 && !roles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}
