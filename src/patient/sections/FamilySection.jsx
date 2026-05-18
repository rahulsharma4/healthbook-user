import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Users, Plus, Trash2, Pencil } from "lucide-react";

import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";
import { Button } from "../../components/Button.jsx";
import { TextInput } from "../../components/TextInput.jsx";
import { Loader } from "../../components/Loader.jsx";
import { EmptyState } from "../../components/EmptyState.jsx";
import { useToast } from "../../components/ToastProvider.jsx";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";
import { createDependent, deleteDependent, fetchMyDependents, updateDependent } from "../../services/dependentApi.js";

function normalizeDob(v) {
  const s = String(v || "").trim();
  if (!s) return "";
  try {
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return "";
    return d.toISOString().slice(0, 10);
  } catch {
    return "";
  }
}

export function FamilySection() {
  const qc = useQueryClient();
  const { push: pushToast } = useToast();
  const [editing, setEditing] = useState(null); // dependent object or null
  const [form, setForm] = useState({ fullName: "", relationship: "child", gender: "prefer_not_to_say", dateOfBirth: "", phone: "", notes: "" });

  const dependentsQuery = useQuery({
    queryKey: ["dependents"],
    queryFn: () => fetchMyDependents(),
  });

  const items = useMemo(() => (Array.isArray(dependentsQuery.data) ? dependentsQuery.data : []), [dependentsQuery.data]);

  const createMutation = useMutation({
    mutationFn: (payload) => createDependent(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["dependents"] });
      setForm({ fullName: "", relationship: "child", gender: "prefer_not_to_say", dateOfBirth: "", phone: "", notes: "" });
      pushToast({ tone: "success", title: "Saved", message: "Family member added." });
    },
    onError: (e) => pushToast({ tone: "error", title: "Failed", message: parseApiError(e) }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, patch }) => updateDependent(id, patch),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["dependents"] });
      setEditing(null);
      pushToast({ tone: "success", title: "Updated", message: "Family member updated." });
    },
    onError: (e) => pushToast({ tone: "error", title: "Failed", message: parseApiError(e) }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => deleteDependent(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["dependents"] });
      pushToast({ tone: "success", title: "Removed", message: "Family member removed." });
    },
    onError: (e) => pushToast({ tone: "error", title: "Failed", message: parseApiError(e) }),
  });

  const startEdit = (d) => {
    setEditing(d);
    setForm({
      fullName: String(d?.fullName || ""),
      relationship: String(d?.relationship || "other"),
      gender: String(d?.gender || "prefer_not_to_say"),
      dateOfBirth: normalizeDob(d?.dateOfBirth),
      phone: String(d?.phone || ""),
      notes: String(d?.notes || ""),
    });
  };

  const cancelEdit = () => {
    setEditing(null);
    setForm({ fullName: "", relationship: "child", gender: "prefer_not_to_say", dateOfBirth: "", phone: "", notes: "" });
  };

  const submit = () => {
    const payload = {
      fullName: String(form.fullName || "").trim(),
      relationship: form.relationship,
      gender: form.gender,
      ...(form.dateOfBirth ? { dateOfBirth: form.dateOfBirth } : {}),
      ...(String(form.phone || "").trim() ? { phone: String(form.phone).trim() } : {}),
      ...(String(form.notes || "").trim() ? { notes: String(form.notes).trim() } : {}),
    };
    if (!payload.fullName) {
      pushToast({ tone: "error", title: "Missing", message: "Full name is required." });
      return;
    }
    if (editing?.id) updateMutation.mutate({ id: editing.id, patch: payload });
    else createMutation.mutate(payload);
  };

  return (
    <PageContainer>
      <SectionHeader title="Family" subtitle="Add family members to book appointments and keep records organized." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-slate-700" />
              <div className="text-sm font-extrabold text-slate-900">{editing ? "Edit member" : "Add member"}</div>
            </div>
            {editing ? (
              <button type="button" className="text-xs font-bold text-slate-500 underline" onClick={cancelEdit}>
                Cancel edit
              </button>
            ) : null}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3">
            <TextInput label="Full name" value={form.fullName} onChange={(e) => setForm((s) => ({ ...s, fullName: e.target.value }))} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 uppercase">Relationship</label>
                <select
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 focus:ring-4 focus:ring-indigo-100 outline-none"
                  value={form.relationship}
                  onChange={(e) => setForm((s) => ({ ...s, relationship: e.target.value }))}
                >
                  <option value="child">Child</option>
                  <option value="parent">Parent</option>
                  <option value="spouse">Spouse</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 uppercase">Gender</label>
                <select
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 focus:ring-4 focus:ring-indigo-100 outline-none"
                  value={form.gender}
                  onChange={(e) => setForm((s) => ({ ...s, gender: e.target.value }))}
                >
                  <option value="prefer_not_to_say">Prefer not to say</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 uppercase">Date of birth (optional)</label>
                <input
                  type="date"
                  value={form.dateOfBirth}
                  onChange={(e) => setForm((s) => ({ ...s, dateOfBirth: e.target.value }))}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 focus:ring-4 focus:ring-indigo-100 outline-none"
                />
              </div>
              <TextInput label="Phone (optional)" value={form.phone} onChange={(e) => setForm((s) => ({ ...s, phone: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 uppercase">Notes (optional)</label>
              <textarea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm((s) => ({ ...s, notes: e.target.value }))}
                className="w-full rounded-2xl border border-slate-200 p-3 text-sm focus:ring-4 focus:ring-indigo-100 outline-none focus:border-indigo-400 transition-all"
                placeholder="Any medical notes, allergies, etc."
              />
            </div>
            <Button
              variant="secondary"
              loading={createMutation.isPending || updateMutation.isPending}
              onClick={submit}
              className="w-full"
            >
              {editing ? "Save changes" : "Add member"}
            </Button>
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm font-extrabold text-slate-900">Your family</div>
            <div className="text-xs text-slate-500">{items.length} members</div>
          </div>

          <div className="mt-4 space-y-3">
            {dependentsQuery.isLoading ? <Loader label="Loading..." /> : null}
            {dependentsQuery.error ? (
              <EmptyState variant="error" title="Failed to load family members" description={parseApiError(dependentsQuery.error)} />
            ) : null}
            {!dependentsQuery.isLoading && !dependentsQuery.error && items.length === 0 ? (
              <EmptyState icon={Users} title="No family members yet" description="Add a member to book appointments for them." />
            ) : null}
            {items.map((d) => (
              <div key={d.id} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-extrabold text-slate-900">{d.fullName}</div>
                    <div className="mt-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      {String(d.relationship || "other").replace("_", " ")}
                      {d.dateOfBirth ? ` • DOB ${normalizeDob(d.dateOfBirth)}` : ""}
                    </div>
                    {d.phone ? <div className="mt-1 text-xs text-slate-600">Phone: {d.phone}</div> : null}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50"
                      onClick={() => startEdit(d)}
                      aria-label="Edit"
                    >
                      <Pencil className="h-4 w-4 text-slate-700" />
                    </button>
                    <button
                      type="button"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-hb-danger-border bg-white hover:bg-hb-danger-subtle"
                      onClick={() => {
                        if (!window.confirm("Remove this family member?")) return;
                        deleteMutation.mutate(d.id);
                      }}
                      aria-label="Remove"
                    >
                      <Trash2 className="h-4 w-4 text-hb-danger" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </PageContainer>
  );
}

