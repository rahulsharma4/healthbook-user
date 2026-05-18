export function Card({ className = "", children, dense = false }) {
  return (
    <div className={["premium-card", dense ? "rounded-2xl" : "rounded-3xl", className].join(" ").trim()}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, actions, className = "" }) {
  return (
    <div className={["flex items-start justify-between gap-3 p-5 border-b border-slate-100", className].join(" ").trim()}>
      <div className="min-w-0">
        {title ? <div className="text-[13px] font-extrabold text-slate-900 tracking-tight truncate">{title}</div> : null}
        {subtitle ? <div className="text-xs text-slate-500 mt-1 leading-relaxed">{subtitle}</div> : null}
      </div>
      {actions ? <div className="shrink-0 flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function CardBody({ className = "", children }) {
  return <div className={["p-5", className].join(" ").trim()}>{children}</div>;
}

