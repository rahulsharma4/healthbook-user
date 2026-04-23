import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth.js";

export function AppShell({ title, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const onLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link to="/dashboard" className="flex items-center gap-2">
            <img
              src="/Logo.png"
              alt="HealthBook"
              width={36}
              height={36}
              className="h-9 w-9 rounded-xl object-contain"
              decoding="async"
            />
            <span className="text-sm font-semibold text-slate-900">HealthBook</span>
          </Link>

          <div className="flex items-center gap-3">
            {user ? (
              <>
                <div className="text-right">
                  <div className="text-sm font-semibold text-slate-900">{user.name}</div>
                  <div className="text-xs text-slate-500">{user.role}</div>
                </div>
                <button
                  onClick={onLogout}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
                >
                  Logout
                </button>
              </>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        <h1 className="text-xl font-bold text-slate-900">{title}</h1>
        <div className="mt-4">{children}</div>
      </main>
    </div>
  );
}

