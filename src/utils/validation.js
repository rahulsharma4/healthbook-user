export function validateEmail(email) {
  const v = String(email || "").trim().toLowerCase();
  if (!v) return "Email is required";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return "Enter a valid email";
  return "";
}

export function validateLoginIdentifier(v) {
  const raw = String(v ?? "").trim();
  if (!raw) return "Email or phone is required";
  if (raw.includes("@")) return validateEmail(raw);
  // Loose phone check (India mobile): allow +91 / spaces / dashes; must end up 10 digits starting 6–9.
  let d = raw.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (!/^[6-9]\d{9}$/.test(d)) return "Enter a valid Indian mobile (10 digits starting 6–9) or an email";
  return "";
}

export function validatePassword(password) {
  const v = String(password || "");
  if (!v) return "Password is required";
  if (v.length < 8) return "Password must be at least 8 characters";
  return "";
}

export function validateName(name) {
  const v = String(name || "").trim();
  if (!v) return "Name is required";
  if (v.length < 2) return "Name is too short";
  return "";
}

