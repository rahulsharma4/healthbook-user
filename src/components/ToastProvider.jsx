import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";

const ToastContext = createContext(null);

function uid() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function toneStyles(tone) {
  if (tone === "success") return "border-hb-success-border bg-hb-success-subtle text-hb-success";
  if (tone === "error") return "border-hb-danger-border bg-hb-danger-subtle text-hb-danger";
  if (tone === "warning") return "border-hb-warning-border bg-hb-warning-subtle text-hb-warning";
  return "border-slate-200 bg-white text-slate-900";
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timeoutsRef = useRef(new Map());

  const dismiss = useCallback((id) => {
    setToasts((list) => list.filter((t) => t.id !== id));
    const t = timeoutsRef.current.get(id);
    if (t) {
      window.clearTimeout(t);
      timeoutsRef.current.delete(id);
    }
  }, []);

  const push = useCallback(
    ({ title, message, tone = "info", durationMs = 3500 } = {}) => {
      const id = uid();
      const next = {
        id,
        title: title ? String(title) : "",
        message: message ? String(message) : "",
        tone,
      };
      setToasts((list) => [next, ...list].slice(0, 4));
      if (durationMs > 0) {
        const timeoutId = window.setTimeout(() => dismiss(id), durationMs);
        timeoutsRef.current.set(id, timeoutId);
      }
      return id;
    },
    [dismiss],
  );

  const api = useMemo(() => ({ push, dismiss }), [push, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="fixed left-4 right-4 top-[max(1rem,env(safe-area-inset-top))] z-[220] mx-auto flex w-[min(420px,calc(100vw-2rem))] flex-col gap-2 sm:left-auto sm:right-4 sm:mx-0">
        {toasts.map((t) => (
          <div key={t.id} className={["rounded-2xl border px-4 py-3 shadow-lg", toneStyles(t.tone)].join(" ")}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                {t.title ? <div className="truncate text-sm font-semibold">{t.title}</div> : null}
                {t.message ? <div className="mt-0.5 text-sm">{t.message}</div> : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                className="shrink-0 rounded-xl border border-black/10 bg-white/60 px-2 py-1 text-xs font-semibold hover:bg-white"
              >
                Close
              </button>
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}

