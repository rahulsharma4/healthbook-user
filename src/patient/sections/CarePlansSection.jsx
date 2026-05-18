import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, Droplet, Plus, Save, Scale, Trash2 } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { useLocation } from "react-router-dom";

import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";
import { Button } from "../../components/Button.jsx";
import { TextInput } from "../../components/TextInput.jsx";
import { Loader } from "../../components/Loader.jsx";
import { EmptyState } from "../../components/EmptyState.jsx";
import { useToast } from "../../components/ToastProvider.jsx";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";
import { fetchMyDependents } from "../../services/dependentApi.js";
import { createVital, fetchCarePlan, fetchCarePlanInsights, fetchVitalTrends, fetchVitals, upsertCarePlan } from "../../services/carePlanApi.js";

function subjectKey(subject) {
  return subject.subjectType === "dependent" ? `dep:${subject.dependentId}` : "self";
}

function labelForSubject(subject, dependents) {
  if (subject.subjectType !== "dependent") return "Self";
  const d = dependents.find((x) => String(x?.id || "") === String(subject.dependentId || ""));
  return d?.fullName ? String(d.fullName) : "Dependent";
}

function tabBtn(active, mine) {
  return [
    "rounded-xl border px-3 py-2 text-xs font-black uppercase tracking-wide transition-all",
    active === mine ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
  ].join(" ");
}

export function CarePlansSection() {
  const qc = useQueryClient();
  const { push: pushToast } = useToast();
  const location = useLocation();

  const [tab, setTab] = useState("vitals"); // vitals | trends | goals
  const [subject, setSubject] = useState({ subjectType: "self", dependentId: "" });
  const [vitalType, setVitalType] = useState("bp");
  const [days, setDays] = useState(30);

  // Form state
  const [bp, setBp] = useState({ systolic: "", diastolic: "", pulse: "" });
  const [sugar, setSugar] = useState({ sugarMgDl: "", sugarContext: "fasting" });
  const [weight, setWeight] = useState({ weightKg: "" });
  const [planDraft, setPlanDraft] = useState({
    conditions: [],
    customCondition: "",
    targets: {},
    reminders: [{ enabled: true, vitalType: "bp", frequency: "daily", timeHHmm: "08:00", daysOfWeek: [] }],
  });

  const dependentsQuery = useQuery({ queryKey: ["dependents"], queryFn: () => fetchMyDependents() });
  const dependents = useMemo(() => (Array.isArray(dependentsQuery.data) ? dependentsQuery.data : []), [dependentsQuery.data]);

  // Deep-link from notifications
  useEffect(() => {
    const st = String(location?.state?.subjectType || "").trim();
    const depId = String(location?.state?.dependentId || "").trim();
    const vt = String(location?.state?.vitalType || "").trim();
    if (st === "dependent" && depId) setSubject({ subjectType: "dependent", dependentId: depId });
    if (st === "self") setSubject({ subjectType: "self", dependentId: "" });
    if (["bp", "blood_sugar", "weight"].includes(vt)) setVitalType(vt);
    if (st || vt) setTab("vitals");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // If dependent selected but id missing (e.g. deleted), fallback to self.
  useEffect(() => {
    if (subject.subjectType !== "dependent") return;
    if (!String(subject.dependentId || "").trim()) {
      setSubject({ subjectType: "self", dependentId: "" });
      return;
    }
    const ok = dependents.some((d) => String(d.id) === String(subject.dependentId));
    if (!ok && dependents.length) setSubject({ subjectType: "self", dependentId: "" });
  }, [subject.subjectType, subject.dependentId, dependents]);

  const carePlanQuery = useQuery({
    queryKey: ["carePlan", subjectKey(subject)],
    queryFn: () => fetchCarePlan(subject),
  });
  const insightsQuery = useQuery({
    queryKey: ["carePlanInsights", subjectKey(subject)],
    queryFn: () => fetchCarePlanInsights(subject),
    staleTime: 20_000,
  });

  const vitalsQuery = useQuery({
    queryKey: ["vitals", subjectKey(subject), vitalType],
    queryFn: () => fetchVitals({ ...subject, type: vitalType, limit: 50 }),
  });

  const trendsQuery = useQuery({
    queryKey: ["vitalsTrends", subjectKey(subject), vitalType, days],
    queryFn: () => fetchVitalTrends({ ...subject, type: vitalType, days }),
  });

  const createVitalMutation = useMutation({
    mutationFn: (body) => createVital(body),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["vitals"] }),
        qc.invalidateQueries({ queryKey: ["vitalsTrends"] }),
      ]);
      pushToast({ tone: "success", title: "Saved", message: "Vital entry added." });
    },
    onError: (e) => pushToast({ tone: "error", title: "Failed", message: parseApiError(e) }),
  });

  const savePlanMutation = useMutation({
    mutationFn: (body) => upsertCarePlan(body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["carePlan"] });
      pushToast({ tone: "success", title: "Saved", message: "Care plan updated." });
    },
    onError: (e) => pushToast({ tone: "error", title: "Failed", message: parseApiError(e) }),
  });

  const subjectLabel = useMemo(() => labelForSubject(subject, dependents), [subject, dependents]);

  const trendSeries = useMemo(() => {
    const s = trendsQuery.data?.series ?? [];
    return s.map((p) => ({
      ...p,
      label: String(p.date || "").slice(5),
      value:
        vitalType === "bp"
          ? p.systolicAvg
          : vitalType === "blood_sugar"
            ? p.sugarAvg
            : p.weightAvg,
      value2: vitalType === "bp" ? p.diastolicAvg : null,
    }));
  }, [trendsQuery.data, vitalType]);

  const saveVital = () => {
    if (vitalType === "bp") {
      createVitalMutation.mutate({
        ...subject,
        type: "bp",
        systolic: Number(bp.systolic),
        diastolic: Number(bp.diastolic),
        ...(bp.pulse ? { pulse: Number(bp.pulse) } : {}),
      });
      return;
    }
    if (vitalType === "blood_sugar") {
      createVitalMutation.mutate({
        ...subject,
        type: "blood_sugar",
        sugarMgDl: Number(sugar.sugarMgDl),
        sugarContext: sugar.sugarContext,
      });
      return;
    }
    createVitalMutation.mutate({
      ...subject,
      type: "weight",
      weightKg: Number(weight.weightKg),
    });
  };

  const plan = carePlanQuery.data;
  useEffect(() => {
    if (!plan) return;
    setPlanDraft({
      conditions: Array.isArray(plan.conditions) ? plan.conditions : [],
      customCondition: plan.customCondition || "",
      targets: plan.targets || {},
      reminders: Array.isArray(plan.reminders) && plan.reminders.length
        ? plan.reminders
        : [{ enabled: true, vitalType: "bp", frequency: "daily", timeHHmm: "08:00", daysOfWeek: [] }],
    });
  }, [plan?.id]);

  const reminders = useMemo(() => (Array.isArray(planDraft.reminders) ? planDraft.reminders : []), [planDraft.reminders]);
  const insights = useMemo(() => (Array.isArray(insightsQuery.data?.insights) ? insightsQuery.data.insights : []), [insightsQuery.data]);

  const toggleDow = (idx, dow) => {
    setPlanDraft((s) => {
      const next = [...(s.reminders || [])];
      const r = { ...(next[idx] || {}) };
      const set = new Set(Array.isArray(r.daysOfWeek) ? r.daysOfWeek : []);
      if (set.has(dow)) set.delete(dow);
      else set.add(dow);
      r.daysOfWeek = Array.from(set).sort((a, b) => a - b);
      next[idx] = r;
      return { ...s, reminders: next };
    });
  };

  return (
    <PageContainer>
      <SectionHeader title="Care Plans" subtitle="Track BP, sugar and weight with reminders and trends." />

      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 uppercase">For</label>
            <select
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-extrabold text-slate-900 focus:ring-4 focus:ring-indigo-100 outline-none"
              value={subject.subjectType === "dependent" ? `dependent:${subject.dependentId}` : "self"}
              onChange={(e) => {
                const v = String(e.target.value || "");
                if (v === "self") return setSubject({ subjectType: "self", dependentId: "" });
                if (v.startsWith("dependent:")) return setSubject({ subjectType: "dependent", dependentId: v.split(":")[1] || "" });
              }}
            >
              <option value="self">Self</option>
              {dependents.map((d) => (
                <option key={d.id} value={`dependent:${d.id}`}>{d.fullName}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 uppercase">Vital type</label>
            <select
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-extrabold text-slate-900 focus:ring-4 focus:ring-indigo-100 outline-none"
              value={vitalType}
              onChange={(e) => setVitalType(String(e.target.value))}
            >
              <option value="bp">Blood Pressure</option>
              <option value="blood_sugar">Blood Sugar</option>
              <option value="weight">Weight</option>
            </select>
          </div>
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 uppercase">View</label>
            <div className="flex gap-2">
              <button type="button" className={tabBtn(tab, "vitals")} onClick={() => setTab("vitals")}>Vitals</button>
              <button type="button" className={tabBtn(tab, "trends")} onClick={() => setTab("trends")}>Trends</button>
              <button type="button" className={tabBtn(tab, "goals")} onClick={() => setTab("goals")}>Goals</button>
            </div>
          </div>
        </div>
      </div>

      {tab === "vitals" ? (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="text-sm font-extrabold text-slate-900">Add entry ({subjectLabel})</div>

            <div className="mt-4 space-y-3">
              {vitalType === "bp" ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <TextInput label="Systolic" placeholder="120" value={bp.systolic} onChange={(e) => setBp((s) => ({ ...s, systolic: e.target.value }))} />
                  <TextInput label="Diastolic" placeholder="80" value={bp.diastolic} onChange={(e) => setBp((s) => ({ ...s, diastolic: e.target.value }))} />
                  <TextInput label="Pulse (optional)" placeholder="72" value={bp.pulse} onChange={(e) => setBp((s) => ({ ...s, pulse: e.target.value }))} />
                </div>
              ) : null}

              {vitalType === "blood_sugar" ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <TextInput label="Sugar (mg/dL)" placeholder="110" value={sugar.sugarMgDl} onChange={(e) => setSugar((s) => ({ ...s, sugarMgDl: e.target.value }))} />
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-700 uppercase">Context</label>
                    <select
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-extrabold text-slate-900 focus:ring-4 focus:ring-indigo-100 outline-none"
                      value={sugar.sugarContext}
                      onChange={(e) => setSugar((s) => ({ ...s, sugarContext: e.target.value }))}
                    >
                      <option value="fasting">Fasting</option>
                      <option value="post_meal">Post meal</option>
                      <option value="random">Random</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>
              ) : null}

              {vitalType === "weight" ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <TextInput label="Weight (kg)" placeholder="65.5" value={weight.weightKg} onChange={(e) => setWeight({ weightKg: e.target.value })} />
                </div>
              ) : null}

              <Button variant="secondary" loading={createVitalMutation.isPending} onClick={saveVital}>
                Save entry
              </Button>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="text-sm font-extrabold text-slate-900">Recent entries</div>
            <div className="mt-4 space-y-3">
              {vitalsQuery.isLoading ? <Loader label="Loading..." /> : null}
              {vitalsQuery.error ? (
                <EmptyState variant="error" title="Failed to load vitals" description={parseApiError(vitalsQuery.error)} />
              ) : null}
              {!vitalsQuery.isLoading && !vitalsQuery.error && (vitalsQuery.data?.length ?? 0) === 0 ? (
                <EmptyState icon={Activity} title="No entries yet" description="Add your first entry to start tracking trends." />
              ) : null}
              {(vitalsQuery.data ?? []).map((v) => (
                <div key={v.id} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-slate-900">
                        {v.type === "bp" ? (
                          <>
                            <Activity className="inline h-4 w-4 -mt-0.5 mr-1 text-slate-700" />
                            {v.systolic}/{v.diastolic} mmHg
                          </>
                        ) : v.type === "blood_sugar" ? (
                          <>
                            <Droplet className="inline h-4 w-4 -mt-0.5 mr-1 text-slate-700" />
                            {v.sugarMgDl} mg/dL
                          </>
                        ) : (
                          <>
                            <Scale className="inline h-4 w-4 -mt-0.5 mr-1 text-slate-700" />
                            {v.weightKg} kg
                          </>
                        )}
                      </div>
                      <div className="mt-1 text-xs text-slate-600">
                        {new Date(v.takenAt).toLocaleString()}
                        {v.type === "blood_sugar" ? ` • ${String(v.sugarContext || "other").replace("_", " ")}` : ""}
                        {v.pulse ? ` • pulse ${v.pulse}` : ""}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {tab === "trends" ? (
        <div className="mt-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-extrabold text-slate-900">Trends ({subjectLabel})</div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-slate-700 uppercase">Days</label>
              <select
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-extrabold text-slate-900 focus:ring-4 focus:ring-indigo-100 outline-none"
              >
                <option value={7}>7</option>
                <option value={30}>30</option>
                <option value={90}>90</option>
              </select>
            </div>
          </div>

          <div className="mt-4">
            {trendsQuery.isLoading ? <Loader label="Loading..." /> : null}
            {trendsQuery.error ? (
              <EmptyState variant="error" title="Failed to load trends" description={parseApiError(trendsQuery.error)} />
            ) : null}
            {!trendsQuery.isLoading && !trendsQuery.error ? (
              <div className="h-72 w-full">
                <ResponsiveContainer>
                  <LineChart data={trendSeries}>
                    <CartesianGrid strokeDasharray="4 4" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="value" stroke="#4f46e5" strokeWidth={2} dot={false} />
                    {vitalType === "bp" ? (
                      <Line type="monotone" dataKey="value2" stroke="#10b981" strokeWidth={2} dot={false} />
                    ) : null}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {tab === "goals" ? (
        <div className="mt-6 space-y-6">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-extrabold text-slate-900">Goals & reminders ({subjectLabel})</div>
                <div className="mt-1 text-xs text-slate-500">These settings drive reminders and insights (streaks, missed logs).</div>
              </div>
              <Button
                variant="secondary"
                loading={savePlanMutation.isPending}
                onClick={() => savePlanMutation.mutate({ ...planDraft, ...subject })}
              >
                <Save className="h-4 w-4" /> Save plan
              </Button>
            </div>

            {carePlanQuery.isLoading ? <div className="mt-4"><Loader label="Loading..." /></div> : null}
            {carePlanQuery.error ? (
              <div className="mt-4">
                <EmptyState variant="error" title="Failed to load care plan" description={parseApiError(carePlanQuery.error)} />
              </div>
            ) : null}

            {!carePlanQuery.isLoading && !carePlanQuery.error ? (
              <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs font-black uppercase tracking-wide text-slate-700">Targets</div>
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <TextInput
                      label="BP systolic max"
                      placeholder="140"
                      value={planDraft.targets?.bpSystolicMax ?? ""}
                      onChange={(e) =>
                        setPlanDraft((s) => ({ ...s, targets: { ...(s.targets || {}), bpSystolicMax: e.target.value } }))
                      }
                    />
                    <TextInput
                      label="BP diastolic max"
                      placeholder="90"
                      value={planDraft.targets?.bpDiastolicMax ?? ""}
                      onChange={(e) =>
                        setPlanDraft((s) => ({ ...s, targets: { ...(s.targets || {}), bpDiastolicMax: e.target.value } }))
                      }
                    />
                    <TextInput
                      label="Sugar max (mg/dL)"
                      placeholder="180"
                      value={planDraft.targets?.sugarMaxMgDl ?? ""}
                      onChange={(e) =>
                        setPlanDraft((s) => ({ ...s, targets: { ...(s.targets || {}), sugarMaxMgDl: e.target.value } }))
                      }
                    />
                    <TextInput
                      label="Weight goal (kg)"
                      placeholder="65"
                      value={planDraft.targets?.weightGoalKg ?? ""}
                      onChange={(e) =>
                        setPlanDraft((s) => ({ ...s, targets: { ...(s.targets || {}), weightGoalKg: e.target.value } }))
                      }
                    />
                  </div>
                  <div className="mt-3 text-[11px] text-slate-500">
                    Defaults are used if targets are empty (BP 140/90).
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-xs font-black uppercase tracking-wide text-slate-700">Reminders</div>
                    <Button
                      variant="outline"
                      size="sm"
                      fullWidth={false}
                      onClick={() =>
                        setPlanDraft((s) => ({
                          ...s,
                          reminders: [
                            ...(Array.isArray(s.reminders) ? s.reminders : []),
                            { enabled: true, vitalType: vitalType || "bp", frequency: "daily", timeHHmm: "08:00", daysOfWeek: [] },
                          ],
                        }))
                      }
                    >
                      <Plus className="h-4 w-4" /> Add
                    </Button>
                  </div>

                  <div className="mt-4 space-y-3">
                    {reminders.map((r, idx) => (
                      <div key={idx} className="rounded-2xl border border-slate-200 bg-white p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                            <input
                              type="checkbox"
                              checked={Boolean(r.enabled)}
                              onChange={(e) =>
                                setPlanDraft((s) => {
                                  const next = [...(s.reminders || [])];
                                  next[idx] = { ...(next[idx] || {}), enabled: e.target.checked };
                                  return { ...s, reminders: next };
                                })
                              }
                            />
                            Enabled
                          </label>
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 text-xs font-black text-rose-700 hover:text-rose-800"
                            onClick={() =>
                              setPlanDraft((s) => ({ ...s, reminders: (s.reminders || []).filter((_, i) => i !== idx) }))
                            }
                            title="Remove reminder"
                          >
                            <Trash2 className="h-4 w-4" /> Remove
                          </button>
                        </div>

                        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div className="space-y-2">
                            <label className="text-[11px] font-black uppercase text-slate-600">Vital</label>
                            <select
                              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-extrabold text-slate-900 focus:ring-4 focus:ring-indigo-100 outline-none"
                              value={String(r.vitalType || "bp")}
                              onChange={(e) =>
                                setPlanDraft((s) => {
                                  const next = [...(s.reminders || [])];
                                  next[idx] = { ...(next[idx] || {}), vitalType: e.target.value };
                                  return { ...s, reminders: next };
                                })
                              }
                            >
                              <option value="bp">BP</option>
                              <option value="blood_sugar">Blood sugar</option>
                              <option value="weight">Weight</option>
                            </select>
                          </div>
                          <div className="space-y-2">
                            <label className="text-[11px] font-black uppercase text-slate-600">Frequency</label>
                            <select
                              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-extrabold text-slate-900 focus:ring-4 focus:ring-indigo-100 outline-none"
                              value={String(r.frequency || "daily")}
                              onChange={(e) =>
                                setPlanDraft((s) => {
                                  const next = [...(s.reminders || [])];
                                  const freq = e.target.value;
                                  next[idx] = {
                                    ...(next[idx] || {}),
                                    frequency: freq,
                                    ...(freq === "weekly" && (!Array.isArray(next[idx]?.daysOfWeek) || next[idx].daysOfWeek.length === 0)
                                      ? { daysOfWeek: [1, 3, 5] }
                                      : {}),
                                  };
                                  return { ...s, reminders: next };
                                })
                              }
                            >
                              <option value="daily">Daily</option>
                              <option value="weekly">Weekly</option>
                            </select>
                          </div>
                          <TextInput
                            label="Time (HH:mm)"
                            placeholder="08:00"
                            value={String(r.timeHHmm || "")}
                            onChange={(e) =>
                              setPlanDraft((s) => {
                                const next = [...(s.reminders || [])];
                                next[idx] = { ...(next[idx] || {}), timeHHmm: e.target.value };
                                return { ...s, reminders: next };
                              })
                            }
                          />
                        </div>

                        {String(r.frequency || "daily") === "weekly" ? (
                          <div className="mt-3">
                            <div className="text-[11px] font-black uppercase text-slate-600">Days</div>
                            <div className="mt-2 flex flex-wrap gap-2">
                              {[
                                ["S", 0],
                                ["M", 1],
                                ["T", 2],
                                ["W", 3],
                                ["T", 4],
                                ["F", 5],
                                ["S", 6],
                              ].map(([lbl, dow]) => {
                                const on = Array.isArray(r.daysOfWeek) && r.daysOfWeek.includes(dow);
                                return (
                                  <button
                                    key={dow}
                                    type="button"
                                    onClick={() => toggleDow(idx, dow)}
                                    className={[
                                      "h-9 w-9 rounded-xl border text-xs font-black",
                                      on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                                    ].join(" ")}
                                    title="Toggle day"
                                  >
                                    {lbl}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ))}
                    {reminders.length === 0 ? (
                      <div className="text-sm text-slate-600">No reminders. Add one to get notifications.</div>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="text-sm font-extrabold text-slate-900">Insights</div>
            {insightsQuery.isLoading ? <div className="mt-3"><Loader label="Checking insights..." /></div> : null}
            {insightsQuery.error ? (
              <div className="mt-3">
                <EmptyState variant="error" title="Failed to load insights" description={parseApiError(insightsQuery.error)} />
              </div>
            ) : null}
            {!insightsQuery.isLoading && !insightsQuery.error && insights.length === 0 ? (
              <div className="mt-3 text-sm text-slate-600">No insights right now. Keep logging vitals to get trend warnings.</div>
            ) : null}
            <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
              {insights.map((x) => (
                <div key={x.key} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs font-black uppercase tracking-wide text-slate-700">
                    {String(x.severity || "info")}
                  </div>
                  <div className="mt-1 text-sm font-extrabold text-slate-900">{x.title}</div>
                  <div className="mt-2 text-sm text-slate-700">{x.body}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </PageContainer>
  );
}

