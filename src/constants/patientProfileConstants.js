/** Values must match backend `PATIENT_BLOOD_GROUPS` (except empty = not specified). */
export const BLOOD_GROUP_OPTIONS = [
  { value: "", label: "Select blood group" },
  { value: "A+", label: "A+" },
  { value: "A-", label: "A-" },
  { value: "B+", label: "B+" },
  { value: "B-", label: "B-" },
  { value: "AB+", label: "AB+" },
  { value: "AB-", label: "AB-" },
  { value: "O+", label: "O+" },
  { value: "O-", label: "O-" },
  { value: "unknown", label: "Unknown / not tested" },
];

export const BLOOD_GROUP_VALUES = BLOOD_GROUP_OPTIONS.map((o) => o.value).filter(Boolean);

/** ISO yyyy-mm-dd or Date → whole years age, or null */
export function computeAgeYearsFromDobInput(isoOrDate) {
  if (!isoOrDate) return null;
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  if (d > now) return null;
  const ms = Date.now() - d.getTime();
  return Math.max(0, Math.floor(ms / (365.25 * 24 * 60 * 60 * 1000)));
}

/** Map legacy free-text blood group to dropdown value or "". */
export function normalizeBloodGroupForForm(stored, allowed = BLOOD_GROUP_VALUES) {
  const s = String(stored ?? "").trim();
  if (!s) return "";
  const lower = s.toLowerCase();
  const hit = allowed.find((v) => v.toLowerCase() === lower);
  return hit ?? "";
}

/** Empty string if OK; otherwise error message (yyyy-mm-dd from date input). */
export function validateDobInputError(isoStr) {
  const s = String(isoStr ?? "").trim();
  if (!s) return "";
  const d = new Date(`${s}T12:00:00`);
  if (Number.isNaN(d.getTime())) return "Invalid date of birth.";
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  if (d > today) return "Date of birth cannot be in the future.";
  const low = new Date("1900-01-01T00:00:00");
  if (d < low) return "Date of birth must be after 1900.";
  return "";
}

export function bloodGroupLabel(value) {
  const o = BLOOD_GROUP_OPTIONS.find((x) => x.value === value);
  return o ? o.label : value || "—";
}

/** Soft limits for typical adults (optional empty height/weight). Must stay aligned with backend. */
export const PATIENT_HEIGHT_CM_SOFT = { min: 50, max: 220 };
export const PATIENT_WEIGHT_KG_SOFT = { min: 12, max: 200 };
