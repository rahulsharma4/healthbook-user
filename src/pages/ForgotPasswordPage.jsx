import { useMemo, useState } from "react";
import { AuthCard } from "../components/AuthCard.jsx";
import { TextInput } from "../components/TextInput.jsx";
import { Button } from "../components/Button.jsx";
import { Alert } from "../components/Alert.jsx";
import { api } from "../services/api.js";
import { getApiErrorMessage } from "../utils/apiError.js";
import { validateEmail } from "../utils/validation.js";
import { getNextjsLoginUrl } from "../utils/nextjsAuth.js";

export default function ForgotPasswordPage() {
  const signInHref = getNextjsLoginUrl();
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [ok, setOk] = useState("");
  const [error, setError] = useState("");

  const emailError = useMemo(() => validateEmail(email), [email]);
  const canSubmit = !emailError;

  const onSubmit = async (e) => {
    e.preventDefault();
    setTouched(true);
    setOk("");
    setError("");
    if (!canSubmit) return;

    setLoading(true);
    try {
      await api.post("/auth/forgot-password", { email });
      setOk("If this email is registered, we sent a reset link. Check your inbox (and spam/junk folder).");
    } catch (err) {
      setError(getApiErrorMessage(err, "Request failed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCard
      title="Forgot password"
      subtitle="Enter your account email and we’ll send a password reset link."
      footer={
        <p className="text-center text-sm text-slate-600">
          Remembered it?{" "}
          <a className="font-semibold text-indigo-600 hover:text-indigo-700" href={signInHref}>
            Back to sign in
          </a>
        </p>
      }
    >
      <form className="space-y-4" onSubmit={onSubmit}>
        <TextInput
          label="Email address"
          name="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          placeholder="you@example.com"
          error={touched ? emailError : ""}
          disabled={loading}
          helperText="Use the same email you used during registration."
        />

        {ok ? (
          <Alert tone="success">{ok}</Alert>
        ) : null}
        {error ? (
          <Alert tone="error">{error}</Alert>
        ) : null}

        <Button type="submit" loading={loading} disabled={!canSubmit}>
          Send reset link
        </Button>
      </form>
    </AuthCard>
  );
}

