import { useMemo, useRef, useState, useEffect } from "react";

/**
 * Text input with anchored suggestion dropdown (replaces unreliable native &lt;datalist&gt; UI).
 */
export function SuggestionCombo({
  label,
  value,
  onChange,
  suggestions = [],
  placeholder,
  required,
  disabled,
  error,
  hint,
  className = "",
  type = "text",
  min,
  max,
  step,
  inputMode,
  /** `"compact"` = uppercase small labels like medicine rows in doctor modal */
  labelVariant = "default",
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  const filtered = useMemo(() => {
    const list = Array.isArray(suggestions) ? suggestions : [];
    const q = String(value ?? "").trim().toLowerCase();
    if (!q) return list.slice(0, 60);
    return list.filter((s) => String(s).toLowerCase().includes(q)).slice(0, 60);
  }, [value, suggestions]);

  useEffect(() => {
    const onDoc = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const emit = (next) => {
    if (onChange) onChange({ target: { value: next } });
  };

  const inputClass = [
    "w-full rounded-xl border bg-white px-3 text-sm outline-none",
    labelVariant === "compact" ? "py-2" : "py-2.5",
    labelVariant === "compact"
      ? "focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
      : "focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100",
    error ? "border-hb-danger-border focus:border-hb-danger focus:ring-hb-danger-subtle" : "border-slate-200",
    disabled ? "opacity-60" : "",
  ].join(" ");

  return (
    <div ref={wrapRef} className={["relative", className].filter(Boolean).join(" ")}>
      {label ? (
        <span
          className={
            labelVariant === "compact"
              ? "mb-1 block text-left text-[11px] font-bold uppercase text-slate-500"
              : "mb-1 block text-sm font-medium text-slate-700"
          }
        >
          {label}
          {required ? <span className="text-rose-500"> *</span> : null}
        </span>
      ) : null}
      <input
        type={type}
        className={inputClass}
        value={value ?? ""}
        disabled={disabled}
        placeholder={placeholder}
        required={required}
        autoComplete="off"
        spellCheck={false}
        {...(min != null ? { min } : {})}
        {...(max != null ? { max } : {})}
        {...(step != null ? { step } : {})}
        {...(inputMode ? { inputMode } : {})}
        onChange={(e) => {
          emit(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
      />
      {hint && !error ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
      {error ? <p className="mt-1 text-xs font-medium text-hb-danger">{error}</p> : null}

      {open && !disabled && filtered.length > 0 ? (
        <ul
          className="absolute left-0 right-0 top-full z-[300] mt-1 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl ring-1 ring-slate-900/5"
          role="listbox"
        >
          {filtered.map((opt) => (
            <li key={opt} role="option">
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-sm text-slate-800 hover:bg-indigo-50 focus:bg-indigo-50 focus:outline-none"
                onMouseDown={(e) => {
                  e.preventDefault();
                  emit(opt);
                  setOpen(false);
                }}
              >
                {opt}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
