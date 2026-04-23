import { useMemo, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { AuthCard } from "../components/AuthCard.jsx";
import { TextInput } from "../components/TextInput.jsx";
import { Button } from "../components/Button.jsx";
import { Alert } from "../components/Alert.jsx";
import { Loader } from "../components/Loader.jsx";
import { useAuth } from "../context/useAuth.js";
import { validateEmail, validatePassword } from "../utils/validation.js";

export default function LoginPage() {
  const { login, loading, error, user, sessionReady } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ email: "", password: "" });
  const [touched, setTouched] = useState({});

  const errors = useMemo(
    () => ({
      email: validateEmail(form.email),
      password: validatePassword(form.password),
    }),
    [form.email, form.password],
  );

  const canSubmit = !errors.email && !errors.password;

  const onChange = (e) => setForm((s) => ({ ...s, [e.target.name]: e.target.value }));

  if (!sessionReady) {
    return (
      <AuthCard title="Login to HealthBook" subtitle="Access your health records securely.">
        <div className="flex justify-center py-8">
          <Loader label="Checking session…" />
        </div>
      </AuthCard>
    );
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const onSubmit = async (e) => {
    e.preventDefault();
    setTouched({ email: true, password: true });
    if (!canSubmit) return;

    try {
      const result = await login({ email: form.email, password: form.password });
      if (result?.mfaRequired) {
        navigate("/mfa", {
          replace: true,
          state: { mfaToken: result.mfaToken, from: location.state?.from || "", role: result.user?.role || "" },
        });
        return;
      }
      const user = result;
      const next = location.state?.from || (user.role === "doctor" ? "/doctor/dashboard" : "/patient/dashboard");
      navigate(next, { replace: true });
    } catch {
      /* message shown via AuthContext */
    }
  };

  return (
    <AuthCard
      title="Login to HealthBook"
      subtitle="Access your health records securely."
      footer={
        <p className="text-center text-sm text-slate-600">
          Don&apos;t have an account?{" "}
          <Link className="font-semibold text-indigo-600 hover:text-indigo-700" to="/register">
            Register
          </Link>
          <span className="mx-2 text-slate-400">•</span>
          <Link className="font-semibold text-slate-700 hover:text-slate-900" to="/forgot-password">
            Forgot password?
          </Link>
        </p>
      }
    >
      <form className="space-y-4" onSubmit={onSubmit}>
        <TextInput
          label="Email"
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
          label="Password"
          name="password"
          type="password"
          value={form.password}
          onChange={onChange}
          autoComplete="current-password"
          placeholder="••••••••"
          error={touched.password ? errors.password : ""}
          disabled={loading}
        />

        {error ? (
          <Alert tone="error">{error}</Alert>
        ) : null}

        <Button type="submit" loading={loading} disabled={!canSubmit}>
          Login
        </Button>
      </form>
    </AuthCard>
  );
}

