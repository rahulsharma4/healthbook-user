import { useMemo, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { AuthCard } from "../components/AuthCard.jsx";
import { TextInput } from "../components/TextInput.jsx";
import { Button } from "../components/Button.jsx";
import { Alert } from "../components/Alert.jsx";
import { api } from "../services/api.js";
import { getApiErrorMessage } from "../utils/apiError.js";
import { getNextjsLoginUrl, redirectToNextjsLogin } from "../utils/nextjsAuth.js";

function validateOtp(v) {
  const s = String(v ?? "").trim();
  if (!s) return "OTP is required";
  if (!/^\d{6}$/.test(s)) return "OTP must be 6 digits";
  return "";
}

export default function MfaVerifyPage() {
  const [params] = useSearchParams();
  const location = useLocation();

  const mfaToken = params.get("token") || location.state?.mfaToken || "";
  const role = location.state?.role || "";

  const [otp, setOtp] = useState("");
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const otpError = useMemo(() => validateOtp(otp), [otp]);
  const canSubmit = !otpError && mfaToken;

  const onSubmit = async (e) => {
    e.preventDefault();
    setTouched(true);
    setError("");
    if (!canSubmit) return;
    setLoading(true);
    try {
      const { data } = await api.post("/auth/mfa/verify", { mfaToken, otp });
      const user = data?.user;
      if (!user) {
        setError("Verification succeeded but your session is incomplete. Please sign in again.");
        return;
      }
      const next = location.state?.from || (user.role === "doctor" ? "/doctor/stats" : "/patient/home");
      window.location.replace(next);
    } catch (err) {
      setError(getApiErrorMessage(err, "OTP verification failed"));
    } finally {
      setLoading(false);
    }
  };

  const loginHref = getNextjsLoginUrl();

  return (
    <AuthCard
      title="Verification code"
      subtitle="Enter the 6-digit code we sent to your email to continue."
      footer={
        <p className="text-center text-sm text-slate-600">
          Didn&apos;t get a code? Check spam/junk, or sign in again.{" "}
          <a className="font-semibold text-indigo-600 hover:text-indigo-700" href={loginHref}>
            Back to sign in
          </a>
        </p>
      }
    >
      {!mfaToken ? (
        <Alert tone="error">
          Missing MFA token.{" "}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => redirectToNextjsLogin()}
          >
            Sign in
          </button>
        </Alert>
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
          helperText="Codes expire quickly. If it expires, sign in again to get a new one."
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
