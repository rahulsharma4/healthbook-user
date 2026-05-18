import { useEffect } from "react";
import { createPortal } from "react-dom";
import { lockBodyScroll, unlockBodyScroll } from "../utils/bodyScrollLock.js";

export function BottomSheet({ isOpen, onClose, title, children, footer }) {
  useEffect(() => {
    if (!isOpen) return;
    lockBodyScroll();
    return () => unlockBodyScroll();
  }, [isOpen]);

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[200] flex flex-col justify-end lg:hidden" aria-modal role="dialog" aria-labelledby={title ? "hb-bottom-sheet-title" : undefined}>
      <button type="button" className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]" aria-label="Close sheet" onClick={onClose} />
      <div className="relative mt-auto flex max-h-[min(88dvh,560px)] w-full flex-col rounded-t-3xl border border-slate-200 bg-white shadow-[0_-12px_40px_rgba(15,23,42,0.12)] hb-bottom-sheet-panel">
        <div className="flex shrink-0 flex-col gap-2 border-b border-slate-100 px-5 pb-3 pt-3">
          <div className="mx-auto h-1 w-10 shrink-0 rounded-full bg-slate-200" aria-hidden />
          <div className="flex items-center justify-between gap-3">
            {title ? (
              <h3 id="hb-bottom-sheet-title" className="min-w-0 flex-1 text-base font-bold text-slate-900">
                {title}
              </h3>
            ) : (
              <span className="flex-1" />
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 active:scale-[0.96]"
            >
              <span className="sr-only">Close</span>
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">{children}</div>
        {footer ? <div className="shrink-0 border-t border-slate-100 bg-slate-50/80 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div> : null}
      </div>
    </div>,
    document.body
  );
}
