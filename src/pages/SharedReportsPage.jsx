import { useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { fetchUploadShareLink } from "../services/uploadApi.js";
import { Loader } from "../components/Loader.jsx";
import { Alert } from "../components/Alert.jsx";
import { AttachmentPreviewModal } from "../components/AttachmentPreviewModal.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import { PageContainer } from "../components/PageContainer.jsx";
import { SectionHeader } from "../components/SectionHeader.jsx";

function formatDayLabel(item) {
  const d = item?.reportDate || item?.createdAt;
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toLocaleDateString([], { weekday: "short", year: "numeric", month: "short", day: "2-digit" });
}

export default function SharedReportsPage() {
  const { token } = useParams();
  const { t } = useLanguage();
  const [state, setState] = useState({ loading: true, err: "", items: [], expiresAt: "" });
  const [preview, setPreview] = useState(null); // { url, mimeType, name }

  useEffect(() => {
    let alive = true;
    (async () => {
      setState({ loading: true, err: "", items: [], expiresAt: "" });
      try {
        const res = await fetchUploadShareLink(token);
        if (!alive) return;
        setState({
          loading: false,
          err: "",
          items: Array.isArray(res?.items) ? res.items : [],
          expiresAt: res?.expiresAt || "",
        });
      } catch (e) {
        if (!alive) return;
        const msg = e?.response?.data?.message || e?.message || t("sharedReportsInvalid");
        setState({ loading: false, err: String(msg), items: [], expiresAt: "" });
      }
    })();
    return () => {
      alive = false;
    };
  }, [token]);

  const itemsSorted = useMemo(() => {
    const list = Array.isArray(state.items) ? [...state.items] : [];
    return list.sort((a, b) => {
      const aKey = a.reportDate || a.createdAt || 0;
      const bKey = b.reportDate || b.createdAt || 0;
      return new Date(bKey).getTime() - new Date(aKey).getTime();
    });
  }, [state.items]);

  return (
    <div className="hb-app-root px-4 sm:px-6">
      <PageContainer size="md" className="py-10 space-y-4">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <SectionHeader
            eyebrow={t("sharedReportsEyebrow")}
            title={t("sharedReportsTitle")}
            subtitle={
              state.expiresAt
                ? `${t("reportsExpiresAt")}: ${new Date(state.expiresAt).toLocaleString()}`
                : undefined
            }
            actions={(
              <Link
                to="/"
                className="rounded-xl border border-slate-200 bg-white px-4 h-10 inline-flex items-center text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                {t("sharedReportsHome")}
              </Link>
            )}
          />
        </div>

        {state.loading ? <Loader label={t("sharedReportsLoading")} /> : null}
        {state.err ? <Alert tone="error">{state.err}</Alert> : null}

        {!state.loading && !state.err ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="text-sm font-semibold text-slate-900">{t("sharedReportsFiles")}</div>
            <div className="mt-4 space-y-2">
              {itemsSorted.length === 0 ? (
                <div className="text-sm text-slate-500">{t("sharedReportsEmpty")}</div>
              ) : (
                <ul className="space-y-2">
                  {(() => {
                    let lastDay = "";
                    return itemsSorted.map((item) => {
                      const day = formatDayLabel(item) || t("sharedReportsUnknownDate");
                      const showDay = day !== lastDay;
                      lastDay = day;
                      const url = item?.attachment?.url || "";
                      const mimeType = item?.attachment?.mimeType || "";
                      const title = item?.title || item?.attachment?.originalName || "Report";
                      return (
                        <li key={item.id} className="space-y-2">
                          {showDay ? (
                            <div className="px-1 pt-2 text-[11px] font-black uppercase tracking-widest text-slate-400">
                              {day}
                            </div>
                          ) : null}
                          <div className="rounded-2xl border border-slate-100 bg-slate-50/60 px-4 py-3 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="truncate text-sm font-semibold text-slate-900">{title}</div>
                              <div className="mt-1 text-xs text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
                                {item.reportType ? <span className="font-semibold text-slate-700">{String(item.reportType).toUpperCase()}</span> : null}
                                {mimeType ? <span>{mimeType}</span> : null}
                                {(item.tags || []).length ? <span>Tags: {(item.tags || []).join(", ")}</span> : null}
                              </div>
                              {item.note ? <div className="mt-2 text-xs text-slate-600">{item.note}</div> : null}
                            </div>
                            <div className="shrink-0 flex gap-2">
                              <button
                                type="button"
                                onClick={() => setPreview({ url, mimeType, originalName: title, name: title })}
                                className="rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                                disabled={!url}
                              >
                                {t("reportsPreview")}
                              </button>
                              <a
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                {t("reportsOpen")}
                              </a>
                            </div>
                          </div>
                        </li>
                      );
                    });
                  })()}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </PageContainer>

      <AttachmentPreviewModal
        open={Boolean(preview?.url)}
        attachment={preview}
        title={preview?.name}
        onClose={() => setPreview(null)}
      />
    </div>
  );
}

