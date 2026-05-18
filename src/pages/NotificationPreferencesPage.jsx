import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Navigate } from "react-router-dom";

import { PageContainer } from "../components/PageContainer.jsx";
import { SectionHeader } from "../components/SectionHeader.jsx";
import { Loader } from "../components/Loader.jsx";
import { Alert } from "../components/Alert.jsx";
import { Button } from "../components/Button.jsx";
import { TextInput } from "../components/TextInput.jsx";
import { useAuth } from "../context/useAuth.js";
import { fetchNotificationPreferences, patchNotificationPreferences } from "../services/notificationPreferencesApi.js";
import { getApiErrorMessage as parseApiError } from "../utils/apiError.js";

export default function NotificationPreferencesPage() {
  const { user, sessionReady } = useAuth();
  const qc = useQueryClient();

  const q = useQuery({
    queryKey: ["notificationPreferences"],
    queryFn: fetchNotificationPreferences,
    enabled: Boolean(sessionReady && user),
  });

  const [form, setForm] = useState(null);

  useEffect(() => {
    if (!q.data) return;
    setForm(q.data);
  }, [q.data]);

  const mut = useMutation({
    mutationFn: (payload) => patchNotificationPreferences(payload),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["notificationPreferences"] });
    },
  });

  if (!sessionReady) return <div className="py-20 flex justify-center"><Loader label="Checking session…" /></div>;
  if (!user) return <Navigate to="/dashboard" replace />;

  if (q.isLoading || !form) {
    return (
      <PageContainer className="py-16">
        <div className="flex justify-center">
          <Loader label="Loading preferences…" />
        </div>
      </PageContainer>
    );
  }

  if (q.error) {
    return (
      <PageContainer className="py-10 space-y-4">
        <SectionHeader eyebrow="Settings" title="Notification preferences" subtitle="Control what we send and when." />
        <Alert tone="error">{parseApiError(q.error, "Failed to load preferences")}</Alert>
      </PageContainer>
    );
  }

  const setChannel = (k, v) => setForm((s) => ({ ...s, channels: { ...(s.channels || {}), [k]: v } }));
  const setCategory = (k, v) => setForm((s) => ({ ...s, categories: { ...(s.categories || {}), [k]: v } }));

  const onSave = async () => {
    await mut.mutateAsync(form);
  };

  return (
    <PageContainer className="space-y-5 animate-fade-in">
      <SectionHeader
        eyebrow="Settings"
        title="Notification preferences"
        subtitle="Quiet hours stop non-urgent notifications during your off time."
        actions={
          <Button onClick={onSave} loading={mut.isPending} disabled={mut.isPending}>
            Save
          </Button>
        }
      />

      {mut.error ? <Alert tone="error">{parseApiError(mut.error, "Save failed")}</Alert> : null}
      {mut.isSuccess ? <Alert tone="success">Saved.</Alert> : null}

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="text-xs font-bold uppercase tracking-widest text-slate-500">Channels</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            ["inApp", "In‑app"],
            ["push", "Push"],
            ["email", "Email"],
          ].map(([k, label]) => (
            <label key={k} className="flex items-center gap-2 rounded-2xl border border-slate-200 p-4">
              <input type="checkbox" checked={Boolean(form.channels?.[k])} onChange={(e) => setChannel(k, e.target.checked)} />
              <span className="font-semibold text-slate-900">{label}</span>
            </label>
          ))}
        </div>

        <div className="pt-2 border-t border-slate-100 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-slate-500">Quiet hours</div>
              <div className="text-sm text-slate-600 mt-1">Suppress appointments/messages/reminders during quiet time.</div>
            </div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(form.quietHoursEnabled)}
                onChange={(e) => setForm((s) => ({ ...s, quietHoursEnabled: e.target.checked }))}
              />
              <span className="text-sm font-semibold text-slate-800">Enabled</span>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <TextInput
              label="Start (HH:mm)"
              value={form.quietHoursStart || "22:00"}
              onChange={(e) => setForm((s) => ({ ...s, quietHoursStart: e.target.value }))}
              placeholder="22:00"
            />
            <TextInput
              label="End (HH:mm)"
              value={form.quietHoursEnd || "07:00"}
              onChange={(e) => setForm((s) => ({ ...s, quietHoursEnd: e.target.value }))}
              placeholder="07:00"
            />
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 space-y-3">
          <div className="text-xs font-bold uppercase tracking-widest text-slate-500">Categories</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              ["appointments", "Appointments"],
              ["messaging", "Messages"],
              ["reminders", "Appointment reminders"],
              ["medicineReminders", "Medicine reminders"],
            ].map(([k, label]) => (
              <label key={k} className="flex items-center gap-2 rounded-2xl border border-slate-200 p-4">
                <input type="checkbox" checked={Boolean(form.categories?.[k])} onChange={(e) => setCategory(k, e.target.checked)} />
                <span className="font-semibold text-slate-900">{label}</span>
              </label>
            ))}
          </div>
          <div className="text-xs text-slate-500">
            Note: Medicine reminders quiet hours are handled separately and may be deferred instead of suppressed.
          </div>
        </div>
      </div>
    </PageContainer>
  );
}

