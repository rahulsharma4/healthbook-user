import { useEffect, useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { FileText, Image } from "lucide-react";
import { Button } from "./Button.jsx";
import { AttachmentPreviewModal } from "./AttachmentPreviewModal.jsx";
import { Alert } from "./Alert.jsx";
import { Loader } from "./Loader.jsx";
import { TextInput } from "./TextInput.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import { PageContainer } from "./PageContainer.jsx";
import {
  createUploadShareLink,
  deleteMyUpload,
  fetchMyUploads,
  listMyUploadSharePacks,
  parseUploadApiError,
  revokeMyUploadSharePack,
  updateMyUpload,
  uploadReportFile,
  validateClientFile,
  UPLOAD_MAX_BYTES,
} from "../services/uploadApi.js";
import { grantDoctorAccess, searchDoctors } from "../services/patientApi.js";

const MAX_FILES_PER_BATCH = 5;

function isDataUrl(url) {
  return String(url || "").startsWith("data:");
}

function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(String(text || ""));
    return true;
  } catch {
    return false;
  }
}

function FileTypeIcon({ mimeType }) {
  const isPdf = mimeType === "application/pdf";
  return (
    <span
      className={[
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
        isPdf ? "bg-hb-danger-subtle text-hb-danger" : "bg-indigo-100 text-indigo-700",
      ].join(" ")}
      aria-hidden
    >
      {isPdf ? (
        <FileText className="h-5 w-5" strokeWidth={1.75} aria-hidden />
      ) : (
        <Image className="h-5 w-5" strokeWidth={1.75} aria-hidden />
      )}
    </span>
  );
}

/**
 * Standalone report upload: POST /api/v1/upload (FormData, field `file`).
 */
export function UploadReportsSection({ roleTitle = "User" }) {
  const inputId = useId();
  const { t } = useLanguage();
  const [pending, setPending] = useState([]);
  const [completed, setCompleted] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [copiedKey, setCopiedKey] = useState("");
  const [preview, setPreview] = useState(null); // { url, mimeType, name }
  const [removingKey, setRemovingKey] = useState("");
  const [filters, setFilters] = useState({ q: "", reportType: "", tag: "" });
  const [groupMode, setGroupMode] = useState("date"); // date | type | tag
  const [selected, setSelected] = useState(() => new Set());
  const [shareState, setShareState] = useState({ creating: false, token: "", expiresAt: "", err: "", ok: "" });
  const [shareTtl, setShareTtl] = useState(60);
  const [sharePackName, setSharePackName] = useState("");
  const [sharePacks, setSharePacks] = useState([]);
  const [sharePacksLoading, setSharePacksLoading] = useState(false);
  const [sharePacksError, setSharePacksError] = useState("");
  const [revokingPackId, setRevokingPackId] = useState("");
  const [editing, setEditing] = useState(null); // { item }
  const [savingMeta, setSavingMeta] = useState(false);

  const [shareDoctorQuery, setShareDoctorQuery] = useState("");
  const [shareDoctorResults, setShareDoctorResults] = useState([]);
  const [shareDoctorLoading, setShareDoctorLoading] = useState(false);
  const [shareDoctorSelected, setShareDoctorSelected] = useState(null); // { userId, name, ... }
  const [shareDoctorState, setShareDoctorState] = useState({ granting: false, ok: "", err: "" });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetchMyUploads({ page: 1, limit: 50 });
        if (!alive) return;
        const items = Array.isArray(res?.items) ? res.items : [];
        setCompleted((existing) => {
          const byKey = new Map(existing.map((x) => [x.key, x]));
          for (const row of items) {
            const att = row?.attachment ?? {};
            const dbId = row?.id ? String(row.id) : "";
            const key = dbId || String(att.publicId || "");
            if (!key) continue;
            byKey.set(key, {
              key,
              dbId,
              name: row?.title || att.originalName || "Upload",
              title: row?.title || "",
              reportType: row?.reportType || "other",
              tags: row?.tags || [],
              reportDate: row?.reportDate || null,
              note: row?.note || "",
              url: att.url || "",
              mimeType: att.mimeType || "",
              sizeBytes: att.sizeBytes,
            });
          }
          return Array.from(byKey.values());
        });
      } catch {
        // Ignore; user might be logged out or endpoint unavailable
      } finally {
        if (alive) setLoadingList(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      setSharePacksLoading(true);
      setSharePacksError("");
      try {
        const items = await listMyUploadSharePacks({ limit: 50 });
        if (!alive) return;
        setSharePacks(Array.isArray(items) ? items : []);
      } catch (e) {
        if (!alive) return;
        setSharePacksError(parseUploadApiError(e));
      } finally {
        if (alive) setSharePacksLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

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
        const { attachment: att, uploadedReportId } = await uploadReportFile(file, (pct) => {
          const overall = ((done + pct / 100) / total) * 100;
          setProgress(Math.round(overall));
        });
        const dbId = uploadedReportId ? String(uploadedReportId) : "";
        const rowKey = dbId || String(att.publicId || key);
        setCompleted((c) => [
          ...c,
          {
            key: rowKey,
            dbId,
            name: att.originalName || file.name,
            title: "",
            reportType: "other",
            tags: [],
            reportDate: null,
            note: "",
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

  const visible = useMemo(() => {
    const q = String(filters.q || "").trim().toLowerCase();
    const type = String(filters.reportType || "").trim();
    const tag = String(filters.tag || "").trim().toLowerCase();
    return (completed || []).filter((x) => {
      if (type && String(x.reportType || "") !== type) return false;
      if (tag && !(Array.isArray(x.tags) ? x.tags : []).some((t) => String(t || "").toLowerCase() === tag)) return false;
      if (!q) return true;
      const hay = [x.name, x.title, x.note, x.mimeType].map((v) => String(v || "").toLowerCase()).join(" ");
      return hay.includes(q);
    });
  }, [completed, filters]);

  const visibleSorted = useMemo(() => {
    const list = Array.isArray(visible) ? [...visible] : [];
    return list.sort((a, b) => {
      const aKey = a.reportDate || a.createdAt || 0;
      const bKey = b.reportDate || b.createdAt || 0;
      return new Date(bKey).getTime() - new Date(aKey).getTime();
    });
  }, [visible]);

  const bulkSelectVisible = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const item of visibleSorted) next.add(item.key);
      return next;
    });
  };

  const bulkClearSelection = () => setSelected(new Set());

  const sharePackKey = (tokenHashLikeOrId) => `hb:uploadSharePackToken:${String(tokenHashLikeOrId || "")}`;
  const rememberPackToken = ({ packId, token }) => {
    try {
      if (!packId || !token) return;
      localStorage.setItem(sharePackKey(packId), String(token));
    } catch {
      // ignore
    }
  };
  const recallPackToken = (packId) => {
    try {
      return localStorage.getItem(sharePackKey(packId)) || "";
    } catch {
      return "";
    }
  };

  function formatDayLabel(item) {
    const d = item?.reportDate || item?.createdAt;
    const dt = new Date(d);
    if (Number.isNaN(dt.getTime())) return "Unknown date";
    return dt.toLocaleDateString([], { weekday: "short", year: "numeric", month: "short", day: "2-digit" });
  }

  const selectedIds = useMemo(() => {
    const ids = [];
    for (const key of selected) {
      const item = completed.find((x) => x.key === key);
      if (item?.dbId) ids.push(String(item.dbId));
    }
    return ids;
  }, [selected, completed]);

  const removeUploaded = async (item) => {
    if (!item?.dbId) {
      setCompleted((c) => c.filter((x) => x.key !== item.key));
      return;
    }
    setRemovingKey(item.key);
    setError("");
    try {
      await deleteMyUpload(item.dbId);
      setCompleted((c) => c.filter((x) => x.key !== item.key));
    } catch (e) {
      setError(parseUploadApiError(e));
    } finally {
      setRemovingKey("");
    }
  };

  const handleShareDoctorSearch = async (val) => {
    setShareDoctorQuery(val);
    setShareDoctorState({ granting: false, ok: "", err: "" });
    const q = String(val || "").trim();
    if (q.length < 2) {
      setShareDoctorResults([]);
      setShareDoctorSelected(null);
      return;
    }
    setShareDoctorLoading(true);
    try {
      const items = await searchDoctors({ search: q, limit: 6 });
      setShareDoctorResults(Array.isArray(items) ? items : []);
    } catch {
      setShareDoctorResults([]);
    } finally {
      setShareDoctorLoading(false);
    }
  };

  const grantSelectedDoctorAccess = async () => {
    const docId = String(shareDoctorSelected?.userId || shareDoctorSelected?._id || "").trim();
    if (!docId) return;
    setShareDoctorState({ granting: true, ok: "", err: "" });
    try {
      await grantDoctorAccess(docId, "Access granted for viewing my uploaded reports in HealthBook.");
      setShareDoctorState({ granting: false, ok: "Access granted. Doctor can now view your reports in their panel.", err: "" });
    } catch (e) {
      setShareDoctorState({ granting: false, ok: "", err: String(parseUploadApiError(e) || "Failed to grant access") });
    }
  };

  return (
    <PageContainer className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">{t("reportsUploadTitle")}</h2>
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
              {t("reportsUploadBtn")}
            </Button>
          </div>
        </div>

        {uploading ? (
          <div className="mt-4">
            <div className="mb-1 flex justify-between text-xs font-medium text-slate-600">
              <span>{t("reportsUploading")}</span>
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
                    className="shrink-0 text-xs font-semibold text-hb-danger hover:opacity-90 disabled:opacity-50"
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
        <h3 className="text-sm font-semibold text-slate-900">{t("reportsUploadedFiles")}</h3>
        <p className="mt-1 text-xs text-slate-500">Links open in a new tab. URLs are stored on the server (e.g. Cloudinary).</p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block text-left sm:col-span-2">
            <span className="mb-1 block text-sm font-medium text-slate-700">Search</span>
            <input
              value={filters.q}
              onChange={(e) => setFilters((s) => ({ ...s, q: e.target.value }))}
              placeholder="Title, note, filename..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
            />
          </label>
          <label className="block text-left">
            <span className="mb-1 block text-sm font-medium text-slate-700">Type</span>
            <select
              value={filters.reportType}
              onChange={(e) => setFilters((s) => ({ ...s, reportType: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400 focus:ring-4 focus:ring-slate-100"
            >
              <option value="">All</option>
              {["lab", "prescription", "imaging", "discharge", "other"].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </label>
          <label className="block text-left sm:col-span-3">
            <span className="mb-1 block text-sm font-medium text-slate-700">Tag</span>
            <input
              value={filters.tag}
              onChange={(e) => setFilters((s) => ({ ...s, tag: e.target.value }))}
              placeholder="e.g. diabetes"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Group by</div>
          <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
            {[
              { key: "date", label: "Date" },
              { key: "type", label: "Type" },
              { key: "tag", label: "Tag" },
            ].map((x) => (
              <button
                key={x.key}
                type="button"
                onClick={() => setGroupMode(x.key)}
                className={[
                  "rounded-xl px-4 py-2 text-[11px] font-black uppercase tracking-wide transition-all",
                  groupMode === x.key ? "bg-indigo-600 text-white shadow" : "text-slate-600 hover:text-slate-900",
                ].join(" ")}
              >
                {x.label}
              </button>
            ))}
          </div>
        </div>

        {selectedIds.length ? (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold text-slate-700">
              Selected: <span className="font-black text-slate-900">{selectedIds.length}</span>
              <span className="text-slate-500"> • Visible: </span>
              <span className="font-black text-slate-900">{visibleSorted.length}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" fullWidth={false} onClick={bulkSelectVisible} disabled={shareState.creating}>
                {t("reportsSelectVisible")}
              </Button>
              <TextInput
                label={t("reportsPackNameLabel")}
                hideLabel
                value={sharePackName}
                onChange={(e) => setSharePackName(e.target.value)}
                placeholder={t("reportsPackNamePlaceholder")}
              />
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700">
                <span className="text-slate-500">{t("reportsTtlLabel")}</span>
                <select
                  value={shareTtl}
                  onChange={(e) => setShareTtl(Number(e.target.value) || 60)}
                  disabled={shareState.creating}
                  className="bg-transparent outline-none"
                >
                  <option value={15}>{t("reportsTtl15m")}</option>
                  <option value={60}>{t("reportsTtl60m")}</option>
                  <option value={180}>{t("reportsTtl3h")}</option>
                  <option value={1440}>{t("reportsTtl24h")}</option>
                </select>
              </label>
              <Button
                type="button"
                loading={shareState.creating}
                onClick={async () => {
                  setShareState({ creating: true, token: "", expiresAt: "", err: "", ok: "" });
                  try {
                    const res = await createUploadShareLink({ reportIds: selectedIds, ttlMinutes: shareTtl, packName: sharePackName });
                    // We don't receive packId from server; refresh list and remember token against newest pack.
                    try {
                      const items = await listMyUploadSharePacks({ limit: 1 });
                      const newest = Array.isArray(items) ? items[0] : null;
                      if (newest?.id) rememberPackToken({ packId: newest.id, token: res.token });
                    } catch {
                      // ignore
                    }
                    setShareState({ creating: false, token: res.token, expiresAt: res.expiresAt, err: "", ok: t("reportsShareLinkCreated") });
                  } catch (e) {
                    setShareState({ creating: false, token: "", expiresAt: "", err: parseUploadApiError(e), ok: "" });
                  }
                }}
              >
                {t("reportsCreateShareLink")}
              </Button>
              {shareState.token ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={async () => {
                    setShareState({ creating: true, token: "", expiresAt: "", err: "", ok: "" });
                    try {
                      const res = await createUploadShareLink({ reportIds: selectedIds, ttlMinutes: shareTtl, packName: sharePackName });
                      try {
                        const items = await listMyUploadSharePacks({ limit: 1 });
                        const newest = Array.isArray(items) ? items[0] : null;
                        if (newest?.id) rememberPackToken({ packId: newest.id, token: res.token });
                      } catch {
                        // ignore
                      }
                      setShareState({ creating: false, token: res.token, expiresAt: res.expiresAt, err: "", ok: t("reportsShareLinkCreated") });
                    } catch (e) {
                      setShareState({ creating: false, token: "", expiresAt: "", err: parseUploadApiError(e), ok: "" });
                    }
                  }}
                  disabled={shareState.creating}
                >
                  {t("reportsNewLink")}
                </Button>
              ) : null}
              <Button type="button" variant="ghost" onClick={bulkClearSelection} disabled={shareState.creating}>
                {t("reportsClearSelection")}
              </Button>
            </div>
          </div>
        ) : null}

        {shareState.err ? <Alert className="mt-3" tone="error">{shareState.err}</Alert> : null}
        {shareState.ok ? <Alert className="mt-3" tone="success">{shareState.ok}</Alert> : null}
        {shareState.token ? (
          <div className="mt-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t("reportsShareLink")}</div>
            <div className="mt-1 font-mono text-xs break-all">
              {`${window.location.origin}/shared/reports/${shareState.token}`}
            </div>
            {shareState.expiresAt ? (
              <div className="mt-2 text-xs text-slate-500">
                {t("reportsExpiresAt")}:{" "}
                <span className="font-semibold text-slate-700">
                  {new Date(shareState.expiresAt).toLocaleString()}
                </span>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-black uppercase tracking-widest text-slate-500">{t("reportsSharePacksTitle")}</div>
              <div className="mt-1 text-xs text-slate-600">{t("reportsSharePacksSubtitle")}</div>
            </div>
            <Button
              variant="secondary"
              fullWidth={false}
              loading={sharePacksLoading}
              onClick={async () => {
                setSharePacksLoading(true);
                setSharePacksError("");
                try {
                  const items = await listMyUploadSharePacks({ limit: 50 });
                  setSharePacks(Array.isArray(items) ? items : []);
                } catch (e) {
                  setSharePacksError(parseUploadApiError(e));
                } finally {
                  setSharePacksLoading(false);
                }
              }}
            >
              {t("reportsSharePacksRefresh")}
            </Button>
          </div>

          {sharePacksError ? <Alert className="mt-3" tone="error">{sharePacksError}</Alert> : null}

          {sharePacksLoading ? (
            <div className="mt-4"><Loader label="Loading share packs..." size="sm" /></div>
          ) : sharePacks.length === 0 ? (
            <div className="mt-4 text-sm text-slate-600">{t("reportsSharePacksEmpty")}</div>
          ) : (
            <div className="mt-4 space-y-2">
              {sharePacks.map((p) => {
                const pid = String(p.id || "");
                const token = recallPackToken(pid);
                const revoked = Boolean(p.revokedAt);
                const exp = p.expiresAt ? new Date(p.expiresAt).toLocaleString() : "";
                return (
                  <div key={pid} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {p.packName ? p.packName : t("reportsUntitledPack")}
                        </div>
                        <div className="mt-1 text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
                          <span className="font-semibold text-slate-700">{p.reportCount ?? 0} reports</span>
                          {revoked ? (
                            <span className="font-black text-hb-danger">{t("reportsSharePacksRevoked")}</span>
                          ) : (
                            <span>Expires: <span className="font-semibold">{exp}</span></span>
                          )}
                        </div>
                        {token ? (
                          <div className="mt-2 font-mono text-[11px] break-all text-slate-700">
                            {`${window.location.origin}/shared/reports/${token}`}
                          </div>
                        ) : (
                          <div className="mt-2 text-[11px] text-slate-500">
                            {t("reportsSharePacksLinkUnavailable")}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {token ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            fullWidth={false}
                            onClick={async () => {
                              const ok = await copyText(`${window.location.origin}/shared/reports/${token}`);
                              setCopiedKey(ok ? pid : "");
                              if (ok) window.setTimeout(() => setCopiedKey(""), 1500);
                            }}
                          >
                            {copiedKey === pid ? t("reportsCopied") : t("reportsCopyPackLink")}
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          variant="ghost"
                          fullWidth={false}
                          disabled={revoked || revokingPackId === pid}
                          loading={revokingPackId === pid}
                          onClick={async () => {
                            if (!pid) return;
                            setRevokingPackId(pid);
                            setSharePacksError("");
                            try {
                              await revokeMyUploadSharePack(pid);
                              const items = await listMyUploadSharePacks({ limit: 50 });
                              setSharePacks(Array.isArray(items) ? items : []);
                            } catch (e) {
                              setSharePacksError(parseUploadApiError(e));
                            } finally {
                              setRevokingPackId("");
                            }
                          }}
                        >
                          {t("reportsSharePacksRevoke")}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {selectedIds.length ? (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-black uppercase tracking-widest text-slate-500">Share with doctor (optional)</div>
            <div className="mt-1 text-xs text-slate-600">
              Grant access so your doctor can view reports directly in their patient panel (no token needed).
            </div>

            <div className="mt-3 space-y-2">
              <TextInput
                label="Find doctor"
                placeholder="Search doctor name/specialization…"
                value={shareDoctorQuery}
                onChange={(e) => handleShareDoctorSearch(e.target.value)}
              />
              {shareDoctorLoading ? <Loader label="Searching doctors..." size="sm" /> : null}
              {shareDoctorResults.length ? (
                <div className="space-y-1">
                  {shareDoctorResults.map((d) => (
                    <button
                      key={String(d.userId || d._id)}
                      type="button"
                      onClick={() => {
                        setShareDoctorSelected(d);
                        setShareDoctorResults([]);
                        setShareDoctorQuery(d.name || d.user?.name || "");
                        setShareDoctorState({ granting: false, ok: "", err: "" });
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-left hover:bg-slate-50"
                    >
                      <div className="text-sm font-semibold text-slate-900 truncate">{d.name || d.user?.name || "Doctor"}</div>
                      <div className="text-xs text-slate-500 truncate">{d.specialization || "Doctor"}{d.city ? ` • ${d.city}` : ""}</div>
                    </button>
                  ))}
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  fullWidth={false}
                  loading={shareDoctorState.granting}
                  disabled={!shareDoctorSelected || shareDoctorState.granting}
                  onClick={grantSelectedDoctorAccess}
                >
                  Grant access
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  fullWidth={false}
                  disabled={!shareDoctorSelected || shareDoctorState.granting}
                  onClick={() => {
                    setShareDoctorSelected(null);
                    setShareDoctorQuery("");
                    setShareDoctorResults([]);
                    setShareDoctorState({ granting: false, ok: "", err: "" });
                  }}
                >
                  Clear doctor
                </Button>
              </div>

              {shareDoctorState.ok ? <Alert tone="success">{shareDoctorState.ok}</Alert> : null}
              {shareDoctorState.err ? <Alert tone="error">{shareDoctorState.err}</Alert> : null}
            </div>
          </div>
        ) : null}

        {loadingList ? (
          <p className="mt-4 text-sm text-slate-600">{t("reportsLoading")}</p>
        ) : visibleSorted.length === 0 ? (
          <p className="mt-4 text-sm text-slate-600">{t("reportsNoUploadsYet")}</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {(() => {
              let lastGroup = "";
              const groupLabelFor = (item) => {
                if (groupMode === "type") return String(item.reportType || "other").toUpperCase();
                if (groupMode === "tag") {
                  const tags = Array.isArray(item.tags) ? item.tags : [];
                  return tags.length ? String(tags[0]).toLowerCase() : "untagged";
                }
                return formatDayLabel(item);
              };
              return visibleSorted.map((item) => {
                const group = groupLabelFor(item);
                const showGroup = group !== lastGroup;
                lastGroup = group;
                return (
                  <li key={item.key} className="space-y-2">
                    {showGroup ? (
                      <div className="px-1 pt-2 text-[11px] font-black uppercase tracking-widest text-slate-400">
                        {group}
                      </div>
                    ) : null}
                    <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-3">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={selected.has(item.key)}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setSelected((prev) => {
                      const next = new Set(prev);
                      if (checked) next.add(item.key);
                      else next.delete(item.key);
                      return next;
                    });
                  }}
                  aria-label="Select report"
                />
                {String(item.mimeType || "").startsWith("image/") ? (
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
                    <img src={item.url} alt="" className="h-full w-full object-cover" loading="lazy" />
                  </div>
                ) : (
                  <FileTypeIcon mimeType={item.mimeType} />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-slate-900">{item.title || item.name}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    {item.reportType ? <span className="font-semibold text-slate-700">{String(item.reportType).toUpperCase()}</span> : null}
                    {item.mimeType ? <span className="font-medium text-slate-600">{item.mimeType}</span> : null}
                    {item.sizeBytes ? <span>{formatBytes(item.sizeBytes)}</span> : null}
                    {(item.tags || []).length ? <span>Tags: {(item.tags || []).join(", ")}</span> : null}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreview({ url: item.url, mimeType: item.mimeType, originalName: item.title || item.name, name: item.title || item.name })}
                      className="rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                    >
                      {t("reportsPreview")}
                    </button>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                    >
                      {t("reportsOpen")}
                    </a>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyText(item.url);
                        setCopiedKey(ok ? item.key : "");
                        if (ok) window.setTimeout(() => setCopiedKey(""), 1500);
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {copiedKey === item.key ? t("reportsCopied") : t("reportsCopyLink")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing({ item })}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={removingKey === item.key}
                      onClick={() => removeUploaded(item)}
                      className="rounded-lg border border-hb-danger-border bg-white px-3 py-1.5 text-xs font-semibold text-hb-danger hover:bg-hb-danger-subtle disabled:opacity-60"
                    >
                      {removingKey === item.key ? t("reportsRemoving") : t("reportsRemove")}
                    </button>
                  </div>
                </div>
                    </div>
                  </li>
                );
              });
            })()}
          </ul>
        )}
      </div>

      {editing?.item ? createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 sm:p-6 overflow-hidden animate-fade-in" role="dialog" aria-modal="true">
          <div className="absolute inset-0" onClick={() => !savingMeta && setEditing(null)} />
          <div className="relative w-full max-w-lg rounded-3xl border border-slate-200 bg-white shadow-2xl flex flex-col max-h-[90vh] min-h-0 overflow-hidden">
            <div className="flex items-start justify-between p-6 border-b border-slate-100 bg-white z-10 shrink-0">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{t("reportsEditReport")}</h2>
                <p className="mt-1 text-xs text-slate-500">Add a title, type and tags for easy search.</p>
              </div>
              <button
                type="button"
                className="p-2 hover:bg-slate-100 rounded-full text-slate-500 transition-colors"
                onClick={() => setEditing(null)}
                disabled={savingMeta}
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            <div className="flex-1 min-h-0 p-6 space-y-4 overflow-y-auto overscroll-contain sidebar-scroll bg-slate-50/50">
              <label className="block text-left">
                <span className="mb-1 block text-sm font-semibold text-slate-700">Title</span>
                <input
                  value={editing.item.title || ""}
                  onChange={(e) => setEditing((s) => ({ ...s, item: { ...s.item, title: e.target.value } }))}
                  className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none focus:ring-4 focus:ring-indigo-100 focus:border-indigo-400 shadow-sm"
                />
              </label>
              <label className="block text-left">
                <span className="mb-1 block text-sm font-semibold text-slate-700">Type</span>
                <select
                  value={editing.item.reportType || "other"}
                  onChange={(e) => setEditing((s) => ({ ...s, item: { ...s.item, reportType: e.target.value } }))}
                  className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none focus:ring-4 focus:ring-indigo-100 focus:border-indigo-400 shadow-sm"
                >
                  {["lab", "prescription", "imaging", "discharge", "other"].map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label className="block text-left">
                <span className="mb-1 block text-sm font-semibold text-slate-700">{t("reportsTagsComma")}</span>
                <input
                  value={(editing.item.tags || []).join(", ")}
                  onChange={(e) => setEditing((s) => ({ ...s, item: { ...s.item, tags: String(e.target.value).split(",").map((x) => x.trim()).filter(Boolean) } }))}
                  className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none focus:ring-4 focus:ring-indigo-100 focus:border-indigo-400 shadow-sm"
                />
              </label>
              <label className="block text-left">
                <span className="mb-1 block text-sm font-semibold text-slate-700">Report date</span>
                <input
                  type="date"
                  value={editing.item.reportDate ? String(editing.item.reportDate).slice(0, 10) : ""}
                  onChange={(e) => setEditing((s) => ({ ...s, item: { ...s.item, reportDate: e.target.value || null } }))}
                  className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none focus:ring-4 focus:ring-indigo-100 focus:border-indigo-400 shadow-sm"
                />
              </label>
              <label className="block text-left">
                <span className="mb-1 block text-sm font-semibold text-slate-700">{t("reportsNote")}</span>
                <textarea
                  rows={3}
                  value={editing.item.note || ""}
                  onChange={(e) => setEditing((s) => ({ ...s, item: { ...s.item, note: e.target.value } }))}
                  className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none focus:ring-4 focus:ring-indigo-100 focus:border-indigo-400 shadow-sm"
                />
              </label>
            </div>

            <div className="p-6 border-t border-slate-100 bg-white z-10 shrink-0 flex justify-end gap-3">
              <Button variant="ghost" disabled={savingMeta} onClick={() => setEditing(null)}>Cancel</Button>
              <Button
                loading={savingMeta}
                onClick={async () => {
                  if (!editing?.item?.dbId) return;
                  setSavingMeta(true);
                  setError("");
                  try {
                    const saved = await updateMyUpload(editing.item.dbId, {
                      title: editing.item.title,
                      reportType: editing.item.reportType,
                      tags: editing.item.tags,
                      reportDate: editing.item.reportDate,
                      note: editing.item.note,
                    });
                    setCompleted((prev) =>
                      prev.map((x) =>
                        x.dbId === editing.item.dbId
                          ? {
                              ...x,
                              title: saved.title,
                              name: saved.title || x.name,
                              reportType: saved.reportType,
                              tags: saved.tags,
                              reportDate: saved.reportDate,
                              note: saved.note,
                            }
                          : x,
                      ),
                    );
                    setEditing(null);
                  } catch (e) {
                    setError(parseUploadApiError(e));
                  } finally {
                    setSavingMeta(false);
                  }
                }}
              >
                Save
              </Button>
            </div>
          </div>
        </div>,
        document.body
      ) : null}

      <AttachmentPreviewModal
        open={Boolean(preview?.url)}
        attachment={preview}
        title={preview?.name}
        onClose={() => setPreview(null)}
      />

      <p className="text-xs leading-relaxed text-slate-500">
        <span className="font-semibold text-slate-600">Flow:</span> the browser sends each file as{" "}
        <span className="font-mono">multipart/form-data</span> with field <span className="font-mono">file</span>. The API
        validates type and size, uploads to cloud storage, returns a public <span className="font-mono">url</span>, and
        writes an audit entry. This UI uploads one file per request in sequence so progress stays accurate.
      </p>
    </PageContainer>
  );
}
