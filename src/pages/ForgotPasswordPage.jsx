import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AuthCard } from "../components/AuthCard.jsx";
import { TextInput } from "../components/TextInput.jsx";
import { Button } from "../components/Button.jsx";
import { Alert } from "../components/Alert.jsx";
import { api } from "../services/api.js";
import { getApiErrorMessage } from "../utils/apiError.js";
import { validateEmail } from "../utils/validation.js";

export default function ForgotPasswordPage() {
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
      setOk("If the email exists, a reset link was sent. Please check your inbox.");
    } catch (err) {
      setError(getApiErrorMessage(err, "Request failed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCard
      title="Forgot password"
      subtitle="We’ll email you a reset link."
      footer={
        <p className="text-center text-sm text-slate-600">
          Remembered it?{" "}
          <Link className="font-semibold text-indigo-600 hover:text-indigo-700" to="/login">
            Back to login
          </Link>
        </p>
      }
    >
      <form className="space-y-4" onSubmit={onSubmit}>
        <TextInput
          label="Email"
          name="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          placeholder="you@example.com"
          error={touched ? emailError : ""}
          disabled={loading}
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

