import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useBeforeUnload } from "react-router-dom";

import { Button } from "../../components/Button.jsx";
import { SuggestionCombo } from "../../components/SuggestionCombo.jsx";
import { TextInput } from "../../components/TextInput.jsx";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";
import { createMedicalRecord } from "../../services/doctorApi.js";

import {
  ALLERGY_SUGGESTIONS,
  COMMON_STRENGTH_SUGGESTIONS,
  DIAGNOSIS_SUGGESTIONS,
  DURATION_SUGGESTIONS,
  FREQUENCY_SUGGESTIONS,
  SYMPTOM_SUGGESTIONS,
  TESTS_SUGGESTIONS,
  WARNINGS_SUGGESTIONS,
  normalizeMedicineRow,
  parseVitalsFromForm,
  validateDiagnosisIcd,
  validateFollowUpDate,
} from "../../utils/medicalRecordForm.js";

export function CreateRecordModal({ patientId, onClose, onSuccess }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    diagnosis: "",
    diagnosisIcd: "",
    allergies: "",
    warnings: "",
    symptoms: "",
    tests: "",
    notes: "",
    visitType: "in_person",
    severity: "low",
    followUpDate: "",
    vitals: {
      bpSystolic: "",
      bpDiastolic: "",
      sugarMgDl: "",
      pulseBpm: "",
      temperatureC: "",
      spo2Percent: "",
    },
  });

  const [medicines, setMedicines] = useState([
    {
      name: "",
      dosageForm: "tablet",
      strength: "",
      route: "oral",
      dosage: "",
      frequency: "",
      timing: "",
      withFood: "",
      totalQuantity: "",
      refills: 0,
      prn: false,
      prnReason: "",
      prnMaxPerDay: 0,
      prnMinGapHours: 0,
      prnMaxDailyDose: "",
      duration: "",
      notes: "",
    },
  ]);

  const addMedicine = () =>
    setMedicines([
      ...medicines,
      {
        name: "",
        dosageForm: "tablet",
        strength: "",
        route: "oral",
        dosage: "",
        frequency: "",
        timing: "",
        withFood: "",
        totalQuantity: "",
        refills: 0,
        prn: false,
        prnReason: "",
        prnMaxPerDay: 0,
        prnMinGapHours: 0,
        prnMaxDailyDose: "",
        duration: "",
        notes: "",
      },
    ]);
  const removeMedicine = (idx) => setMedicines(medicines.filter((_, i) => i !== idx));
  const updateMedicine = (idx, field, val) => {
    const next = [...medicines];
    next[idx][field] = val;
    setMedicines(next);
  };

  const updateVitals = (field, val) => {
    setForm((s) => ({ ...s, vitals: { ...s.vitals, [field]: val } }));
  };

  const isDirty = useMemo(() => {
    const v = form.vitals;
    if (Object.values(v).some((x) => String(x ?? "").trim() !== "")) return true;
    if (
      String(form.diagnosis || "").trim() ||
      String(form.diagnosisIcd || "").trim() ||
      String(form.symptoms || "").trim() ||
      String(form.tests || "").trim() ||
      String(form.allergies || "").trim() ||
      String(form.warnings || "").trim() ||
      String(form.notes || "").trim() ||
      String(form.followUpDate || "").trim()
    ) {
      return true;
    }
    if (form.visitType !== "in_person" || form.severity !== "low") return true;
    const medDirty =
      medicines.length > 1 ||
      medicines.some(
        (m) =>
          String(m.name || "").trim() ||
          String(m.strength || "").trim() ||
          String(m.dosage || "").trim() ||
          String(m.frequency || "").trim() ||
          String(m.timing || "").trim() ||
          String(m.duration || "").trim() ||
          String(m.notes || "").trim() ||
          String(m.totalQuantity || "").trim() ||
          String(m.prnReason || "").trim() ||
          String(m.prnMaxDailyDose || "").trim() ||
          m.prn ||
          Number(m.refills ?? 0) > 0,
      );
    return medDirty;
  }, [form, medicines]);

  useBeforeUnload(
    useCallback(
      (e) => {
        if (!isDirty || loading) return;
        e.preventDefault();
      },
      [isDirty, loading],
    ),
  );

  const requestClose = () => {
    if (!isDirty || loading) {
      onClose?.();
      return;
    }
    if (window.confirm("Discard unsaved consultation details?")) onClose?.();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!String(form.diagnosis || "").trim()) return setError("Diagnosis is required");

    const icd = validateDiagnosisIcd(form.diagnosisIcd);
    if (!icd.ok) return setError(icd.message || "Invalid ICD code");

    const { vitals: vitalsPayload, errors: vitalErrors } = parseVitalsFromForm(form.vitals);
    if (vitalErrors.length) return setError(vitalErrors[0]);

    const fu = validateFollowUpDate(form.followUpDate);
    if (!fu.ok) return setError(fu.message || "Invalid follow-up date");

    const meds = medicines.map(normalizeMedicineRow).filter((m) => m && m.name.length > 0);

    setLoading(true);
    setError("");
    try {
      await createMedicalRecord({
        patientId,
        diagnosis: String(form.diagnosis).trim(),
        diagnosisIcd: icd.value,
        symptoms: String(form.symptoms ?? "").trim(),
        tests: String(form.tests ?? "").trim(),
        allergies: String(form.allergies ?? "").trim(),
        warnings: String(form.warnings ?? "").trim(),
        notes: String(form.notes ?? "").trim(),
        visitType: form.visitType,
        severity: form.severity,
        followUpDate: form.followUpDate || undefined,
        vitals: vitalsPayload,
        medicines: meds,
      });
      onSuccess?.();
      onClose?.();
    } catch (err) {
      setError(parseApiError(err, "Failed to create record"));
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 sm:p-6 overflow-hidden animate-fade-in">
      <div className="flex max-h-[90vh] min-h-0 w-full max-w-4xl flex-col rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-200">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white shrink-0 z-10">
          <h2 className="text-lg font-bold text-slate-900">New Medical Consultation</h2>
          <button
            type="button"
            onClick={requestClose}
            className="p-2 hover:bg-slate-100 rounded-full transition-colors active:scale-[0.96]"
          >
            <svg className="w-5 h-5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="min-h-0 flex-1 space-y-8 overflow-y-auto overscroll-contain sidebar-scroll bg-slate-50/30 p-6"
        >
          {error ? (
            <div className="rounded-2xl border border-hb-danger-border bg-hb-danger-subtle p-4 text-sm font-bold text-hb-danger">
              {error}
            </div>
          ) : null}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-widest text-indigo-600">Clinical Data</h3>
              <SuggestionCombo
                label="Diagnosis"
                required
                value={form.diagnosis}
                onChange={(e) => setForm((s) => ({ ...s, diagnosis: e.target.value }))}
                placeholder="Choose or type…"
                suggestions={DIAGNOSIS_SUGGESTIONS}
              />
              <TextInput
                label="Diagnosis ICD code (optional)"
                value={form.diagnosisIcd}
                onChange={(e) => setForm((s) => ({ ...s, diagnosisIcd: e.target.value }))}
                placeholder="e.g. J02.9"
              />
              <SuggestionCombo
                label="Symptoms"
                value={form.symptoms}
                onChange={(e) => setForm((s) => ({ ...s, symptoms: e.target.value }))}
                placeholder="Pick from list or type…"
                suggestions={SYMPTOM_SUGGESTIONS}
              />
              <SuggestionCombo
                label="Tests / investigations (optional)"
                value={form.tests}
                onChange={(e) => setForm((s) => ({ ...s, tests: e.target.value }))}
                placeholder="Common labs & imaging…"
                suggestions={TESTS_SUGGESTIONS}
              />
              <SuggestionCombo
                label="Allergies (optional)"
                value={form.allergies}
                onChange={(e) => setForm((s) => ({ ...s, allergies: e.target.value }))}
                placeholder="Pick or type…"
                suggestions={ALLERGY_SUGGESTIONS}
              />

              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-slate-500 uppercase">Quick advice (optional)</label>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const v = e.target.value;
                    if (!v) return;
                    setForm((s) => ({
                      ...s,
                      warnings: s.warnings ? `${String(s.warnings).trim()}; ${v}` : v,
                    }));
                    e.target.value = "";
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white p-2 text-sm text-slate-700"
                >
                  <option value="">Add common advice…</option>
                  {WARNINGS_SUGGESTIONS.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </div>

              <TextInput
                label="Warnings / Advice (optional)"
                value={form.warnings}
                onChange={(e) => setForm((s) => ({ ...s, warnings: e.target.value }))}
                placeholder="Free text — combined with quick picks above"
              />

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-2">Visit Notes</label>
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm((s) => ({ ...s, notes: e.target.value }))}
                  className="w-full h-32 rounded-2xl border border-slate-200 bg-white p-4 text-sm focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 outline-none transition-all"
                  placeholder="Describe clinical findings..."
                />
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-widest text-emerald-600">Patient Vitals</h3>
              <div className="grid grid-cols-2 gap-3">
                <TextInput
                  label="BP Systolic"
                  value={form.vitals.bpSystolic}
                  onChange={(e) => updateVitals("bpSystolic", e.target.value)}
                  placeholder="120"
                  type="number"
                  min={0}
                  max={400}
                  inputMode="numeric"
                />
                <TextInput
                  label="BP Diastolic"
                  value={form.vitals.bpDiastolic}
                  onChange={(e) => updateVitals("bpDiastolic", e.target.value)}
                  placeholder="80"
                  type="number"
                  min={0}
                  max={300}
                  inputMode="numeric"
                />
                <TextInput
                  label="Sugar (mg/dL)"
                  value={form.vitals.sugarMgDl}
                  onChange={(e) => updateVitals("sugarMgDl", e.target.value)}
                  placeholder="90"
                  type="number"
                  min={0}
                  max={2000}
                  inputMode="numeric"
                />
                <TextInput
                  label="Pulse (BPM)"
                  value={form.vitals.pulseBpm}
                  onChange={(e) => updateVitals("pulseBpm", e.target.value)}
                  placeholder="72"
                  type="number"
                  min={0}
                  max={400}
                  inputMode="numeric"
                />
                <TextInput
                  label="Temp (°C)"
                  value={form.vitals.temperatureC}
                  onChange={(e) => updateVitals("temperatureC", e.target.value)}
                  placeholder="37.0"
                  type="number"
                  min={30}
                  max={45}
                  step={0.1}
                  inputMode="decimal"
                />
                <TextInput
                  label="SpO2 (%)"
                  value={form.vitals.spo2Percent}
                  onChange={(e) => updateVitals("spo2Percent", e.target.value)}
                  placeholder="98"
                  type="number"
                  min={0}
                  max={100}
                  inputMode="numeric"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-500 uppercase">Consultation Type</label>
                  <select
                    value={form.visitType}
                    onChange={(e) => setForm((s) => ({ ...s, visitType: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 p-2 text-sm"
                  >
                    <option value="in_person">In-person</option>
                    <option value="online">Online</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-500 uppercase">Severity</label>
                  <select
                    value={form.severity}
                    onChange={(e) => setForm((s) => ({ ...s, severity: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 p-2 text-sm"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
              </div>

              <TextInput
                label="Follow-up Date"
                type="date"
                value={form.followUpDate}
                onChange={(e) => setForm((s) => ({ ...s, followUpDate: e.target.value }))}
              />
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-widest text-indigo-600">Prescription / Medications</h3>
              <button
                type="button"
                onClick={addMedicine}
                className="text-xs font-bold text-indigo-600 bg-indigo-50 px-3 py-1 rounded-lg border border-indigo-100 hover:bg-indigo-100 transition-all"
              >
                + Add Medicine
              </button>
            </div>

            <div className="space-y-4">
              {medicines.map((m, i) => (
                <div
                  key={i}
                  className="group relative rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:bg-slate-50/50"
                >
                  {medicines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeMedicine(i)}
                      className="absolute top-3 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-rose-50 text-rose-600 hover:bg-rose-100 transition-colors"
                      title="Remove Medicine"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  )}

                  <div className="space-y-4 pt-2">
                    {/* Row 1: Name, Form, Dosage, Frequency, Strength */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-4">
                      <div className="sm:col-span-2">
                        <TextInput
                          label="Medicine Name"
                          value={m.name}
                          onChange={(e) => updateMedicine(i, "name", e.target.value)}
                          placeholder="Paracetamol"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="block text-left text-[11px] font-bold text-slate-500 uppercase">Form</label>
                        <select
                          value={m.dosageForm || ""}
                          onChange={(e) => updateMedicine(i, "dosageForm", e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 transition-all"
                        >
                          <option value="">—</option>
                          <option value="tablet">Tablet</option>
                          <option value="capsule">Capsule</option>
                          <option value="syrup">Syrup</option>
                          <option value="drops">Drops</option>
                          <option value="inhaler">Inhaler</option>
                          <option value="injection">Injection</option>
                          <option value="cream">Cream/Ointment</option>
                        </select>
                      </div>
                      <TextInput
                        label="Dosage"
                        value={m.dosage}
                        onChange={(e) => updateMedicine(i, "dosage", e.target.value)}
                        placeholder="500mg"
                      />
                      <SuggestionCombo
                        label="Frequency"
                        labelVariant="compact"
                        value={m.frequency}
                        suggestions={FREQUENCY_SUGGESTIONS}
                        onChange={(e) => updateMedicine(i, "frequency", e.target.value)}
                        placeholder="Pick or type…"
                      />
                      <SuggestionCombo
                        label="Strength"
                        labelVariant="compact"
                        value={m.strength || ""}
                        suggestions={COMMON_STRENGTH_SUGGESTIONS}
                        onChange={(e) => updateMedicine(i, "strength", e.target.value)}
                        placeholder="e.g. 500 mg / 5"
                      />
                    </div>

                    {/* Row 2: Timing & Duration */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-slate-100 pt-3">
                      <div>
                        <TextInput
                          label="Timing"
                          value={m.timing}
                          onChange={(e) => updateMedicine(i, "timing", e.target.value)}
                          placeholder="morning, night"
                        />
                        <div className="mt-2 flex flex-wrap gap-2">
                          {["morning", "afternoon", "night"].map((chip) => {
                            const parts = String(m.timing || "")
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean);
                            const active = parts.includes(chip);
                            return (
                              <button
                                key={chip}
                                type="button"
                                className={`rounded-full px-3 py-1 text-[11px] font-bold border transition-all ${
                                  active
                                    ? "bg-indigo-600 border-indigo-600 text-white"
                                    : "bg-white border-slate-200 text-slate-700 hover:border-indigo-300"
                                }`}
                                onClick={() => {
                                  const current = String(m.timing || "")
                                    .split(",")
                                    .map((s) => s.trim())
                                    .filter(Boolean);
                                  const set = new Set(current);
                                  if (set.has(chip)) set.delete(chip);
                                  else set.add(chip);
                                  updateMedicine(i, "timing", Array.from(set).join(", "));
                                }}
                              >
                                {chip}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div>
                        <SuggestionCombo
                          label="Duration"
                          labelVariant="compact"
                          value={m.duration}
                          suggestions={DURATION_SUGGESTIONS}
                          onChange={(e) => updateMedicine(i, "duration", e.target.value)}
                          placeholder="Pick or type…"
                        />
                      </div>
                    </div>

                    {/* Row 3: Food, Route, Notes */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-slate-100 pt-3">
                      <div className="space-y-1.5">
                        <label className="block text-left text-[11px] font-bold text-slate-500 uppercase">Food</label>
                        <select
                          value={m.withFood || ""}
                          onChange={(e) => updateMedicine(i, "withFood", e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 transition-all"
                        >
                          <option value="">—</option>
                          <option value="after_food">After food</option>
                          <option value="before_food">Before food</option>
                          <option value="with_food">With food</option>
                          <option value="empty_stomach">Empty stomach</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label className="block text-left text-[11px] font-bold text-slate-500 uppercase">Route</label>
                        <select
                          value={m.route || ""}
                          onChange={(e) => updateMedicine(i, "route", e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 transition-all"
                        >
                          <option value="">—</option>
                          <option value="oral">Oral</option>
                          <option value="topical">Topical</option>
                          <option value="inhalation">Inhalation</option>
                          <option value="injection">Injection</option>
                        </select>
                      </div>
                      <TextInput
                        label="Notes"
                        value={m.notes}
                        onChange={(e) => updateMedicine(i, "notes", e.target.value)}
                        placeholder="e.g. avoid alcohol"
                      />
                    </div>

                    {/* Row 4: Total quantity, Refills, PRN */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4 border-t border-slate-100 pt-3">
                      <TextInput
                        label="Total quantity"
                        value={m.totalQuantity || ""}
                        onChange={(e) => updateMedicine(i, "totalQuantity", e.target.value)}
                        placeholder="e.g. 30 tablets"
                      />
                      <TextInput
                        label="Refills"
                        type="number"
                        value={String(m.refills ?? 0)}
                        onChange={(e) => updateMedicine(i, "refills", e.target.value)}
                        placeholder="0"
                      />
                      <div className="space-y-1.5">
                        <label className="block text-left text-[11px] font-bold text-slate-500 uppercase">PRN (As Needed)</label>
                        <select
                          value={m.prn ? "yes" : "no"}
                          onChange={(e) => updateMedicine(i, "prn", e.target.value === "yes")}
                          className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 transition-all"
                        >
                          <option value="no">No</option>
                          <option value="yes">Yes</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <TextInput
                          label="PRN reason"
                          value={m.prnReason || ""}
                          onChange={(e) => updateMedicine(i, "prnReason", e.target.value)}
                          placeholder="e.g. for pain/fever"
                        />
                      </div>
                    </div>

                    {m.prn ? (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl bg-slate-50 p-4 mt-2">
                        <TextInput
                          label="PRN max per day"
                          type="number"
                          value={String(m.prnMaxPerDay ?? 0)}
                          onChange={(e) => updateMedicine(i, "prnMaxPerDay", e.target.value)}
                          placeholder="e.g. 3"
                        />
                        <TextInput
                          label="PRN min gap (hours)"
                          type="number"
                          value={String(m.prnMinGapHours ?? 0)}
                          onChange={(e) => updateMedicine(i, "prnMinGapHours", e.target.value)}
                          placeholder="e.g. 6"
                        />
                        <TextInput
                          label="PRN max daily dose"
                          value={m.prnMaxDailyDose || ""}
                          onChange={(e) => updateMedicine(i, "prnMaxDailyDose", e.target.value)}
                          placeholder="e.g. 1500 mg/day"
                        />
                      </div>
                    ) : null}

                    {m.prn && (String(m.frequency || "").trim() || String(m.timing || "").trim()) ? (
                      <div className="rounded-xl border border-hb-warning-border bg-hb-warning-subtle px-4 py-3 text-xs font-semibold text-hb-warning">
                        PRN medicine usually shouldn’t have a fixed schedule. Clear Frequency/Timing, or turn off PRN.
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </form>

        <div className="px-6 py-4 border-t border-slate-100 bg-white flex flex-wrap items-center justify-end gap-3 shrink-0 z-10">
          <Button fullWidth={false} type="button" variant="ghost" onClick={requestClose} disabled={loading}>
            Cancel
          </Button>
          <Button fullWidth={false} type="submit" onClick={handleSubmit} loading={loading} className="px-8 shadow-lg shadow-indigo-100 font-bold">
            Create Record & PDF
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}

