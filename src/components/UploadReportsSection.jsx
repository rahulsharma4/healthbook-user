import { useId, useState } from "react";
import { Button } from "./Button.jsx";
import { Alert } from "./Alert.jsx";
import { parseUploadApiError, uploadReportFile, validateClientFile, UPLOAD_MAX_BYTES } from "../services/uploadApi.js";

const MAX_FILES_PER_BATCH = 5;

function FileTypeIcon({ mimeType }) {
  const isPdf = mimeType === "application/pdf";
  return (
    <span
      className={[
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
        isPdf ? "bg-rose-100 text-rose-700" : "bg-indigo-100 text-indigo-700",
      ].join(" ")}
      aria-hidden
    >
      {isPdf ? (
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
          />
        </svg>
      ) : (
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
          />
        </svg>
      )}
    </span>
  );
}

/**
 * Standalone report upload: POST /api/v1/upload (FormData, field `file`).
 */
export function UploadReportsSection({ roleTitle = "User" }) {
  const inputId = useId();
  const [pending, setPending] = useState([]);
  const [completed, setCompleted] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");

  const pickFiles = (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = "";
    setError("");
    const room = MAX_FILES_PER_BATCH - pending.length;
    if (room <= 0) {
      setError(`You can queue at most ${MAX_FILES_PER_BATCH} files at a time.`);
      return;
    }
    const next = [];
    const errs = [];
    for (const file of picked) {
      if (next.length >= room) break;
      const v = validateClientFile(file);
      if (v) errs.push(`${file.name}: ${v}`);
      else next.push({ key: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`, file });
    }
    if (errs.length) setError(errs.join(" "));
    if (next.length) setPending((p) => [...p, ...next]);
  };

  const removePending = (key) => {
    setPending((p) => p.filter((x) => x.key !== key));
    setError("");
  };

  const runUpload = async () => {
    if (pending.length === 0) return;
    setError("");
    setUploading(true);
    setProgress(0);
    const total = pending.length;
    const queue = [...pending];
    let done = 0;
    try {
      for (let i = 0; i < queue.length; i++) {
        const { file, key } = queue[i];
        const att = await uploadReportFile(file, (pct) => {
          const overall = ((done + pct / 100) / total) * 100;
          setProgress(Math.round(overall));
        });
        setCompleted((c) => [
          ...c,
          {
            key: att.publicId || key,
            name: att.originalName || file.name,
            url: att.url,
            mimeType: att.mimeType || file.type,
            sizeBytes: att.sizeBytes,
          },
        ]);
        done += 1;
        setProgress(Math.round((done / total) * 100));
      }
      setPending([]);
    } catch (e) {
      setError(parseUploadApiError(e));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Upload reports</h2>
        <p className="mt-1 text-sm text-slate-500">
          Send PDFs or images to secure cloud storage ({roleTitle}). Max {MAX_FILES_PER_BATCH} files per batch,{" "}
          {UPLOAD_MAX_BYTES / (1024 * 1024)} MB each — same rules as the server.
        </p>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="block flex-1 text-left" htmlFor={inputId}>
            <span className="mb-1 block text-sm font-medium text-slate-700">Choose files</span>
            <input
              id={inputId}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,.pdf"
              disabled={uploading}
              onChange={pickFiles}
              className="block w-full text-sm text-slate-700 file:mr-4 file:rounded-xl file:border-0 file:bg-indigo-600 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-indigo-700 disabled:opacity-60"
            />
          </label>
          <div className="w-full sm:w-44">
            <Button type="button" onClick={runUpload} loading={uploading} disabled={pending.length === 0}>
              Upload
            </Button>
          </div>
        </div>

        {uploading ? (
          <div className="mt-4">
            <div className="mb-1 flex justify-between text-xs font-medium text-slate-600">
              <span>Uploading…</span>
              <span>{progress}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-indigo-600 transition-[width] duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        ) : null}

        {error ? (
          <Alert className="mt-4" tone="error">
            {error}
          </Alert>
        ) : null}

        {pending.length > 0 ? (
          <div className="mt-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Queued</div>
            <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-100">
              {pending.map(({ key, file }) => (
                <li key={key} className="flex items-center gap-3 px-3 py-2">
                  <FileTypeIcon mimeType={file.type} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-900">{file.name}</div>
                    <div className="text-xs text-slate-500">{(file.size / 1024).toFixed(1)} KB</div>
                  </div>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => removePending(key)}
                    className="shrink-0 text-xs font-semibold text-rose-600 hover:text-rose-700 disabled:opacity-50"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-900">Uploaded files</h3>
        <p className="mt-1 text-xs text-slate-500">Links open in a new tab. URLs are stored on the server (e.g. Cloudinary).</p>
        {completed.length === 0 ? (
          <p className="mt-4 text-sm text-slate-600">No uploads in this session yet.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {completed.map((item) => (
              <li
                key={item.key}
                className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-3"
              >
                <FileTypeIcon mimeType={item.mimeType} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-slate-900">{item.name}</div>
                  <div className="mt-1 break-all font-mono text-xs text-indigo-700">
                    <a href={item.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                      {item.url}
                    </a>
                  </div>
                  <div className="mt-2">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      Preview / open →
                    </a>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="text-xs leading-relaxed text-slate-500">
        <span className="font-semibold text-slate-600">Flow:</span> the browser sends each file as{" "}
        <span className="font-mono">multipart/form-data</span> with field <span className="font-mono">file</span>. The API
        validates type and size, uploads to cloud storage, returns a public <span className="font-mono">url</span>, and
        writes an audit entry. This UI uploads one file per request in sequence so progress stays accurate.
      </p>
    </div>
  );
}
