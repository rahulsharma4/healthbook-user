import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Loader } from "./Loader.jsx";
import { useAuth } from "../context/useAuth.js";

export function ProtectedRoute({ roles }) {
  const { user, sessionReady } = useAuth();
  const location = useLocation();

  if (!sessionReady) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center px-4">
        <Loader label="Checking session…" />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  if (Array.isArray(roles) && roles.length > 0 && !roles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

