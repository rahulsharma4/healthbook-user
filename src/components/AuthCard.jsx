export function AuthCard({ title, subtitle, children, footer, contentMaxClass = "max-w-md" }) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white px-4 py-10">
      <div className={["mx-auto w-full", contentMaxClass].join(" ")}>
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex justify-center">
            <picture>
              <source type="image/webp" srcSet="/Logo.webp" />
              <img
                src="/Logo.png"
                alt="HealthBook"
                width={160}
                height={48}
                className="h-12 w-auto max-w-[200px] object-contain"
                loading="lazy"
                decoding="async"
              />
            </picture>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
          {subtitle ? <p className="mt-1 text-sm text-slate-600">{subtitle}</p> : null}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {children}
          {footer ? <div className="mt-6 border-t border-slate-100 pt-4">{footer}</div> : null}
        </div>
      </div>
    </div>
  );
}

