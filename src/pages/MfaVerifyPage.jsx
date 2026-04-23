import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AuthCard } from "../components/AuthCard.jsx";
import { TextInput } from "../components/TextInput.jsx";
import { Button } from "../components/Button.jsx";
import { Alert } from "../components/Alert.jsx";
import { useAuth } from "../context/useAuth.js";

function validateOtp(v) {
  const s = String(v ?? "").trim();
  if (!s) return "OTP is required";
  if (!/^\d{6}$/.test(s)) return "OTP must be 6 digits";
  return "";
}

export default function MfaVerifyPage() {
  const { verifyMfa, loading, error } = useAuth();
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const mfaToken = params.get("token") || location.state?.mfaToken || "";
  const role = location.state?.role || "";

  const [otp, setOtp] = useState("");
  const [touched, setTouched] = useState(false);
  const otpError = useMemo(() => validateOtp(otp), [otp]);
  const canSubmit = !otpError && mfaToken;

  const onSubmit = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (!canSubmit) return;
    try {
      const user = await verifyMfa({ mfaToken, otp });
      const next =
        location.state?.from || (user.role === "doctor" ? "/doctor/dashboard" : "/patient/dashboard");
      navigate(next, { replace: true });
    } catch {
      /* error shown via context */
    }
  };

  return (
    <AuthCard
      title="Verification code"
      subtitle="Check your email for a 6-digit code."
      footer={
        <p className="text-center text-sm text-slate-600">
          Didn&apos;t get a code? Try logging in again.{" "}
          <Link className="font-semibold text-indigo-600 hover:text-indigo-700" to="/login">
            Back to login
          </Link>
        </p>
      }
    >
      {!mfaToken ? (
        <Alert tone="error">Missing MFA token. Please login again.</Alert>
      ) : null}

      <form className="mt-4 space-y-4" onSubmit={onSubmit}>
        <TextInput
          label="6-digit OTP"
          name="otp"
          inputMode="numeric"
          value={otp}
          onChange={(e) => setOtp(e.target.value)}
          placeholder="123456"
          error={touched ? otpError : ""}
          disabled={loading}
        />

        {error ? (
          <Alert tone="error">{error}</Alert>
        ) : null}

        <Button type="submit" loading={loading} disabled={!canSubmit}>
          Verify and continue{role ? ` (${role})` : ""}
        </Button>
      </form>
    </AuthCard>
  );
}

