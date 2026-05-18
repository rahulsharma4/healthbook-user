import { useEffect, useRef } from "react";
import { Navigate } from "react-router-dom";
import { Loader } from "../components/Loader.jsx";
import { PageContainer } from "../components/PageContainer.jsx";
import { useAuth } from "../context/useAuth.js";
import { redirectToNextjsLogin } from "../utils/nextjsAuth.js";

export default function DashboardRedirect() {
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
      <PageContainer className="px-4 py-16 sm:px-6">
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader label="Checking session…" />
        </div>
      </PageContainer>
    );
  }

  if (!user) {
    return (
      <PageContainer className="px-4 py-16 sm:px-6">
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader label="Redirecting to sign in…" />
        </div>
      </PageContainer>
    );
  }

  if (user.role === "doctor") return <Navigate to="/doctor/stats" replace />;
  return <Navigate to="/patient/home" replace />;
}
