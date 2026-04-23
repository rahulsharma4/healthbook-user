export function Button({ children, type = "button", onClick, disabled, loading, variant = "primary" }) {
  const base =
    "inline-flex w-full items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold transition focus:outline-none focus:ring-4";
  const variants = {
    primary: "bg-indigo-600 text-white hover:bg-indigo-700 focus:ring-indigo-100 disabled:bg-indigo-300",
    secondary:
      "bg-white text-slate-900 border border-slate-200 hover:bg-slate-50 focus:ring-slate-100 disabled:opacity-60",
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={[base, variants[variant]].join(" ")}
    >
      {loading ? "Please wait..." : children}
    </button>
  );
}

