import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

function isPdfLike(mimeType, url) {
  const mime = String(mimeType || "").toLowerCase();
  if (mime === "application/pdf") return true;
  return String(url || "").toLowerCase().includes(".pdf");
}

function isImageLike(mimeType, url) {
  const mime = String(mimeType || "").toLowerCase();
  if (mime.startsWith("image/")) return true;
  const u = String(url || "").toLowerCase();
  return u.endsWith(".png") || u.endsWith(".jpg") || u.endsWith(".jpeg") || u.endsWith(".webp") || u.endsWith(".gif");
}

export function AttachmentPreviewModal({ open, attachment, title, onClose }) {
  const url = String(attachment?.url || "");
  const mimeType = String(attachment?.mimeType || "");
  const name = String(attachment?.originalName || "");
  const kind = useMemo(() => {
    if (isPdfLike(mimeType, url)) return "pdf";
    if (isImageLike(mimeType, url)) return "image";
    return "other";
  }, [mimeType, url]);

  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef({ active: false, startX: 0, startY: 0, startPanX: 0, startPanY: 0 });
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setScale(1);
    setPan({ x: 0, y: 0 });
  }, [open, url]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const headerTitle = title || name || (kind === "pdf" ? "PDF preview" : kind === "image" ? "Image preview" : "Preview");

  const zoomIn = () => setScale((s) => Math.min(4, Math.round((s + 0.25) * 100) / 100));
  const zoomOut = () => setScale((s) => Math.max(0.5, Math.round((s - 0.25) * 100) / 100));
  const reset = () => {
    setScale(1);
    setPan({ x: 0, y: 0 });
  };

  const onWheel = (e) => {
    if (kind !== "image") return;
    // Ctrl+wheel is commonly browser-zoom; but allow normal wheel to zoom image.
    e.preventDefault();
    const dir = e.deltaY > 0 ? -1 : 1;
    setScale((s) => {
      const next = Math.min(4, Math.max(0.5, s + dir * 0.15));
      return Math.round(next * 100) / 100;
    });
  };

  const beginDrag = (e) => {
    if (kind !== "image") return;
    if (scale <= 1) return;
    dragRef.current.active = true;
    dragRef.current.startX = e.clientX;
    dragRef.current.startY = e.clientY;
    dragRef.current.startPanX = pan.x;
    dragRef.current.startPanY = pan.y;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const onDrag = (e) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPan({ x: dragRef.current.startPanX + dx, y: dragRef.current.startPanY + dy });
  };

  const endDrag = () => {
    dragRef.current.active = false;
  };

  const onDoubleClick = () => {
    if (kind !== "image") return;
    if (scale > 1) reset();
    else setScale(2);
  };

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 sm:p-6 overflow-hidden" role="dialog" aria-modal="true">
      <div 
        className="absolute inset-0" 
        onClick={onClose}
      />
      <div className="relative w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl flex flex-col max-h-[90vh] min-h-0 animate-fade-in">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4 sm:p-6 bg-white z-10 shrink-0">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-slate-900">{headerTitle}</div>
            {url ? <div className="truncate text-[11px] text-slate-500">{mimeType || "file"}</div> : null}
          </div>

          <div className="flex items-center gap-2">
            {kind === "image" ? (
              <>
                <button
                  type="button"
                  onClick={zoomOut}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 transition-colors"
                >
                  −
                </button>
                <button
                  type="button"
                  onClick={reset}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 transition-colors"
                >
                  {Math.round(scale * 100)}%
                </button>
                <button
                  type="button"
                  onClick={zoomIn}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 transition-colors"
                >
                  +
                </button>
              </>
            ) : null}

            {url ? (
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-slate-50 transition-colors"
              >
                Open in new tab
              </a>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-600 transition-colors shadow-sm"
            >
              Close
            </button>
          </div>
        </div>

        <div
          ref={containerRef}
          className="flex-1 min-h-0 overflow-auto overscroll-contain sidebar-scroll bg-slate-50 p-4 sm:p-6"
          onWheel={onWheel}
        >
          {!url ? (
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">No file to preview.</div>
          ) : kind === "pdf" ? (
            <div className="h-[75vh] w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-inner">
              <iframe
                title={headerTitle}
                src={url}
                className="h-full w-full"
                referrerPolicy="no-referrer"
              />
            </div>
          ) : kind === "image" ? (
            <div className="flex justify-center items-center min-h-[50vh]">
              <img
                src={url}
                alt={name || "Preview"}
                className={[
                  "max-w-full rounded-2xl border border-slate-200 bg-white shadow-md select-none",
                  scale > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in",
                ].join(" ")}
                draggable={false}
                onPointerDown={beginDrag}
                onPointerMove={onDrag}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onDoubleClick={onDoubleClick}
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
                  transformOrigin: "center",
                  touchAction: "none",
                }}
              />
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
              Preview not available for this file type. Use “Open in new tab”.
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

