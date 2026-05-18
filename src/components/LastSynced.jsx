export function LastSynced({ at, className = "" }) {
  const ts = Number(at || 0) || 0;
  if (!ts) return null;
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return null;
  return (
    <div className={["text-[11px] font-semibold text-slate-500", className].join(" ").trim()}>
      Last synced: {d.toLocaleString()}
    </div>
  );
}

