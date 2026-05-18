import { useId, useMemo, useState } from "react";

export function TextInput({
  label,
  type = "text",
  name,
  id: idProp,
  value,
  onChange,
  placeholder,
  autoComplete,
  disabled,
  error,
  hint,
  className = "",
  min,
  max,
  step,
  list,
  inputMode,
}) {
  const reactId = useId();
  const inputId = idProp || `${reactId}-input`;
  const errorId = `${reactId}-error`;
  const hintId = `${reactId}-hint`;
  const describedBy =
    [error ? errorId : null, !error && hint ? hintId : null].filter(Boolean).join(" ") || undefined;

  const isPassword = type === "password";
  const [showPassword, setShowPassword] = useState(false);
  const inputType = isPassword ? (showPassword ? "text" : "password") : type;

  const toggleLabel = useMemo(() => (showPassword ? "Hide password" : "Show password"), [showPassword]);

  return (
    <label className="block text-left">
      {label ? <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span> : null}
      <div className="relative">
        <input
          id={inputId}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={describedBy}
          className={[
            "w-full rounded-xl border bg-white px-3 py-2.5 text-sm outline-none",
            "focus:ring-4 focus:ring-indigo-100 focus:border-indigo-400",
            error ? "border-hb-danger-border focus:border-hb-danger focus:ring-hb-danger-subtle" : "border-slate-200",
            disabled ? "opacity-60" : "",
            isPassword ? "pr-12" : "",
            className,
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
          {...(list ? { list } : {})}
          {...(inputMode ? { inputMode } : {})}
        />

        {isPassword ? (
          <button
            type="button"
            onClick={() => setShowPassword((s) => !s)}
            disabled={disabled}
            aria-label={toggleLabel}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 disabled:opacity-60 transition-all cursor-pointer"
          >
            {showPassword ? (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" /></svg>
            ) : (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
            )}
          </button>
        ) : null}
      </div>
      {error ? (
        <span id={errorId} role="alert" className="mt-1 block text-xs font-medium text-hb-danger">
          {error}
        </span>
      ) : null}
      {!error && hint ? (
        <span id={hintId} className="mt-1 block text-xs text-slate-500">
          {hint}
        </span>
      ) : null}
    </label>
  );
}

