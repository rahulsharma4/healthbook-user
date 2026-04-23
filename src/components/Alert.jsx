export function Alert({ tone = "info", children, className = "" }) {
  const styles =
    tone === "error"
      ? "border-rose-200 bg-rose-50 text-rose-700"
      : tone === "success"
        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
        : "border-slate-200 bg-slate-50 text-slate-700";

  return (
    <div className={["rounded-xl border px-3 py-2 text-sm", styles, className].join(" ")}>
      {children}
    </div>
  );
}

