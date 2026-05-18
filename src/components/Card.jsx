export function Card({ className = "", children, dense = false }) {
  return (
    <div className={["premium-card", dense ? "rounded-2xl" : "rounded-3xl", className].join(" ").trim()}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, actions, className = "" }) {
  return (
    <div className={["flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 border-b border-slate-100", className].join(" ").trim()}>
      <div className="min-w-0">
        {title ? <div className="text-[14px] font-extrabold text-slate-900 tracking-tight truncate sm:overflow-visible">{title}</div> : null}
        {subtitle ? <div className="text-xs text-slate-500 mt-1 leading-relaxed">{subtitle}</div> : null}
      </div>
      {actions ? <div className="shrink-0 flex flex-wrap items-center gap-2 mt-1 sm:mt-0 w-full sm:w-auto">{actions}</div> : null}
    </div>
  );
}

export function CardBody({ className = "", children }) {
  return <div className={["p-5", className].join(" ").trim()}>{children}</div>;
}

