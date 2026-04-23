/** Same rules as backend `normalizeToIndiaE164`. */
export function normalizeToIndiaE164(input) {
  const raw = String(input ?? "").trim();
  if (!raw) return null;
  let d = raw.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length !== 10) return null;
  if (!/^[6-9]\d{9}$/.test(d)) return null;
  return `+91${d}`;
}

export function validateIndiaMobileError(input) {
  return normalizeToIndiaE164(input) ? "" : "Enter a valid Indian mobile: 10 digits starting with 6–9 (optional +91).";
}
