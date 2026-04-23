import { Navigate, Route, Routes } from "react-router-dom";
import { SeoHead } from "./components/SeoHead.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";
import ForgotPasswordPage from "./pages/ForgotPasswordPage.jsx";
import ResetPasswordPage from "./pages/ResetPasswordPage.jsx";
import MfaVerifyPage from "./pages/MfaVerifyPage.jsx";
import DashboardRedirect from "./pages/DashboardRedirect.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";
import { ProtectedRoute } from "./components/ProtectedRoute.jsx";
import PatientDashboard from "./patient/PatientDashboard.jsx";
import DoctorDashboard from "./doctor/DoctorDashboard.jsx";
import DoctorPatientPage from "./doctor/DoctorPatientPage.jsx";

export default function App() {
  return (
    <>
      <SeoHead />
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />

        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/mfa" element={<MfaVerifyPage />} />

        <Route path="/dashboard" element={<DashboardRedirect />} />

        <Route element={<ProtectedRoute roles={["patient"]} />}>
          <Route path="/patient/dashboard" element={<PatientDashboard />} />
        </Route>

        <Route element={<ProtectedRoute roles={["doctor"]} />}>
          <Route path="/doctor/dashboard" element={<DoctorDashboard />} />
          <Route path="/doctor/patient/:id" element={<DoctorPatientPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
}
