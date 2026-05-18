import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AuthCard } from "../components/AuthCard.jsx";
import { TextInput } from "../components/TextInput.jsx";
import { Button } from "../components/Button.jsx";
import { Alert } from "../components/Alert.jsx";
import { api } from "../services/api.js";
import { getApiErrorMessage } from "../utils/apiError.js";
import { validateEmail, validatePassword } from "../utils/validation.js";
import { getNextjsLoginUrl } from "../utils/nextjsAuth.js";

export default function ResetPasswordPage() {
  const signInHref = getNextjsLoginUrl();
  const [params] = useSearchParams();
  const tokenFromUrl = params.get("token") || "";
  const emailFromUrl = params.get("email") || "";

  const [form, setForm] = useState({ email: emailFromUrl, token: tokenFromUrl, newPassword: "" });
  const [touched, setTouched] = useState({ email: false, token: false, newPassword: false });
  const [loading, setLoading] = useState(false);
  const [ok, setOk] = useState("");
  const [error, setError] = useState("");

  const errors = useMemo(
    () => ({
      email: validateEmail(form.email),
      token: form.token.trim() ? "" : "Reset token is required",
      newPassword: validatePassword(form.newPassword),
    }),
    [form.email, form.token, form.newPassword],
  );

  const canSubmit = !errors.email && !errors.token && !errors.newPassword;

  const onChange = (e) => setForm((s) => ({ ...s, [e.target.name]: e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setTouched({ email: true, token: true, newPassword: true });
    setOk("");
    setError("");
    if (!canSubmit) return;

    setLoading(true);
    try {
      await api.post("/auth/reset-password", {
        email: form.email,
        token: form.token,
        newPassword: form.newPassword,
      });
      setOk("Password updated successfully. You can sign in with your new password.");
      setForm((s) => ({ ...s, newPassword: "" }));
    } catch (err) {
      setError(getApiErrorMessage(err, "Reset failed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCard
      title="Reset password"
      subtitle="Paste the token from your email, then choose a new password."
      footer={
        <p className="text-center text-sm text-slate-600">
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
          value={form.email}
          onChange={onChange}
          autoComplete="email"
          placeholder="you@example.com"
          error={touched.email ? errors.email : ""}
          disabled={loading}
        />
        <TextInput
          label="Reset token"
          name="token"
          value={form.token}
          onChange={onChange}
          placeholder="Paste the token from the email"
          error={touched.token ? errors.token : ""}
          disabled={loading}
          helperText="This token is time-limited for your security."
        />
        <TextInput
          label="New password"
          name="newPassword"
          type="password"
          value={form.newPassword}
          onChange={onChange}
          autoComplete="new-password"
          placeholder="••••••••"
          error={touched.newPassword ? errors.newPassword : ""}
          disabled={loading}
          helperText="Use a strong password (mix of letters, numbers, and symbols)."
        />

        {ok ? (
          <Alert tone="success">{ok}</Alert>
        ) : null}
        {error ? (
          <Alert tone="error">{error}</Alert>
        ) : null}

        <Button type="submit" loading={loading} disabled={!canSubmit}>
          Reset password
        </Button>
      </form>
    </AuthCard>
  );
}

