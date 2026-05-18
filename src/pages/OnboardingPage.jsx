import { useEffect } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import { PageContainer } from "../components/PageContainer.jsx";
import { SectionHeader } from "../components/SectionHeader.jsx";
import { Loader } from "../components/Loader.jsx";
import { Alert } from "../components/Alert.jsx";
import { useAuth } from "../context/useAuth.js";
import { fetchOnboarding, patchOnboarding } from "../services/onboardingApi.js";
import { getApiErrorMessage as parseApiError } from "../utils/apiError.js";

export default function OnboardingPage() {
  const { user, sessionReady } = useAuth();
  const location = useLocation();

  const q = useQuery({
    queryKey: ["onboarding"],
    queryFn: fetchOnboarding,
    enabled: Boolean(sessionReady && user),
    staleTime: 10_000,
  });

  useEffect(() => {
    const last = q.data?.steps?.find((s) => !s.done)?.key || "";
    if (!last) return;
    void patchOnboarding({ lastSeenStep: last }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data?.steps?.length]);

  if (!sessionReady) {
    return (
      <PageContainer className="px-4 py-16 sm:px-6">
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader label="Checking session…" />
        </div>
      </PageContainer>
    );
  }

  if (!user) return <Navigate to="/dashboard" replace />;

  if (q.isLoading) {
    return (
      <PageContainer className="px-4 py-16 sm:px-6">
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader label="Preparing onboarding…" />
        </div>
      </PageContainer>
    );
  }

  if (q.error) {
    return (
      <PageContainer className="px-4 py-10 sm:px-6 space-y-4">
        <SectionHeader eyebrow="Setup" title="Welcome to HealthBook" subtitle="Let’s get your account ready." />
        <Alert tone="error">{parseApiError(q.error, "Failed to load onboarding")}</Alert>
      </PageContainer>
    );
  }

  const completed = Boolean(q.data?.completed);
  const steps = Array.isArray(q.data?.steps) ? q.data.steps : [];
  const nextPath = q.data?.nextPath || "";
  const from = location.state?.from;

  if (completed) {
    const dest = typeof from === "string" && from.trim() ? from : nextPath || "/dashboard";
    return <Navigate to={dest} replace />;
  }

  const firstTodo = steps.find((s) => !s.done) || null;

  return (
    <PageContainer className="px-4 py-10 sm:px-6 space-y-5 animate-fade-in">
      <SectionHeader
        eyebrow="Setup"
        title={`Welcome, ${user?.name || "there"}`}
        subtitle="Complete these quick steps to unlock your dashboard."
        actions={
          firstTodo?.actionPath ? (
            <Link
              to={firstTodo.actionPath}
              className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 h-10 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Continue
            </Link>
          ) : null
        }
      />

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="space-y-3">
          {steps.map((s) => (
            <div
              key={s.key}
              className={[
                "flex items-start justify-between gap-4 rounded-2xl border px-4 py-4",
                s.done ? "border-emerald-100 bg-emerald-50/40" : "border-slate-200 bg-white",
              ].join(" ")}
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900">
                  {s.label} {s.done ? <span className="text-emerald-700">• Done</span> : null}
                </div>
                {s.hint ? <div className="mt-1 text-xs text-slate-600">{s.hint}</div> : null}
              </div>
              {s.actionPath ? (
                <Link
                  to={s.actionPath}
                  className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 h-9 inline-flex items-center text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Open
                </Link>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </PageContainer>
  );
}

