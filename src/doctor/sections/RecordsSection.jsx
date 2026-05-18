import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBeforeUnload } from "react-router-dom";
import { Loader } from "../../components/Loader.jsx";
import { Button } from "../../components/Button.jsx";
import { TextInput } from "../../components/TextInput.jsx";
import { SuggestionCombo } from "../../components/SuggestionCombo.jsx";
import { VitalsTrend } from "../../components/VitalsTrend.jsx";
import { createMedicalRecord, searchPatientsForDoctor, fetchDoctorPatientRecords } from "../../services/doctorApi.js";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";
import { filterAndRank } from "../../utils/searchRank.js";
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
import { Search, Activity, Plus, ChevronRight, Zap, Paperclip, History } from "lucide-react";
import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";

export function RecordsSection() {
  const [state, setState] = useState({ loading: false, error: "", ok: "" });
  const [patientQuery, setPatientQuery] = useState("");
  const [patientResults, setPatientResults] = useState([]);
  const [patientLoading, setPatientLoading] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [patientHistory, setPatientHistory] = useState([]);
  const patientSearchReqRef = useRef(0);

  const [diagnosis, setDiagnosis] = useState("");
  const [diagnosisIcd, setDiagnosisIcd] = useState("");
  const [symptoms, setSymptoms] = useState("");
  const [tests, setTests] = useState("");
  const [notes, setNotes] = useState("");
  const [allergies, setAllergies] = useState("");
  const [warnings, setWarnings] = useState("");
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
  const [visitType, setVisitType] = useState("in_person");
  const [severity, setSeverity] = useState("low");
  const [followUpDate, setFollowUpDate] = useState("");
  const [vitals, setVitals] = useState({
    bpSystolic: "",
    bpDiastolic: "",
    sugarMgDl: "",
    pulseBpm: "",
    temperatureC: "",
    spo2Percent: "",
  });
  const [files, setFiles] = useState([]);

  const isDirty = useMemo(() => {
    if (String(patientQuery || "").trim()) return true;
    const v = vitals;
    if (Object.values(v).some((x) => String(x ?? "").trim() !== "")) return true;
    if (
      String(diagnosis || "").trim() ||
      String(diagnosisIcd || "").trim() ||
      String(symptoms || "").trim() ||
      String(tests || "").trim() ||
      String(notes || "").trim() ||
      String(allergies || "").trim() ||
      String(warnings || "").trim() ||
      String(followUpDate || "").trim()
    ) {
      return true;
    }
    if (visitType !== "in_person" || severity !== "low") return true;
    if (files.length > 0) return true;
    const medDirty =
      medicines.length > 1 ||
      medicines.some((m) =>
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
        Number(m.refills ?? 0) > 0
      );
    return medDirty;
  }, [
    patientQuery,
    vitals,
    diagnosis,
    diagnosisIcd,
    symptoms,
    tests,
    notes,
    allergies,
    warnings,
    followUpDate,
    visitType,
    severity,
    files,
    medicines,
  ]);

  useBeforeUnload(
    useCallback(
      (e) => {
        if (!isDirty || state.loading) return;
        e.preventDefault();
      },
      [isDirty, state.loading]
    )
  );

  const searchPatients = async (q) => {
    const query = String(q || "").trim();
    if (!query) {
      setPatientResults([]);
      return;
    }
    setPatientLoading(true);
    try {
      const reqId = (patientSearchReqRef.current += 1);
      const items = await searchPatientsForDoctor({ search: query, limit: 30 });
      if (reqId !== patientSearchReqRef.current) return;
      const list = Array.isArray(items) ? items : [];
      const ranked = filterAndRank(
        list,
        query,
        (p) => [p?.name, p?.email, p?.phone, p?.city, p?.userId, p?._id, p?.id],
        { limit: 10 }
      );
      setPatientResults(ranked);
    } catch {
      setPatientResults([]);
    } finally {
      setPatientLoading(false);
    }
  };

  useEffect(() => {
    if (selectedPatient) {
       const pid = selectedPatient.userId ?? selectedPatient._id ?? selectedPatient.id;
       fetchDoctorPatientRecords(pid, { limit: 10 }).then(res => {
          setPatientHistory(res.records || []);
       }).catch(() => setPatientHistory([]));
    } else {
       setPatientHistory([]);
    }
  }, [selectedPatient]);

  const submit = async (e) => {
    if (e) e.preventDefault();
    setState({ loading: false, error: "", ok: "" });
    if (!selectedPatient) {
      setState({ loading: false, error: "Please select a patient first.", ok: "" });
      return;
    }
    if (!diagnosis.trim()) {
      setState({ loading: false, error: "Diagnosis is required.", ok: "" });
      return;
    }
    const icd = validateDiagnosisIcd(diagnosisIcd);
    if (!icd.ok) {
      setState({ loading: false, error: icd.message || "Invalid ICD code", ok: "" });
      return;
    }
    const { vitals: vitalsPayload, errors: vitalErrors } = parseVitalsFromForm(vitals);
    if (vitalErrors.length) {
      setState({ loading: false, error: vitalErrors[0], ok: "" });
      return;
    }
    const fu = validateFollowUpDate(followUpDate);
    if (!fu.ok) {
      setState({ loading: false, error: fu.message || "Invalid follow-up date", ok: "" });
      return;
    }
    setState({ loading: true, error: "", ok: "" });
    try {
      const patientId = String(selectedPatient.userId ?? selectedPatient._id ?? selectedPatient.id);
      const fd = new FormData();
      fd.append("patientId", patientId);
      fd.append("diagnosis", diagnosis.trim());
      fd.append("diagnosisIcd", icd.value);
      fd.append("symptoms", symptoms.trim());
      fd.append("tests", tests.trim());
      fd.append("allergies", allergies.trim());
      fd.append("warnings", warnings.trim());
      fd.append("notes", notes.trim() || "");
      const medsArray = Array.isArray(medicines)
        ? medicines.map(normalizeMedicineRow).filter((m) => m && m.name.length > 0)
        : [];
      fd.append("medicines", JSON.stringify(medsArray));
      fd.append("visitType", visitType);
      fd.append("severity", severity);
      if (followUpDate) fd.append("followUpDate", followUpDate);
      fd.append("vitals", JSON.stringify(vitalsPayload));
      for (const f of files) fd.append("files", f);

      await createMedicalRecord(fd);
      setDiagnosis(""); setDiagnosisIcd(""); setSymptoms(""); setTests(""); setAllergies(""); setWarnings(""); setNotes("");
      setMedicines([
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
      setVisitType("in_person"); setSeverity("low"); setFollowUpDate("");
      setVitals({ bpSystolic: "", bpDiastolic: "", sugarMgDl: "", pulseBpm: "", temperatureC: "", spo2Percent: "" });
      setFiles([]); setSelectedPatient(null); setPatientQuery(""); setPatientResults([]);
      setState({ loading: false, error: "", ok: "Record created successfully!" });
    } catch (err) {
      setState({ loading: false, error: parseApiError(err, "Failed to create record"), ok: "" });
    }
  };

  return (
    <PageContainer className={["space-y-5 animate-fade-in", selectedPatient ? "pb-28 lg:pb-0" : ""].join(" ").trim()}>
      <SectionHeader
        eyebrow="Medical Records"
        title="New Consultation"
        subtitle="Create a new consultation record for a patient."
      />

       {state.error ? (
         <div className="rounded-xl border border-hb-danger-border bg-hb-danger-subtle px-4 py-3 text-sm font-medium text-hb-danger">
           {state.error}
         </div>
       ) : null}
       {state.ok ? (
         <div className="rounded-xl border border-hb-success-border bg-hb-success-subtle p-3 text-sm font-medium text-hb-success">{state.ok}</div>
       ) : null}

       <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
             {/* Patient Search & Core Form */}
             <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm overflow-visible">
                <div className="relative mb-5">
                   <label className="text-xs font-medium text-slate-600 mb-1.5 block">Patient Search</label>
                   <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input 
                        type="text" 
                        value={patientQuery}
                        onChange={e => {
                           setPatientQuery(e.target.value);
                           setSelectedPatient(null);
                           void searchPatients(e.target.value);
                        }}
                        placeholder="Search by name or ID..."
                        className="w-full h-10 bg-white border border-slate-200 rounded-lg pl-10 pr-4 text-sm text-slate-800 outline-none focus:ring-2 focus:border-violet-500 focus:ring-violet-50 shadow-sm transition-all duration-300"
                      />
                      {patientLoading && <div className="absolute right-4 top-1/2 -translate-y-1/2"><Loader size="sm" /></div>}
                   </div>
                   
                   {patientQuery && !selectedPatient && patientResults.length > 0 && (
                      <div className="absolute left-0 right-0 top-full z-[100] mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                         <div className="divide-y divide-slate-100">
                            {patientResults.map((p) => (
                               <button
                                 key={p.userId || p.id}
                                 onClick={() => { setSelectedPatient(p); setPatientQuery(p.name); setPatientResults([]); }}
                                 className="w-full px-4 py-3 flex items-center justify-between hover:bg-slate-50 transition-all duration-300 text-left group"
                               >
                                  <div>
                                     <div className="text-sm font-semibold text-slate-900 group-hover:text-indigo-700">{p.name}</div>
                                     <div className="text-xs text-slate-400 mt-0.5">{p.email}</div>
                                  </div>
                                  <Plus className="w-4 h-4 text-slate-300 group-hover:text-indigo-600 transition-colors duration-300" />
                               </button>
                            ))}
                         </div>
                      </div>
                   )}
                </div>

                <div className="space-y-4">
                   <SuggestionCombo label="Primary Diagnosis" value={diagnosis} onChange={e => setDiagnosis(e.target.value)} placeholder="Choose or type…" suggestions={DIAGNOSIS_SUGGESTIONS} />
                   <TextInput label="Diagnosis ICD code (optional)" value={diagnosisIcd} onChange={e => setDiagnosisIcd(e.target.value)} placeholder="e.g. E11.9" />
                   
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <SuggestionCombo label="Chief Symptoms" value={symptoms} onChange={e => setSymptoms(e.target.value)} placeholder="Pick or type…" suggestions={SYMPTOM_SUGGESTIONS} />
                      <SuggestionCombo label="Diagnostic Tests" value={tests} onChange={e => setTests(e.target.value)} placeholder="Common labs & imaging…" suggestions={TESTS_SUGGESTIONS} />
                   </div>
                   
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <SuggestionCombo label="Allergies (optional)" value={allergies} onChange={e => setAllergies(e.target.value)} placeholder="Pick or type…" suggestions={ALLERGY_SUGGESTIONS} />
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-slate-600 block">Quick advice (optional)</label>
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            const v = e.target.value;
                            if (!v) return;
                            setWarnings((w) => (w ? `${String(w).trim()}; ${v}` : v));
                            e.target.value = "";
                          }}
                          className="w-full h-10 bg-white border border-slate-200 rounded-lg px-3 text-sm shadow-sm"
                        >
                          <option value="">Add common advice…</option>
                          {WARNINGS_SUGGESTIONS.map((w) => (
                            <option key={w} value={w}>
                              {w}
                            </option>
                          ))}
                        </select>
                      </div>
                   </div>
                   <TextInput label="Warnings / Advice (optional)" value={warnings} onChange={e => setWarnings(e.target.value)} placeholder="Free text — combined with quick picks above" />

                   <div className="space-y-2">
                      <label className="text-xs font-medium text-slate-600">Medicines</label>
                      <div className="space-y-3">
                        {medicines.map((m, idx) => (
                          <div key={idx} className="overflow-visible rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                              <TextInput
                                label="Medicine name"
                                value={m.name}
                                onChange={(e) => {
                                  const next = [...medicines];
                                  next[idx] = { ...next[idx], name: e.target.value };
                                  setMedicines(next);
                                }}
                                placeholder="e.g. Metformin"
                              />
                              <label className="block text-left">
                                <span className="mb-1 block text-sm font-medium text-slate-700">Dosage form</span>
                                <select
                                  value={m.dosageForm || ""}
                                  onChange={(e) => {
                                    const next = [...medicines];
                                    next[idx] = { ...next[idx], dosageForm: e.target.value };
                                    setMedicines(next);
                                  }}
                                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400 focus:ring-4 focus:ring-slate-100"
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
                              </label>
                              <TextInput
                                label="Dosage"
                                value={m.dosage}
                                onChange={(e) => {
                                  const next = [...medicines];
                                  next[idx] = { ...next[idx], dosage: e.target.value };
                                  setMedicines(next);
                                }}
                                placeholder="e.g. 500 mg"
                              />
                            </div>
                            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                              <SuggestionCombo
                                label="Strength"
                                value={m.strength || ""}
                                suggestions={COMMON_STRENGTH_SUGGESTIONS}
                                onChange={(e) => {
                                  const next = [...medicines];
                                  next[idx] = { ...next[idx], strength: e.target.value };
                                  setMedicines(next);
                                }}
                                placeholder="e.g. 500 mg / 5 mg/ml"
                              />
                              <label className="block text-left">
                                <span className="mb-1 block text-sm font-medium text-slate-700">PRN (as needed)</span>
                                <select
                                  value={m.prn ? "yes" : "no"}
                                  onChange={(e) => {
                                    const isPrn = e.target.value === "yes";
                                    const next = [...medicines];
                                    next[idx] = { ...next[idx], prn: isPrn };
                                    setMedicines(next);
                                  }}
                                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400 focus:ring-4 focus:ring-slate-100"
                                >
                                  <option value="no">No</option>
                                  <option value="yes">Yes</option>
                                </select>
                              </label>
                              <TextInput
                                label="PRN reason"
                                value={m.prnReason || ""}
                                onChange={(e) => {
                                  const next = [...medicines];
                                  next[idx] = { ...next[idx], prnReason: e.target.value };
                                  setMedicines(next);
                                }}
                                placeholder="e.g. for fever/pain"
                              />
                            </div>
                            {m.prn ? (
                              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                                <TextInput
                                  label="PRN max per day"
                                  type="number"
                                  value={String(m.prnMaxPerDay ?? 0)}
                                  onChange={(e) => {
                                    const next = [...medicines];
                                    next[idx] = { ...next[idx], prnMaxPerDay: e.target.value };
                                    setMedicines(next);
                                  }}
                                  placeholder="e.g. 3"
                                />
                                <TextInput
                                  label="PRN min gap (hours)"
                                  type="number"
                                  value={String(m.prnMinGapHours ?? 0)}
                                  onChange={(e) => {
                                    const next = [...medicines];
                                    next[idx] = { ...next[idx], prnMinGapHours: e.target.value };
                                    setMedicines(next);
                                  }}
                                  placeholder="e.g. 6"
                                />
                                <TextInput
                                  label="PRN max daily dose"
                                  value={m.prnMaxDailyDose || ""}
                                  onChange={(e) => {
                                    const next = [...medicines];
                                    next[idx] = { ...next[idx], prnMaxDailyDose: e.target.value };
                                    setMedicines(next);
                                  }}
                                  placeholder="e.g. 1500 mg/day"
                                />
                              </div>
                            ) : null}
                            {m.prn && (String(m.frequency || "").trim() || String(m.timing || "").trim()) ? (
                              <div className="mt-3 rounded-xl border border-hb-warning-border bg-hb-warning-subtle px-3 py-2 text-xs font-semibold text-hb-warning">
                                PRN medicine usually shouldn’t have a fixed schedule. Clear Frequency/Timing, or turn off PRN.
                              </div>
                            ) : null}
                            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                              <SuggestionCombo
                                label="Frequency"
                                value={m.frequency}
                                suggestions={FREQUENCY_SUGGESTIONS}
                                onChange={(e) => {
                                  const next = [...medicines];
                                  next[idx] = { ...next[idx], frequency: e.target.value };
                                  setMedicines(next);
                                }}
                                placeholder="Pick or type…"
                              />
                              <TextInput
                                label="Timing"
                                value={m.timing}
                                onChange={(e) => {
                                  const next = [...medicines];
                                  next[idx] = { ...next[idx], timing: e.target.value };
                                  setMedicines(next);
                                }}
                                placeholder="e.g. morning, night"
                              />
                              <div className="md:col-span-3 -mt-1 flex flex-wrap gap-2">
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
                                        const nextTiming = Array.from(set).join(", ");
                                        const next = [...medicines];
                                        next[idx] = { ...next[idx], timing: nextTiming };
                                        setMedicines(next);
                                      }}
                                    >
                                      {chip}
                                    </button>
                                  );
                                })}
                              </div>
                              <SuggestionCombo
                                label="Duration"
                                value={m.duration}
                                suggestions={DURATION_SUGGESTIONS}
                                onChange={(e) => {
                                  const next = [...medicines];
                                  next[idx] = { ...next[idx], duration: e.target.value };
                                  setMedicines(next);
                                }}
                                placeholder="Pick or type…"
                              />
                            </div>
                            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                              <TextInput
                                label="Total quantity"
                                value={m.totalQuantity || ""}
                                onChange={(e) => {
                                  const next = [...medicines];
                                  next[idx] = { ...next[idx], totalQuantity: e.target.value };
                                  setMedicines(next);
                                }}
                                placeholder="e.g. 30 tablets"
                              />
                              <TextInput
                                label="Refills"
                                type="number"
                                value={String(m.refills ?? 0)}
                                onChange={(e) => {
                                  const next = [...medicines];
                                  next[idx] = { ...next[idx], refills: e.target.value };
                                  setMedicines(next);
                                }}
                                placeholder="0"
                              />
                            </div>
                            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                              <label className="block text-left">
                                <span className="mb-1 block text-sm font-medium text-slate-700">Route</span>
                                <select
                                  value={m.route || ""}
                                  onChange={(e) => {
                                    const next = [...medicines];
                                    next[idx] = { ...next[idx], route: e.target.value };
                                    setMedicines(next);
                                  }}
                                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400 focus:ring-4 focus:ring-slate-100"
                                >
                                  <option value="">—</option>
                                  <option value="oral">Oral</option>
                                  <option value="topical">Topical</option>
                                  <option value="inhalation">Inhalation</option>
                                  <option value="injection">Injection</option>
                                </select>
                              </label>
                              <label className="block text-left">
                                <span className="mb-1 block text-sm font-medium text-slate-700">Food instruction</span>
                                <select
                                  value={m.withFood || ""}
                                  onChange={(e) => {
                                    const next = [...medicines];
                                    next[idx] = { ...next[idx], withFood: e.target.value };
                                    setMedicines(next);
                                  }}
                                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400 focus:ring-4 focus:ring-slate-100"
                                >
                                  <option value="">—</option>
                                  <option value="after_food">After food</option>
                                  <option value="before_food">Before food</option>
                                  <option value="with_food">With food</option>
                                  <option value="empty_stomach">Empty stomach</option>
                                </select>
                              </label>
                              <TextInput
                                label="Notes"
                                value={m.notes}
                                onChange={(e) => {
                                  const next = [...medicines];
                                  next[idx] = { ...next[idx], notes: e.target.value };
                                  setMedicines(next);
                                }}
                                placeholder="e.g. avoid alcohol"
                              />
                            </div>
                            <div className="mt-3 flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setMedicines((prev) => prev.filter((_, i) => i !== idx));
                                }}
                                disabled={medicines.length <= 1}
                                className="rounded-lg border border-hb-danger-border bg-white px-3 py-1.5 text-xs font-semibold text-hb-danger hover:bg-hb-danger-subtle disabled:opacity-60"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            setMedicines((prev) => [
                              ...prev,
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
                            ])
                          }
                          className="w-full rounded-xl border-2 border-dashed border-slate-200 bg-white px-4 py-3 text-xs font-semibold text-slate-600 hover:border-indigo-400 hover:text-indigo-800"
                        >
                          + Add medicine
                        </button>
                      </div>
                   </div>

                   <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                      <div className="space-y-1.5">
                         <label className="text-xs font-medium text-slate-600">Visit Type</label>
                         <select value={visitType} onChange={e => setVisitType(e.target.value)} className="w-full h-10 bg-white border border-slate-200 rounded-lg px-3 text-sm outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400 shadow-sm transition-all duration-300">
                            <option value="in_person">In-person</option>
                            <option value="online">Online</option>
                         </select>
                      </div>
                      <div className="space-y-1.5">
                         <label className="text-xs font-medium text-slate-600">Severity</label>
                         <select value={severity} onChange={e => setSeverity(e.target.value)} className="w-full h-10 bg-white border border-slate-200 rounded-lg px-3 text-sm outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400 shadow-sm transition-all duration-300">
                            <option value="low">Low</option>
                            <option value="medium">Medium</option>
                            <option value="high">High</option>
                            <option value="critical">Critical</option>
                         </select>
                      </div>
                      <TextInput label="Follow-up Date" type="date" value={followUpDate} onChange={e => setFollowUpDate(e.target.value)} />
                   </div>
                </div>
             </div>

             {/* Attachments */}
             <div className="hb-premium-panel rounded-xl p-5 text-white overflow-hidden relative">
                <div className="flex items-center justify-between mb-4">
                   <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-white/10 text-amber-400">
                         <Paperclip className="w-4 h-4" />
                      </div>
                      <div>
                         <h4 className="text-sm font-semibold">Attachments</h4>
                         <p className="text-xs opacity-40 mt-0.5">Scans, lab reports, etc.</p>
                      </div>
                   </div>
                </div>

                <div 
                   className="h-28 w-full rounded-xl border-2 border-dashed border-white/10 bg-white/5 flex flex-col items-center justify-center group cursor-pointer hover:bg-white/10 transition-all duration-300"
                   onClick={() => document.getElementById('record-files').click()}
                >
                   <div className="text-center">
                      <Zap className="w-6 h-6 text-amber-500 mx-auto mb-1.5 opacity-50 group-hover:opacity-100 transition-opacity duration-300" />
                      <p className="text-xs text-white/50 group-hover:text-white transition-all duration-300">Click to upload files</p>
                      <p className="text-[10px] text-white/20 mt-0.5">PDF, JPG, PNG (Max 5)</p>
                   </div>
                   <input 
                     id="record-files" 
                     type="file" 
                     hidden 
                     multiple 
                     onChange={e => setFiles(Array.from(e.target.files || []).slice(0, 5))} 
                   />
                </div>
                
                {files.length > 0 && (
                   <div className="mt-3 flex flex-wrap gap-2">
                      {files.map((f, i) => (
                         <div key={i} className="px-3 py-1.5 rounded-lg bg-amber-500 text-white text-[10px] font-semibold shadow-sm">{f.name}</div>
                      ))}
                   </div>
                )}
             </div>
          </div>

          <div className="space-y-5">
             {/* Vitals Snapshot */}
             <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
                <div className="flex items-center gap-3 mb-4">
                   <div className="p-2 rounded-lg bg-orange-50 text-orange-600">
                      <Activity className="w-4 h-4" />
                   </div>
                   <div>
                      <h4 className="text-sm font-semibold text-slate-900">Vitals</h4>
                      <p className="text-xs text-slate-400 mt-0.5">Current vital signs</p>
                   </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                   <TextInput label="BP (SYS)" type="number" min={0} max={400} inputMode="numeric" value={vitals.bpSystolic} onChange={e => setVitals({...vitals, bpSystolic: e.target.value})} />
                   <TextInput label="BP (DIA)" type="number" min={0} max={300} inputMode="numeric" value={vitals.bpDiastolic} onChange={e => setVitals({...vitals, bpDiastolic: e.target.value})} />
                   <TextInput label="Glucose" type="number" min={0} max={2000} inputMode="numeric" value={vitals.sugarMgDl} onChange={e => setVitals({...vitals, sugarMgDl: e.target.value})} />
                   <TextInput label="Pulse" type="number" min={0} max={400} inputMode="numeric" value={vitals.pulseBpm} onChange={e => setVitals({...vitals, pulseBpm: e.target.value})} />
                   <TextInput label="Temp (°C)" type="number" min={30} max={45} step={0.1} inputMode="decimal" value={vitals.temperatureC} onChange={e => setVitals({...vitals, temperatureC: e.target.value})} />
                   <TextInput label="SpO2 (%)" type="number" min={0} max={100} inputMode="numeric" value={vitals.spo2Percent} onChange={e => setVitals({...vitals, spo2Percent: e.target.value})} />
                </div>
             </div>

             {/* Patient Journey History */}
             {selectedPatient && (
                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
                   <div className="flex items-center gap-2">
                      <History className="w-4 h-4 text-indigo-500" />
                      <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Health Trend</h3>
                   </div>
                   <VitalsTrend records={patientHistory} />
                </div>
             )}

             {/* Notes & Submit */}
             <div className="space-y-3">
                <label className="text-xs font-medium text-slate-600 block">Case Notes</label>
                <textarea 
                  value={notes} 
                  onChange={e => setNotes(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl p-4 text-sm focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400 shadow-sm outline-none transition-all duration-300 min-h-[140px]"
                  placeholder="Additional clinical observations..."
                />
             </div>

             {selectedPatient ? (
               <>
                 <div className="hidden lg:block">
                   <button
                     type="button"
                     onClick={submit}
                     disabled={state.loading}
                     className="w-full h-12 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-700 text-white text-sm font-semibold shadow-sm transition-[transform,box-shadow] duration-200 hover:shadow-lg hover:-translate-y-0.5 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 flex items-center justify-center gap-2"
                   >
                     {state.loading ? "Creating..." : "Create Record"}
                     <ChevronRight className="w-4 h-4" />
                   </button>
                 </div>
                 <div className="lg:hidden pointer-events-none fixed inset-x-0 bottom-0 z-[105] border-t border-slate-200 bg-white/95 backdrop-blur-md pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_30px_rgba(15,23,42,0.08)]">
                   <div className="pointer-events-auto mx-auto max-w-7xl px-4">
                     <button
                       type="button"
                       onClick={submit}
                       disabled={state.loading}
                       className="w-full h-12 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-700 text-white text-sm font-semibold shadow-sm transition-[transform,box-shadow] duration-200 hover:shadow-lg active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 flex items-center justify-center gap-2"
                     >
                       {state.loading ? "Creating..." : "Create Record"}
                       <ChevronRight className="w-4 h-4" />
                     </button>
                   </div>
                 </div>
               </>
             ) : (
               <button
                 type="button"
                 onClick={submit}
                 disabled={state.loading}
                 className="w-full h-12 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-700 text-white text-sm font-semibold shadow-sm transition-[transform,box-shadow] duration-200 hover:shadow-lg hover:-translate-y-0.5 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 flex items-center justify-center gap-2"
               >
                 {state.loading ? "Creating..." : "Create Record"}
                 <ChevronRight className="w-4 h-4" />
               </button>
             )}
          </div>
       </div>
    </PageContainer>
  );
}
