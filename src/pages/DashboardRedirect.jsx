import { Navigate } from "react-router-dom";
import { Loader } from "../components/Loader.jsx";
import { useAuth } from "../context/useAuth.js";

export default function DashboardRedirect() {
  const { user, sessionReady } = useAuth();
  if (!sessionReady) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center px-4">
        <Loader label="Checking session…" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "doctor") return <Navigate to="/doctor/dashboard" replace />;
  return <Navigate to="/patient/dashboard" replace />;
}

