export function validateEmail(email) {
  const v = String(email || "").trim().toLowerCase();
  if (!v) return "Email is required";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return "Enter a valid email";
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

