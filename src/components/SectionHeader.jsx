import { Button } from "./Button.jsx";

export function SectionHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  className = "",
}) {
  return (
    <div className={["flex items-start justify-between gap-4", className].join(" ").trim()}>
      <div className="min-w-0">
        {eyebrow ? (
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-700/90 sm:text-[11px] sm:tracking-[0.22em]">
            {eyebrow}
          </div>
        ) : null}
        {title ? (
          <h2 className="mt-1.5 text-[1.35rem] font-bold leading-tight tracking-tight text-slate-900 sm:text-3xl sm:font-extrabold">
            {title}
          </h2>
        ) : null}
        {subtitle ? (
          <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-slate-600">
            {subtitle}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="shrink-0 flex items-center gap-2">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

export function SectionActions({ primary, secondary }) {
  if (!primary && !secondary) return null;
  return (
    <div className="flex items-center gap-2">
      {secondary ? <Button variant="secondary" fullWidth={false} {...secondary} /> : null}
      {primary ? <Button variant="primary" fullWidth={false} {...primary} /> : null}
    </div>
  );
}

