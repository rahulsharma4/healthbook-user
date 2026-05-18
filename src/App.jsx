import { Navigate, Route, Routes } from "react-router-dom";
import { lazy, Suspense } from "react";
import { SeoHead } from "./components/SeoHead.jsx";
import ForgotPasswordPage from "./pages/ForgotPasswordPage.jsx";
import ResetPasswordPage from "./pages/ResetPasswordPage.jsx";
import MfaVerifyPage from "./pages/MfaVerifyPage.jsx";
import DashboardRedirect from "./pages/DashboardRedirect.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";
import { ProtectedRoute } from "./components/ProtectedRoute.jsx";
import { AppShellLayout } from "./components/AppShellLayout.jsx";
import SharedReportsPage from "./pages/SharedReportsPage.jsx";
import { Loader } from "./components/Loader.jsx";
import OnboardingPage from "./pages/OnboardingPage.jsx";
import NotificationPreferencesPage from "./pages/NotificationPreferencesPage.jsx";

const PatientDashboard = lazy(() => import("./patient/PatientDashboard.jsx"));
const DoctorDashboard = lazy(() => import("./doctor/DoctorDashboard.jsx"));
const DoctorPatientPage = lazy(() => import("./doctor/DoctorPatientPage.jsx"));
const MessagesPage = lazy(() => import("./pages/MessagesPage.jsx"));

function RoutedViews() {
  return (
    <div className="min-h-[40vh]">
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />

        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/mfa" element={<MfaVerifyPage />} />

        <Route path="/dashboard" element={<DashboardRedirect />} />

        {/* Public shared report pack viewer */}
        <Route path="/shared/reports/:token" element={<SharedReportsPage />} />

        {/* Authenticated workspace (single AppShell to preserve active-pill animation across all panels) */}
        <Route element={<ProtectedRoute roles={["patient", "doctor"]} />}>
          <Route element={<AppShellLayout />}>
            <Route path="/onboarding" element={<OnboardingPage />} />
            <Route path="/settings/notifications" element={<NotificationPreferencesPage />} />

            <Route element={<ProtectedRoute roles={["patient"]} />}>
              <Route path="/patient/messages" element={<Navigate to="/patient/messaging" replace />} />
              <Route path="/patient/*" element={<PatientDashboard />} />
            </Route>

            <Route element={<ProtectedRoute roles={["doctor"]} />}>
              <Route path="/doctor/patient/:id" element={<DoctorPatientPage />} />
              <Route path="/doctor/messages" element={<Navigate to="/doctor/messaging" replace />} />
              <Route path="/doctor/*" element={<DoctorDashboard />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </div>
  );
}

export default function App() {
  return (
    <>
      <SeoHead />
      <Suspense
        fallback={
          <div className="min-h-[60vh] flex items-center justify-center px-6">
            <Loader label="Loading..." />
          </div>
        }
      >
        <RoutedViews />
      </Suspense>
    </>
  );
}
