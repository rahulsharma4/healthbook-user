const styles = {
  pending: "bg-amber-50 text-amber-700 border-amber-200",
  confirmed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  rejected: "bg-rose-50 text-rose-700 border-rose-200",
  cancelled: "bg-slate-50 text-slate-700 border-slate-200",
  completed: "bg-indigo-50 text-indigo-700 border-indigo-200",
  checked_in: "bg-violet-50 text-violet-800 border-violet-200",
  in_progress: "bg-indigo-50 text-indigo-700 border-indigo-200",
  no_show: "bg-orange-50 text-orange-800 border-orange-200",
};

export function StatusPill({ status, className = "" }) {
  const s = String(status || "").toLowerCase();
  return (
    <span
      className={[
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        styles[s] || "bg-slate-50 text-slate-700 border-slate-200",
        className,
      ].join(" ")}
    >
      {s || "-"}
    </span>
  );
}

