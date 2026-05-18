export function EmptyState({
  variant = "default",
  icon: Icon,
  title = "Nothing here yet",
  description,
  action,
  secondaryAction,
  className = "",
}) {
  const shell =
    variant === "error"
      ? "rounded-2xl border border-hb-danger-border bg-hb-danger-subtle p-8 text-center shadow-sm"
      : "rounded-2xl border-2 border-dashed border-slate-200 bg-white p-8 text-center";

  const iconWrap =
    variant === "error"
      ? "mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-hb-danger shadow-sm ring-1 ring-hb-danger-border"
      : "mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-50 text-slate-400";

  return (
    <div className={[shell, className].join(" ").trim()}>
      {Icon ? (
        <div className={iconWrap}>
          <Icon className="h-6 w-6" aria-hidden />
        </div>
      ) : null}
      <div className={`text-sm font-semibold ${variant === "error" ? "text-hb-danger" : "text-slate-900"}`}>{title}</div>
      {description ? (
        <div className={`mt-1 text-sm leading-relaxed ${variant === "error" ? "text-slate-800" : "text-slate-600"}`}>{description}</div>
      ) : null}
      {action || secondaryAction ? (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {secondaryAction ? <div className="min-w-[120px] shrink-0">{secondaryAction}</div> : null}
          {action ? <div className="min-w-[120px] shrink-0">{action}</div> : null}
        </div>
      ) : null}
    </div>
  );
}
