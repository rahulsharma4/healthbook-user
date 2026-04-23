import { useMemo, useState } from "react";

export function TextInput({
  label,
  type = "text",
  name,
  value,
  onChange,
  placeholder,
  autoComplete,
  disabled,
  error,
  min,
  max,
  step,
}) {
  const isPassword = type === "password";
  const [showPassword, setShowPassword] = useState(false);
  const inputType = isPassword ? (showPassword ? "text" : "password") : type;

  const toggleLabel = useMemo(() => (showPassword ? "Hide password" : "Show password"), [showPassword]);

  return (
    <label className="block text-left">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      <div className="relative">
        <input
          className={[
            "w-full rounded-xl border bg-white px-3 py-2 text-sm outline-none",
            "focus:ring-4 focus:ring-indigo-100 focus:border-indigo-400",
            error ? "border-rose-300 focus:ring-rose-100 focus:border-rose-400" : "border-slate-200",
            disabled ? "opacity-60" : "",
            isPassword ? "pr-12" : "",
          ].join(" ")}
          type={inputType}
          name={name}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
          {...(min != null ? { min } : {})}
          {...(max != null ? { max } : {})}
          {...(step != null ? { step } : {})}
        />

        {isPassword ? (
          <button
            type="button"
            onClick={() => setShowPassword((s) => !s)}
            disabled={disabled}
            aria-label={toggleLabel}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        ) : null}
      </div>
      {error ? <span className="mt-1 block text-xs text-rose-600">{error}</span> : null}
    </label>
  );
}

