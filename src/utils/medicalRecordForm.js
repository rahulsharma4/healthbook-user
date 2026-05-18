/**
 * Shared suggestions + validation for doctor medical record forms.
 * Keeps vitals within backend schema ranges (MedicalRecord / normalizeVitals).
 */

export const COMMON_STRENGTH_SUGGESTIONS = [
  "250 mg",
  "500 mg",
  "650 mg",
  "5 mg",
  "10 mg",
  "20 mg",
  "2.5 mg",
  "5 mg/ml",
  "10 mg/ml",
  "100 mg/5 ml",
];

/** Datalist + quick picks — doctor can still type free text. */
export const DIAGNOSIS_SUGGESTIONS = [
  "Acute pharyngitis",
  "Upper respiratory tract infection",
  "Acute bronchitis",
  "Acute gastroenteritis",
  "Migraine",
  "Tension headache",
  "Hypertension",
  "Type 2 diabetes mellitus",
  "Hypothyroidism",
  "Anemia",
  "Acute rhinitis / common cold",
  "Allergic rhinitis",
  "Acute otitis media",
  "Acute sinusitis",
  "Urinary tract infection",
  "Acute conjunctivitis",
  "Dermatitis / eczema",
  "Acid peptic disease",
  "Osteoarthritis",
  "Anxiety disorder",
  "Depressive disorder",
  "Asthma (stable)",
  "Chronic obstructive pulmonary disease",
  "Dyslipidemia",
  "Obesity",
];

export const SYMPTOM_SUGGESTIONS = [
  "Fever",
  "Cough",
  "Sore throat",
  "Runny nose",
  "Headache",
  "Body ache",
  "Fatigue",
  "Nausea",
  "Vomiting",
  "Diarrhea",
  "Abdominal pain",
  "Chest pain",
  "Shortness of breath",
  "Palpitations",
  "Dizziness",
  "Ear pain",
  "Skin rash",
  "Itching",
  "Loss of appetite",
  "Weight loss",
  "Polyuria",
  "Polydipsia",
];

export const ALLERGY_SUGGESTIONS = [
  "Penicillin",
  "Sulfa drugs",
  "Aspirin / NSAIDs",
  "Ibuprofen",
  "Codeine",
  "Peanuts",
  "Tree nuts",
  "Shellfish",
  "Egg",
  "Milk",
  "Latex",
  "Dust mites",
  "Pollen",
  "None known",
];

export const FREQUENCY_SUGGESTIONS = [
  "1-0-1",
  "1-1-1",
  "1-0-0",
  "0-0-1",
  "0-1-0",
  "1-1-0",
  "OD (once daily)",
  "BD (twice daily)",
  "TDS (thrice daily)",
  "QID (four times daily)",
  "SOS / as needed",
  "Weekly once",
  "Alternate days",
];

export const DURATION_SUGGESTIONS = [
  "3 days",
  "5 days",
  "7 days",
  "10 days",
  "14 days",
  "21 days",
  "30 days",
  "1 month",
  "2 months",
  "3 months",
  "Until review",
  "As directed",
];

export const TESTS_SUGGESTIONS = [
  "CBC",
  "Lipid profile",
  "FBS / PPBS",
  "HbA1c",
  "LFT",
  "KFT / renal panel",
  "Thyroid profile (TSH)",
  "Urine routine",
  "Chest X-ray",
  "ECG",
  "USG abdomen",
  "Vitamin D",
  "Vitamin B12",
  "CRP",
  "D-dimer",
];

export const WARNINGS_SUGGESTIONS = [
  "Avoid alcohol",
  "Avoid driving if drowsy",
  "Take plenty of fluids",
  "Rest adequately",
  "Follow low-salt diet",
  "Monitor BP at home",
  "Return if worsening",
  "Emergency if chest pain / breathlessness",
];

/** Permissive ICD-10-CM style (letter + 2 digits + optional decimal). */
const ICD10_LIKE = /^[A-TV-Z][0-9]{2}(\.[0-9A-Z]{1,4})?$/i;

/**
 * @returns {{ ok: boolean, message?: string, value: string }}
 */
export function validateDiagnosisIcd(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return { ok: true, value: "" };
  if (!ICD10_LIKE.test(s)) {
    return {
      ok: false,
      message: "ICD code format invalid (e.g. J02.9, E11.9 — letter, two digits, optional dot block).",
      value: s,
    };
  }
  return { ok: true, value: s.toUpperCase() };
}

/**
 * Parse vitals from string form state; empty fields omitted.
 * @returns {{ vitals: Record<string, number>, errors: string[] }}
 */
export function parseVitalsFromForm(formVitals) {
  const v = formVitals && typeof formVitals === "object" ? formVitals : {};
  const errors = [];
  const out = {};

  const intKeys = new Set(["bpSystolic", "bpDiastolic", "pulseBpm", "sugarMgDl", "spo2Percent"]);

  const optionalInt = (raw, key, min, max, label) => {
    const s = raw === undefined || raw === null ? "" : String(raw).trim();
    if (!s) return;
    const n = Number(s);
    if (!Number.isFinite(n)) {
      errors.push(`${label}: enter a valid number (not text).`);
      return;
    }
    const rounded = intKeys.has(key) ? Math.round(n) : n;
    if (rounded < min || rounded > max) {
      errors.push(`${label}: must be between ${min} and ${max}.`);
      return;
    }
    out[key] = rounded;
  };

  const optionalFloat = (raw, key, min, max, label) => {
    const s = raw === undefined || raw === null ? "" : String(raw).trim();
    if (!s) return;
    const n = Number(s);
    if (!Number.isFinite(n)) {
      errors.push(`${label}: enter a valid number (not text).`);
      return;
    }
    if (n < min || n > max) {
      errors.push(`${label}: must be between ${min} and ${max}.`);
      return;
    }
    out[key] = Math.round(n * 100) / 100;
  };

  optionalInt(v.bpSystolic, "bpSystolic", 0, 400, "BP systolic");
  optionalInt(v.bpDiastolic, "bpDiastolic", 0, 300, "BP diastolic");
  optionalInt(v.sugarMgDl, "sugarMgDl", 0, 2000, "Blood sugar (mg/dL)");
  optionalInt(v.pulseBpm, "pulseBpm", 0, 400, "Pulse (bpm)");
  optionalFloat(v.temperatureC, "temperatureC", 30, 45, "Temperature (°C)");
  optionalInt(v.spo2Percent, "spo2Percent", 0, 100, "SpO₂ (%)");

  if (
    (out.bpSystolic != null && out.bpDiastolic == null) ||
    (out.bpSystolic == null && out.bpDiastolic != null)
  ) {
    errors.push("Enter both BP systolic and diastolic, or leave both empty.");
  }

  return { vitals: out, errors };
}

/**
 * @param {string} isoDate - date input value YYYY-MM-DD
 * @returns {{ ok: boolean, message?: string }}
 */
export function validateFollowUpDate(isoDate) {
  const s = String(isoDate ?? "").trim();
  if (!s) return { ok: true };
  const d = new Date(`${s}T12:00:00`);
  if (Number.isNaN(d.getTime())) return { ok: false, message: "Follow-up date is not valid." };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const pick = new Date(d);
  pick.setHours(0, 0, 0, 0);
  if (pick < today) return { ok: false, message: "Follow-up date cannot be in the past." };
  return { ok: true };
}

/** Normalize medicine numeric fields for API; drops unknown keys. */
export function normalizeMedicineRow(m) {
  if (!m || typeof m !== "object") return null;
  const refillsRaw = m.refills;
  let refills = 0;
  if (refillsRaw !== undefined && refillsRaw !== null && refillsRaw !== "") {
    const n = Math.floor(Number(refillsRaw));
    refills = Number.isFinite(n) ? Math.min(12, Math.max(0, n)) : 0;
  }
  let prnMaxPerDay = 0;
  const pm = m.prnMaxPerDay;
  if (pm !== undefined && pm !== null && pm !== "") {
    const n = Math.floor(Number(pm));
    prnMaxPerDay = Number.isFinite(n) ? Math.min(24, Math.max(0, n)) : 0;
  }
  let prnMinGapHours = 0;
  const pg = m.prnMinGapHours;
  if (pg !== undefined && pg !== null && pg !== "") {
    const n = Math.floor(Number(pg));
    prnMinGapHours = Number.isFinite(n) ? Math.min(72, Math.max(0, n)) : 0;
  }

  return {
    name: String(m.name ?? "").trim(),
    dosageForm: m.dosageForm !== undefined ? String(m.dosageForm).trim() : "",
    strength: m.strength !== undefined ? String(m.strength).trim() : "",
    dosage: m.dosage !== undefined ? String(m.dosage).trim() : "",
    frequency: m.frequency !== undefined ? String(m.frequency).trim() : "",
    timing: m.timing !== undefined ? String(m.timing).trim() : "",
    withFood: m.withFood !== undefined ? String(m.withFood).trim() : "",
    route: m.route !== undefined ? String(m.route).trim() : "",
    totalQuantity: m.totalQuantity !== undefined ? String(m.totalQuantity).trim() : "",
    refills,
    prn: Boolean(m.prn),
    prnReason: m.prnReason !== undefined ? String(m.prnReason).trim() : "",
    prnMaxPerDay,
    prnMinGapHours,
    prnMaxDailyDose: m.prnMaxDailyDose !== undefined ? String(m.prnMaxDailyDose).trim() : "",
    duration: m.duration !== undefined ? String(m.duration).trim() : "",
    notes: m.notes !== undefined ? String(m.notes).trim() : "",
  };
}
