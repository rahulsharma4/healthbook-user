import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useParams } from "react-router-dom";

import { Loader } from "../components/Loader.jsx";
import { Button } from "../components/Button.jsx";
import { StatusPill } from "../components/StatusPill.jsx";
import { TextInput } from "../components/TextInput.jsx";
import { SuggestionCombo } from "../components/SuggestionCombo.jsx";
import { VitalsTrend } from "../components/VitalsTrend.jsx";
import { PageContainer } from "../components/PageContainer.jsx";
import { SectionHeader } from "../components/SectionHeader.jsx";
import { Tabs } from "../components/Tabs.jsx";
import { EmptyState } from "../components/EmptyState.jsx";
import { AttachmentPreviewModal } from "../components/AttachmentPreviewModal.jsx";
import { useToast } from "../components/ToastProvider.jsx";
import { fetchUploadShareLink } from "../services/uploadApi.js";
import { fetchConversations, sendMessage as sendChatMessage } from "../services/messagingApi.js";
import {
  fetchPatientUploads,
  fetchDoctorPatientAccessLogs,
  fetchDoctorPatientAccessStatus,
  fetchDoctorPatientSummary,
  redeemShareToken,
} from "../services/doctorApi.js";
import { 
  fetchDoctorPatientFullHistory, 
  fetchDoctorPatientRecords, 
  fetchRecordVersions, 
  fetchDoctorPatientMedicineAdherenceStats,
} from "../services/doctorApi.js";
import { getApiErrorMessage as parseApiError } from "../utils/apiError.js";
import { CreateRecordModal } from "./components/CreateRecordModal.jsx";
import { RecordCard } from "./components/RecordCard.jsx";
import {
  ALLERGY_SUGGESTIONS,
  COMMON_STRENGTH_SUGGESTIONS,
  DIAGNOSIS_SUGGESTIONS,
  DURATION_SUGGESTIONS,
  FREQUENCY_SUGGESTIONS,
  SYMPTOM_SUGGESTIONS,
  TESTS_SUGGESTIONS,
  WARNINGS_SUGGESTIONS,
  normalizeMedicineRow,
  parseVitalsFromForm,
  validateDiagnosisIcd,
  validateFollowUpDate,
} from "../utils/medicalRecordForm.js";

function extractShareToken(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  // Allow pasting full URL like /shared/reports/:token or /upload/share/:token
  const parts = s.split("/").filter(Boolean);
  const last = parts[parts.length - 1] || "";
  // If querystring exists, strip
  return String(last).split("?")[0].split("#")[0].trim();
}

function formatDayLabelFromReport(item) {
  const d = item?.reportDate || item?.createdAt;
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toLocaleDateString([], { weekday: "short", year: "numeric", month: "short", day: "2-digit" });
}

export default function DoctorPatientPage() {
  const { id } = useParams();
  const patientId = String(id || "").trim();
  const { push: pushToast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState("overview"); // overview | records | reports | access
  const [mode, setMode] = useState("mine"); // mine | full
  const [showAddModal, setShowAddModal] = useState(false);
  const limit = 10;

  const [reportsTokenInput, setReportsTokenInput] = useState("");
  const [reportsSource, setReportsSource] = useState("access"); // access | share
  const [reportsState, setReportsState] = useState({ loading: false, error: "", expiresAt: "", items: [] });
  const [reportPreview, setReportPreview] = useState(null); // attachment
  const [reminderState, setReminderState] = useState({ sending: false });

  const [reportsFilters, setReportsFilters] = useState({ q: "", reportType: "", tag: "" });
  const [reportsGroupMode, setReportsGroupMode] = useState("date"); // date | type | tag

  const [accessState, setAccessState] = useState({
    loading: false,
    error: "",
    grant: null,
    items: [],
    cursor: null,
    hasMore: false,
    loadingMore: false,
  });

  const [redeemTokenInput, setRedeemTokenInput] = useState("");
  const [redeemState, setRedeemState] = useState({ redeeming: false, error: "" });

  const [patientSummary, setPatientSummary] = useState({ loading: false, error: "", data: null });

  const [state, setState] = useState({ loading: true, error: "" });
  const [records, setRecords] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [adherence, setAdherence] = useState({
    loading: false,
    error: "",
    days: 7,
    totals: null,
    adherencePercent: 0,
    daily: [],
    byMedicine: [],
  });

  const [versionsModal, setVersionsModal] = useState({
    open: false,
    loading: false,
    error: "",
    recordId: "",
    rootId: "",
    versions: [],
  });

  const loadAll = async (isRefresh = false) => {
    if (isRefresh) {
      setState({ loading: true, error: "" });
      setNextCursor(null);
      setHasMore(false);
    }
    try {
      const res =
        mode === "full"
          ? await fetchDoctorPatientFullHistory(patientId, { limit })
          : await fetchDoctorPatientRecords(patientId, { limit });
      setRecords(res.records ?? []);
      setNextCursor(res.nextCursor ?? null);
      setHasMore(Boolean(res.hasMore));
      setState({ loading: false, error: "" });
    } catch (e) {
      setRecords([]);
      setNextCursor(null);
      setHasMore(false);
      setState({ loading: false, error: parseApiError(e, "Failed to load patient records") });
    }
  };

  const loadAccess = async (isRefresh = false) => {
    if (!patientId) return;
    if (isRefresh) {
      setAccessState({ loading: true, error: "", grant: null, items: [], cursor: null, hasMore: false, loadingMore: false });
    } else {
      setAccessState((s) => ({ ...s, loading: true, error: "" }));
    }
    try {
      const statusRes = await fetchDoctorPatientAccessStatus(patientId);
      const grant = statusRes?.grant ?? null;
      setAccessState((s) => ({ ...s, grant }));

      // Logs require active grant; if not active, we stop here and just show status/guidance.
      if (!grant || String(grant.status) !== "active") {
        setAccessState((s) => ({ ...s, loading: false, items: [], cursor: null, hasMore: false }));
        return;
      }

      const logsRes = await fetchDoctorPatientAccessLogs(patientId, { limit: 50 });
      setAccessState((s) => ({
        ...s,
        loading: false,
        error: "",
        items: logsRes?.items ?? [],
        cursor: logsRes?.nextCursor ?? null,
        hasMore: Boolean(logsRes?.hasMore),
        loadingMore: false,
      }));
    } catch (e) {
      setAccessState((s) => ({ ...s, loading: false, error: parseApiError(e) || "Failed to load access history" }));
    }
  };

  const loadMoreAccess = async () => {
    if (accessState.loadingMore || !accessState.hasMore || !accessState.cursor) return;
    setAccessState((s) => ({ ...s, loadingMore: true, error: "" }));
    try {
      const logsRes = await fetchDoctorPatientAccessLogs(patientId, { cursor: accessState.cursor, limit: 50 });
      setAccessState((s) => ({
        ...s,
        loadingMore: false,
        items: [...(s.items ?? []), ...(logsRes?.items ?? [])],
        cursor: logsRes?.nextCursor ?? null,
        hasMore: Boolean(logsRes?.hasMore),
      }));
    } catch (e) {
      setAccessState((s) => ({ ...s, loadingMore: false, error: parseApiError(e) || "Failed to load more logs" }));
    }
  };

  const doRedeemToken = async () => {
    if (redeemState.redeeming) return;
    const token = extractShareToken(redeemTokenInput);
    if (!token) {
      setRedeemState({ redeeming: false, error: "Paste a valid token (or full link)." });
      return;
    }
    setRedeemState({ redeeming: true, error: "" });
    try {
      await redeemShareToken(token);
      setRedeemTokenInput("");
      pushToast({ type: "success", message: "Access token redeemed. Grant activated." });
      await loadAccess(true);
    } catch (e) {
      setRedeemState({ redeeming: false, error: parseApiError(e) || "Failed to redeem token" });
      return;
    } finally {
      setRedeemState((s) => ({ ...s, redeeming: false }));
    }
  };

  const loadPatientSummary = async () => {
    if (!patientId) return;
    // Summary requires active grant; avoid noisy errors when grant isn't active yet.
    if (!accessState.grant || String(accessState.grant.status) !== "active") {
      setPatientSummary({ loading: false, error: "", data: null });
      return;
    }
    setPatientSummary({ loading: true, error: "", data: null });
    try {
      const res = await fetchDoctorPatientSummary(patientId);
      setPatientSummary({ loading: false, error: "", data: res?.summary ?? null });
    } catch (e) {
      setPatientSummary({ loading: false, error: parseApiError(e) || "Failed to load patient summary", data: null });
    }
  };

  const computeAgeYears = (isoDob) => {
    try {
      if (!isoDob) return null;
      const d = new Date(isoDob);
      if (Number.isNaN(d.getTime())) return null;
      const now = new Date();
      let age = now.getFullYear() - d.getFullYear();
      const m = now.getMonth() - d.getMonth();
      if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age -= 1;
      return age >= 0 && age <= 130 ? age : null;
    } catch {
      return null;
    }
  };

  const openOrCreateChat = async () => {
    if (!patientId) return;
    try {
      const convos1 = await fetchConversations();
      const existing = (convos1 ?? []).find((c) => String(c?.otherUser?.id ?? "") === String(patientId));
      if (existing?.id) {
        navigate(`/doctor/messaging?c=${encodeURIComponent(String(existing.id))}`);
        return;
      }
      await sendChatMessage({
        receiverId: patientId,
        text: "Hello! How can I help you today?",
        messageType: "text",
      });
      const convos2 = await fetchConversations();
      const created = (convos2 ?? []).find((c) => String(c?.otherUser?.id ?? "") === String(patientId));
      if (created?.id) {
        navigate(`/doctor/messaging?c=${encodeURIComponent(String(created.id))}`);
      } else {
        navigate("/doctor/messaging");
      }
    } catch (e) {
      pushToast({ tone: "error", title: "Failed", message: parseApiError(e, "Could not open chat") });
    }
  };

  useEffect(() => {
    loadAll(true);
  }, [patientId, mode]);

  useEffect(() => {
    if (tab !== "access") return;
    loadAccess(true);
  }, [tab, patientId]);

  useEffect(() => {
    if (tab !== "overview") return;
    loadPatientSummary();
  }, [tab, patientId, accessState.grant?.status]);

  const loadAdherence = async (days = 7) => {
    setAdherence((s) => ({ ...s, loading: true, error: "", days }));
    try {
      const data = await fetchDoctorPatientMedicineAdherenceStats(patientId, { days });
      setAdherence({
        loading: false,
        error: "",
        days: data.days ?? days,
        totals: data.totals ?? null,
        adherencePercent: Number(data.adherencePercent ?? 0),
        daily: Array.isArray(data.daily) ? data.daily : [],
        byMedicine: Array.isArray(data.byMedicine) ? data.byMedicine : [],
      });
    } catch (e) {
      setAdherence((s) => ({ ...s, loading: false, error: parseApiError(e, "Failed to load adherence") }));
    }
  };

  useEffect(() => {
    if (!patientId) return;
    loadAdherence(7);
  }, [patientId]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore || state.loading) return;
    setLoadingMore(true);
    try {
      const res =
        mode === "full"
          ? await fetchDoctorPatientFullHistory(patientId, { cursor: nextCursor, limit })
          : await fetchDoctorPatientRecords(patientId, { cursor: nextCursor, limit });
      setRecords((prev) => [...prev, ...(res.records ?? [])]);
      setNextCursor(res.nextCursor ?? null);
      setHasMore(Boolean(res.hasMore));
    } catch (e) {
      setState((s) => ({ ...s, error: parseApiError(e, "Failed to load more records") }));
    } finally {
      setLoadingMore(false);
    }
  };

  const openVersions = async (record) => {
    const recordId = String(record?.id ?? "");
    if (!recordId) return;
    setVersionsModal({ open: true, loading: true, error: "", recordId, rootId: "", versions: [] });
    try {
      const res = await fetchRecordVersions(recordId);
      setVersionsModal({
        open: true,
        loading: false,
        error: "",
        recordId,
        rootId: String(res?.rootId ?? ""),
        versions: Array.isArray(res?.versions) ? res.versions : [],
      });
    } catch (e) {
      setVersionsModal((s) => ({ ...s, loading: false, error: parseApiError(e, "Failed to load versions") }));
    }
  };

  const closeVersions = () => setVersionsModal({ open: false, loading: false, error: "", recordId: "", rootId: "", versions: [] });

  const jumpToRecord = (id) => {
    const rid = String(id || "");
    if (!rid) return;
    closeVersions();
    window.location.hash = `record-${rid}`;
    window.setTimeout(() => {
      const el = document.getElementById(`record-${rid}`);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  const loadSharedReports = async () => {
    const token = extractShareToken(reportsTokenInput);
    if (!token) {
      setReportsState({ loading: false, error: "Paste a share link token to load reports.", expiresAt: "", items: [] });
      return;
    }
    setReportsState({ loading: true, error: "", expiresAt: "", items: [] });
    try {
      const res = await fetchUploadShareLink(token);
      setReportsState({
        loading: false,
        error: "",
        expiresAt: res?.expiresAt || "",
        items: Array.isArray(res?.items) ? res.items : [],
      });
    } catch (e) {
      const msg = e?.response?.data?.message || e?.message || "Invalid or expired link";
      setReportsState({ loading: false, error: String(msg), expiresAt: "", items: [] });
    }
  };

  const loadReportsViaAccess = async () => {
    if (!patientId) return;
    setReportsState({ loading: true, error: "", expiresAt: "", items: [] });
    try {
      const res = await fetchPatientUploads(patientId, {
        page: 1,
        limit: 50,
        q: reportsFilters.q || undefined,
        reportType: reportsFilters.reportType || undefined,
        tag: reportsFilters.tag || undefined,
      });
      setReportsState({ loading: false, error: "", expiresAt: "", items: Array.isArray(res?.items) ? res.items : [] });
    } catch (e) {
      setReportsState({ loading: false, error: parseApiError(e, "Failed to load reports (access required)"), expiresAt: "", items: [] });
    }
  };

  const sendReportsReminder = async () => {
    if (reminderState.sending) return;
    setReminderState({ sending: true });
    try {
      const text =
        "Hi, please share your latest reports in HealthBook.\n\n" +
        "Steps:\n" +
        "1) Patient Dashboard → Reports\n" +
        "2) Select reports → Create share link\n" +
        "3) Send me the link/token here\n\n" +
        "Thanks.";
      await sendChatMessage({ receiverId: patientId, text, messageType: "text" });
      pushToast({ tone: "success", title: "Sent", message: "Request message sent to patient." });
    } catch (e) {
      pushToast({ tone: "error", title: "Failed", message: parseApiError(e, "Could not send message") });
    } finally {
      setReminderState({ sending: false });
    }
  };

  const reportsSorted = useMemo(() => {
    const list = Array.isArray(reportsState.items) ? [...reportsState.items] : [];
    return list.sort((a, b) => {
      const aKey = a.reportDate || a.createdAt || 0;
      const bKey = b.reportDate || b.createdAt || 0;
      return new Date(bKey).getTime() - new Date(aKey).getTime();
    });
  }, [reportsState.items]);

  return (
    <>
      <PageContainer size="xl" className="space-y-6 pb-20">
        <SectionHeader
          eyebrow="Patient"
          title="Patient profile"
          subtitle={`Patient ID: ${patientId}`}
          actions={(
            <div className="flex gap-2">
              <Button variant="secondary" fullWidth={false} onClick={() => setShowAddModal(true)}>
                + Create record
              </Button>
              <Link
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 h-10 text-sm font-semibold text-slate-900 hover:bg-slate-50"
                to="/doctor/stats"
              >
                Back
              </Link>
            </div>
          )}
        />

        <Tabs
          active={tab}
          onChange={setTab}
          tabs={[
            { key: "overview", label: "Overview", badge: 0 },
            { key: "records", label: "Records", badge: 0 },
            { key: "reports", label: "Reports", badge: 0 },
            { key: "access", label: "Access history", badge: 0 },
          ]}
        />

        {/* Vitals Trends */}
        {tab === "overview" ? (
          <div className="space-y-4">
            {/* Sticky patient summary */}
            <div className="sticky top-3 z-20">
              <div className="rounded-3xl border border-slate-200 bg-white/90 backdrop-blur supports-[backdrop-filter]:bg-white/70 p-5 shadow-sm">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="text-xs font-black uppercase tracking-widest text-slate-500">Patient summary</div>
                    <div className="mt-1 text-lg font-extrabold text-slate-900 truncate">
                      {patientSummary.loading ? "Loading..." : patientSummary.data?.patient?.name || "Patient"}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      {(() => {
                        const p = patientSummary.data?.profile;
                        const ageFromDob = computeAgeYears(p?.dateOfBirth);
                        const age = ageFromDob ?? (p?.age ?? null);
                        const blood = String(p?.bloodGroup || "").trim();
                        const allergies = Array.isArray(p?.allergies) ? p.allergies.filter(Boolean) : [];
                        const latest = records?.[0] || null;
                        const lastVisit = latest?.createdAt ? new Date(latest.createdAt).toLocaleString() : "";
                        const medsCount = Array.isArray(latest?.medicines) ? latest.medicines.length : 0;

                        return (
                          <>
                            <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-bold text-slate-700">
                              ID: <span className="font-mono">{patientId}</span>
                            </span>
                            {age != null ? (
                              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-bold text-slate-700">
                                Age: {age}y
                              </span>
                            ) : null}
                            {blood ? (
                              <span className="rounded-full border border-hb-danger-border bg-hb-danger-subtle px-3 py-1 font-black text-hb-danger">
                                Blood: {blood.toUpperCase()}
                              </span>
                            ) : null}
                            {lastVisit ? (
                              <span className="rounded-full border border-slate-200 bg-white px-3 py-1 font-semibold text-slate-700">
                                Last visit: <span className="font-bold">{lastVisit}</span>
                              </span>
                            ) : null}
                            {records.length ? (
                              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 font-black text-indigo-800">
                                Active meds: {medsCount}
                              </span>
                            ) : null}
                            {allergies.length ? (
                              <span className="rounded-full border border-hb-warning-border bg-hb-warning-subtle px-3 py-1 font-black text-hb-warning">
                                Allergies: {allergies.slice(0, 3).join(", ")}
                                {allergies.length > 3 ? "…" : ""}
                              </span>
                            ) : null}
                          </>
                        );
                      })()}
                    </div>

                    {patientSummary.error ? (
                      <div className="mt-3 text-xs font-semibold text-hb-danger">
                        {patientSummary.error}
                      </div>
                    ) : null}

                    {!accessState.grant || String(accessState.grant.status) !== "active" ? (
                      <div className="mt-3 rounded-2xl border border-hb-warning-border bg-hb-warning-subtle px-3 py-2 text-xs font-semibold text-hb-warning">
                        Patient details (DOB/blood group/allergies) require an active access grant. Use the Access tab to redeem token or ask patient to grant access.
                      </div>
                    ) : null}
                  </div>

                  {/* Quick actions */}
                  <div className="flex flex-wrap gap-2 sm:justify-end">
                    <Button fullWidth={false} onClick={openOrCreateChat}>
                      Message
                    </Button>
                    <Button variant="secondary" fullWidth={false} onClick={() => setShowAddModal(true)}>
                      Create record
                    </Button>
                    <Button variant="secondary" fullWidth={false} onClick={() => setTab("reports")}>
                      View reports
                    </Button>
                    <Button
                      variant="ghost"
                      fullWidth={false}
                      disabled={!records?.[0]?.id}
                      onClick={() => records?.[0]?.id && downloadPrescriptionBlob(records[0].id)}
                    >
                      Download latest Rx
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            {/* Smart empty state */}
            {!state.loading && !state.error && records.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <EmptyState
                  title="No consultations yet"
                  description="Create the first consultation record to start the patient timeline (vitals, prescriptions, tests, and follow-ups)."
                  action={
                    <Button fullWidth={false} onClick={() => setShowAddModal(true)}>
                      + Create first record
                    </Button>
                  }
                />
              </div>
            ) : null}

            {/* Vitals trend */}
            {!state.loading && records.length > 0 ? (
              <div className="space-y-3">
                <div className="text-xs font-bold uppercase tracking-widest text-slate-500 px-4">Health Trends (Vitals)</div>
                <VitalsTrend records={records} />
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Medicine adherence */}
        {tab === "overview" ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-slate-500">Medicine adherence</div>
              <div className="text-lg font-extrabold text-slate-900 mt-1">Last {adherence.days} days</div>
            </div>
            <div className="flex gap-2">
              {[7, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => loadAdherence(d)}
                  disabled={adherence.loading}
                  className={[
                    "h-9 px-4 rounded-2xl text-[11px] font-black border transition-all",
                    adherence.days === d
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50",
                  ].join(" ")}
                >
                  {d}d
                </button>
              ))}
            </div>
          </div>

          {adherence.loading ? <div className="mt-4"><Loader label="Loading adherence..." /></div> : null}
          {adherence.error ? (
            <div className="mt-4 rounded-2xl border border-hb-danger-border bg-hb-danger-subtle px-4 py-3 text-sm font-bold text-hb-danger">
              {adherence.error}
            </div>
          ) : null}

          {adherence.totals ? (
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { label: "Total", v: adherence.totals.total },
                { label: "Taken", v: adherence.totals.taken },
                { label: "Skipped", v: adherence.totals.skipped },
                { label: "Missed", v: adherence.totals.missed },
                { label: "Adh %", v: `${adherence.adherencePercent}%` },
              ].map((x) => (
                <div key={x.label} className="rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3">
                  <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest">{x.label}</div>
                  <div className="text-xl font-extrabold text-slate-900 mt-1">{x.v ?? 0}</div>
                </div>
              ))}
            </div>
          ) : null}

          {(adherence.daily || []).length ? (
            <div className="mt-5">
              <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Daily trend</div>
              <div className="mt-2 space-y-2">
                {(adherence.daily || []).slice(-30).map((d) => {
                  const total = Number(d.total || 0);
                  const taken = Number(d.taken || 0);
                  const skipped = Number(d.skipped || 0);
                  const missed = Number(d.missed || 0);
                  const pending = Number(d.pending || 0);
                  const pct = total ? Math.round(((taken + skipped) / total) * 100) : 0;
                  return (
                    <div key={d.dateKey} className="rounded-2xl border border-slate-100 bg-white px-4 py-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="text-xs font-black text-slate-700">{d.dateKey}</div>
                        <div className="text-[11px] font-extrabold text-slate-900">{pct}%</div>
                      </div>
                      <div className="mt-2 h-2 w-full rounded-full bg-slate-100 overflow-hidden flex">
                        <div className="bg-hb-success" style={{ width: `${total ? (taken / total) * 100 : 0}%` }} />
                        <div className="bg-violet-500" style={{ width: `${total ? (skipped / total) * 100 : 0}%` }} />
                        <div className="bg-hb-danger" style={{ width: `${total ? (missed / total) * 100 : 0}%` }} />
                        <div className="bg-hb-warning" style={{ width: `${total ? (pending / total) * 100 : 0}%` }} />
                      </div>
                      <div className="mt-2 text-[11px] text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
                        <span><span className="font-black text-hb-success">Taken</span> {taken}</span>
                        <span><span className="font-black text-violet-600">Skipped</span> {skipped}</span>
                        <span><span className="font-black text-hb-danger">Missed</span> {missed}</span>
                        <span><span className="font-black text-hb-warning">Pending</span> {pending}</span>
                        <span><span className="font-black text-slate-700">Total</span> {total}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {(adherence.byMedicine || []).length ? (
            <div className="mt-5 space-y-2">
              <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Top medicines</div>
              {(adherence.byMedicine || []).slice(0, 8).map((m) => (
                <div key={m.medicineName} className="rounded-2xl border border-slate-100 bg-white px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">{m.medicineName}</div>
                    <div className="text-[11px] text-slate-500">
                      Taken {m.taken} • Skipped {m.skipped} • Missed {m.missed} • Pending {m.pending}
                    </div>
                  </div>
                  <div className="text-xs font-black text-slate-700">{m.total}</div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
        ) : null}

        {tab === "records" ? (
        <div className="rounded-3xl border border-slate-200 bg-white shadow-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4 bg-slate-50/50">
            <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
              <button
                type="button"
                onClick={() => setMode("mine")}
                className={[
                  "rounded-xl px-5 py-2.5 text-xs font-bold tracking-wide uppercase transition-all",
                  mode === "mine" ? "bg-indigo-600 text-white shadow-lg shadow-indigo-100" : "text-slate-500 hover:text-slate-700",
                ].join(" ")}
              >
                My Consultations
              </button>
              <button
                type="button"
                onClick={() => setMode("full")}
                className={[
                  "rounded-xl px-5 py-2.5 text-xs font-bold tracking-wide uppercase transition-all",
                  mode === "full" ? "bg-indigo-600 text-white shadow-lg shadow-indigo-100" : "text-slate-500 hover:text-slate-700",
                ].join(" ")}
              >
                Full Medical Timeline
              </button>
            </div>
            
            <Button fullWidth={false} onClick={() => setShowAddModal(true)} className="px-6 rounded-2xl shadow-lg shadow-indigo-100">
               + Create Record
            </Button>
          </div>

          <div className="p-6">
            {state.loading ? <Loader label="Compiling medical history..." /> : null}
            {state.error ? (
              <div className="rounded-2xl border border-hb-danger-border bg-hb-danger-subtle px-4 py-3 text-sm font-bold text-hb-danger shadow-sm">
                {state.error}
              </div>
            ) : null}

            {!state.loading && !state.error && records.length === 0 ? (
              <div className="py-12 text-center">
                 <div className="mx-auto w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center text-slate-400 mb-4">
                    <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                 </div>
                 <div className="text-sm font-bold text-slate-900">No medical records found</div>
                 <p className="text-xs text-slate-500 mt-1">Start by creating the first consultation for this patient.</p>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4">
              {records.map((r) => (
                <RecordCard key={r.id} r={r} onOpenVersions={openVersions} />
              ))}
            </div>

            {!state.loading && !state.error && hasMore ? (
              <div className="mt-8 flex justify-center">
                <Button type="button" variant="secondary" loading={loadingMore} onClick={() => void loadMore()} className="px-8 rounded-2xl">
                  Load Older History
                </Button>
              </div>
            ) : null}
          </div>
        </div>
        ) : null}

        {tab === "reports" ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <SectionHeader
              eyebrow="Reports"
              title="Patient reports"
              subtitle="View uploaded reports using access permission, or via a share link token."
            />

            <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-3">
              <div className="lg:col-span-1 rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
                <div className="text-xs font-black uppercase tracking-widest text-slate-500">How to load</div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    variant={reportsSource === "access" ? "secondary" : "ghost"}
                    fullWidth={false}
                    onClick={() => setReportsSource("access")}
                  >
                    With access
                  </Button>
                  <Button
                    variant={reportsSource === "share" ? "secondary" : "ghost"}
                    fullWidth={false}
                    onClick={() => setReportsSource("share")}
                  >
                    Share link
                  </Button>
                </div>

                {reportsSource === "access" ? (
                  <div className="mt-4 space-y-3">
                    <div className="text-xs text-slate-600 leading-relaxed">
                      Requires the patient to grant you access (Access Control). Once access is active, reports appear here.
                    </div>
                    <TextInput
                      label="Search"
                      value={reportsFilters.q}
                      onChange={(e) => setReportsFilters((s) => ({ ...s, q: e.target.value }))}
                      placeholder="Search title, filename, note…"
                    />
                    <TextInput
                      label="Report type (optional)"
                      value={reportsFilters.reportType}
                      onChange={(e) => setReportsFilters((s) => ({ ...s, reportType: e.target.value }))}
                      placeholder="e.g. lab, xray, mri, prescription"
                    />
                    <TextInput
                      label="Tag (optional)"
                      value={reportsFilters.tag}
                      onChange={(e) => setReportsFilters((s) => ({ ...s, tag: e.target.value }))}
                      placeholder="e.g. thyroid"
                    />
                    <div className="flex gap-2">
                      <Button fullWidth={false} onClick={loadReportsViaAccess} loading={reportsState.loading}>
                        Load reports
                      </Button>
                      <Button
                        variant="secondary"
                        fullWidth={false}
                        disabled={reportsState.loading}
                        onClick={() => setReportsFilters({ q: "", reportType: "", tag: "" })}
                      >
                        Reset
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    <div className="text-xs text-slate-600 leading-relaxed">
                      Ask the patient to generate a “Share reports” link, then paste the token/link below.
                    </div>
                    <Button
                      variant="secondary"
                      fullWidth
                      loading={reminderState.sending}
                      onClick={sendReportsReminder}
                      disabled={!patientId}
                    >
                      Send reminder to patient
                    </Button>
                    <TextInput
                      label="Paste token or link"
                      value={reportsTokenInput}
                      onChange={(e) => setReportsTokenInput(e.target.value)}
                      placeholder="e.g. https://.../shared/reports/<token>"
                    />
                    <div className="flex gap-2">
                      <Button fullWidth={false} onClick={loadSharedReports} loading={reportsState.loading}>
                        Load reports
                      </Button>
                      <Button
                        variant="secondary"
                        fullWidth={false}
                        onClick={() => {
                          setReportsTokenInput("");
                          setReportsState({ loading: false, error: "", expiresAt: "", items: [] });
                        }}
                        disabled={reportsState.loading}
                      >
                        Clear
                      </Button>
                    </div>
                  </div>
                )}

                {reportsState.error ? (
                  <div className="mt-3 rounded-2xl border border-hb-danger-border bg-hb-danger-subtle px-3 py-2 text-sm font-semibold text-hb-danger">
                    {reportsState.error}
                  </div>
                ) : null}

                {reportsState.expiresAt ? (
                  <div className="mt-3 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
                    Expires at: <span className="font-bold text-slate-900">{new Date(reportsState.expiresAt).toLocaleString()}</span>
                  </div>
                ) : null}
              </div>

              <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-sm font-extrabold text-slate-900">Files</div>
                  <div className="text-xs font-bold text-slate-500">
                    {reportsSorted.length ? `${reportsSorted.length} file(s)` : ""}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <Button variant="secondary" fullWidth={false} disabled={!reportsSorted.length}>
                    Download all (coming soon)
                  </Button>

                  <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
                    {[
                      { key: "date", label: "Date" },
                      { key: "type", label: "Type" },
                      { key: "tag", label: "Tag" },
                    ].map((x) => (
                      <button
                        key={x.key}
                        type="button"
                        onClick={() => setReportsGroupMode(x.key)}
                        className={[
                          "rounded-xl px-4 py-2 text-[11px] font-black uppercase tracking-wide transition-all",
                          reportsGroupMode === x.key ? "bg-indigo-600 text-white shadow" : "text-slate-600 hover:text-slate-900",
                        ].join(" ")}
                      >
                        {x.label}
                      </button>
                    ))}
                  </div>
                </div>

                {reportsState.loading ? <div className="mt-4"><Loader label="Loading reports..." /></div> : null}

                {!reportsState.loading && !reportsState.error ? (
                  <div className="mt-4 space-y-2">
                    {reportsSorted.length === 0 ? (
                      <EmptyState
                        title="No reports loaded"
                        description="Paste a valid share-link token to view reports here."
                      />
                    ) : (
                      <ul className="space-y-2">
                        {(() => {
                          let lastGroup = "";
                          const groupLabelFor = (item) => {
                            if (reportsGroupMode === "type") return String(item.reportType || "other").toUpperCase();
                            if (reportsGroupMode === "tag") {
                              const tags = Array.isArray(item.tags) ? item.tags : [];
                              return tags.length ? String(tags[0]).toLowerCase() : "untagged";
                            }
                            return formatDayLabelFromReport(item) || "Unknown date";
                          };
                          return reportsSorted.map((item) => {
                            const group = groupLabelFor(item);
                            const showGroup = group !== lastGroup;
                            lastGroup = group;
                            const att = item?.attachment || {};
                            const url = String(att?.url || "");
                            const mimeType = String(att?.mimeType || "");
                            const title = item?.title || att?.originalName || "Report";
                            return (
                              <li key={item.id} className="space-y-2">
                                {showGroup ? (
                                  <div className="px-1 pt-2 text-[11px] font-black uppercase tracking-widest text-slate-400">
                                    {group}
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
                                    <Button
                                      variant="secondary"
                                      size="sm"
                                      fullWidth={false}
                                      onClick={() => setReportPreview({ url, mimeType, originalName: title })}
                                      disabled={!url}
                                    >
                                      Preview
                                    </Button>
                                    <a
                                      className="rounded-xl border border-slate-200 bg-white px-3 h-9 inline-flex items-center text-xs font-semibold text-indigo-700 hover:bg-slate-50"
                                      href={url}
                                      download
                                      rel="noreferrer"
                                    >
                                      Download
                                    </a>
                                    <a
                                      className="rounded-xl border border-slate-200 bg-white px-3 h-9 inline-flex items-center text-xs font-semibold text-slate-900 hover:bg-slate-50"
                                      href={url}
                                      target="_blank"
                                      rel="noreferrer"
                                    >
                                      Open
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
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        {tab === "access" ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <SectionHeader
              eyebrow="Access"
              title="Access history"
              subtitle="Audit trail for who viewed/edited patient records, plus current grant status."
              actions={
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    fullWidth={false}
                    onClick={() => loadAccess(true)}
                    loading={accessState.loading}
                  >
                    Refresh
                  </Button>
                </div>
              }
            />

            {accessState.error ? (
              <div className="mt-4 rounded-2xl border border-hb-danger-border bg-hb-danger-subtle px-4 py-3 text-sm font-semibold text-hb-danger">
                {accessState.error}
              </div>
            ) : null}

            <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
              <div className="text-xs font-black uppercase tracking-widest text-slate-500">Grant status</div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                {accessState.grant ? (
                  <>
                    <span
                      className={[
                        "inline-flex items-center rounded-full border px-3 py-1 text-xs font-black uppercase tracking-wider",
                        accessState.grant.status === "active"
                          ? "border-hb-success-border bg-hb-success-subtle text-hb-success"
                          : "border-slate-200 bg-white text-slate-700",
                      ].join(" ")}
                    >
                      {String(accessState.grant.status || "unknown")}
                    </span>
                    {accessState.grant.grantedAt ? (
                      <span className="text-xs font-semibold text-slate-600">
                        Granted: {new Date(accessState.grant.grantedAt).toLocaleString()}
                      </span>
                    ) : null}
                    {accessState.grant.grantedVia ? (
                      <span className="text-xs font-semibold text-slate-600">
                        Via: {String(accessState.grant.grantedVia)}
                      </span>
                    ) : null}
                  </>
                ) : (
                  <span className="text-xs font-semibold text-slate-700">
                    No grant found for you and this patient.
                  </span>
                )}
              </div>
              <div className="mt-2 text-xs text-slate-600">
                Doctors can’t revoke this from here. If access needs to be removed, ask the patient to revoke it from their Access page.
              </div>
            </div>

            {!accessState.grant || String(accessState.grant.status) !== "active" ? (
              <div className="mt-4">
                <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-black uppercase tracking-widest text-slate-500">Redeem access token</div>
                  <div className="mt-1 text-xs text-slate-600">
                    If the patient shared a one-time token/link with you, paste it here to activate access.
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                    <TextInput
                      label="Token or link"
                      placeholder="Paste token or full link…"
                      value={redeemTokenInput}
                      onChange={(e) => {
                        setRedeemTokenInput(e.target.value);
                        setRedeemState((s) => ({ ...s, error: "" }));
                      }}
                    />
                    <Button
                      fullWidth={false}
                      loading={redeemState.redeeming}
                      onClick={doRedeemToken}
                    >
                      Redeem
                    </Button>
                  </div>
                  {redeemState.error ? (
                    <div className="mt-3 rounded-xl border border-hb-danger-border bg-hb-danger-subtle px-3 py-2 text-xs font-semibold text-hb-danger">
                      {redeemState.error}
                    </div>
                  ) : null}
                </div>
                <EmptyState
                  title="No active access"
                  description="To see access logs and full history, the patient must grant you record access (directly, or via token redemption)."
                />
              </div>
            ) : accessState.loading ? (
              <div className="py-10">
                <Loader label="Loading access history..." />
              </div>
            ) : (accessState.items ?? []).length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title="No access events yet"
                  description="When any doctor views or edits this patient’s records, it will appear here."
                />
              </div>
            ) : (
              <div className="mt-4">
                <ul className="space-y-2">
                  {(accessState.items ?? []).map((x) => {
                    const when = x?.timestamp ? new Date(x.timestamp).toLocaleString() : "-";
                    const action = String(x?.action || "view");
                    return (
                      <li key={String(x?.id || Math.random())} className="rounded-2xl border border-slate-200 bg-white p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-black uppercase tracking-widest text-slate-400">{when}</div>
                            <div className="mt-1 text-sm font-semibold text-slate-900">
                              {x?.doctorName ? x.doctorName : "Doctor"}{" "}
                              <span className="font-normal text-slate-700">
                                {action === "edit" ? "edited records" : "viewed records"}
                              </span>
                            </div>
                            {x?.recordId ? (
                              <div className="mt-1 text-xs text-slate-500">
                                Record ID: <span className="font-mono text-slate-700">{String(x.recordId)}</span>
                              </div>
                            ) : null}
                          </div>
                          <span
                            className={[
                              "inline-flex items-center rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-wider",
                              action === "edit"
                                ? "border-hb-warning-border bg-hb-warning-subtle text-hb-warning"
                                : "border-slate-200 bg-slate-50 text-slate-700",
                            ].join(" ")}
                          >
                            {action}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                {accessState.hasMore ? (
                  <div className="mt-4 flex justify-center">
                    <Button
                      variant="secondary"
                      fullWidth={false}
                      loading={accessState.loadingMore}
                      onClick={loadMoreAccess}
                    >
                      Load more
                    </Button>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        ) : null}

        {/* Floating Add Button for quick access when scrolling */}
        {tab === "records" ? (
          <button 
            onClick={() => setShowAddModal(true)}
            className="fixed bottom-8 right-8 w-16 h-16 bg-indigo-600 text-white rounded-full shadow-2xl flex items-center justify-center hover:scale-110 transition-transform active:scale-95 z-[100]"
            title="Create New Record"
          >
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" /></svg>
          </button>
        ) : null}
      </PageContainer>

      {showAddModal && (
        <CreateRecordModal 
          patientId={patientId} 
          onClose={() => setShowAddModal(false)} 
          onSuccess={() => loadAll(true)} 
        />
      )}

      {versionsModal.open ? createPortal(
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 sm:p-6 overflow-hidden animate-fade-in">
          <div className="absolute inset-0" onClick={closeVersions} />
          <div className="relative w-full max-w-lg rounded-3xl border border-slate-200 bg-white shadow-2xl flex flex-col max-h-[90vh] min-h-0 overflow-hidden">
            <div className="flex items-start justify-between gap-3 p-6 border-b border-slate-100 bg-white z-10 shrink-0">
              <div>
                <div className="text-lg font-bold text-slate-900 uppercase tracking-tight">Record Versions</div>
                <div className="mt-1 text-xs font-bold text-slate-500 uppercase tracking-widest">Select a version to view details</div>
              </div>
              <button
                type="button"
                className="p-2 hover:bg-slate-100 rounded-full transition-colors"
                onClick={closeVersions}
              >
                <svg className="w-5 h-5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            <div className="flex-1 min-h-0 p-6 overflow-y-auto overscroll-contain sidebar-scroll bg-slate-50/50">
              {versionsModal.loading ? <div className="py-8"><Loader label="Fetching version history..." /></div> : null}
              {versionsModal.error ? (
                <div className="mb-4 rounded-2xl border border-hb-danger-border bg-hb-danger-subtle p-4 text-xs font-bold text-hb-danger">{versionsModal.error}</div>
              ) : null}

              {!versionsModal.loading && !versionsModal.error ? (
                <div className="space-y-3 pr-1">
                  {(versionsModal.versions ?? []).map((v) => {
                    const vid = String(v?.id ?? v?._id ?? "");
                    const isActive = String(vid) === String(versionsModal.recordId);
                    const label = `v${v?.version ?? "?"}`;
                    const createdAt = v?.createdAt ? new Date(v.createdAt).toLocaleString() : "-";
                    return (
                      <div key={vid || label} className={`flex items-center justify-between gap-4 p-4 rounded-2xl border transition-all ${isActive ? 'bg-indigo-600 border-indigo-600 text-white shadow-lg shadow-indigo-100' : 'bg-white border-slate-200 hover:border-indigo-300 shadow-sm'}`}>
                        <div className="min-w-0">
                          <div className={`text-sm font-bold ${isActive ? 'text-white' : 'text-slate-900'}`}>
                            Version {label} {isActive ? <span className="ml-1 text-[10px] font-bold opacity-80">(CURRENT)</span> : null}
                          </div>
                          <div className={`mt-0.5 truncate text-[10px] font-bold uppercase tracking-wider ${isActive ? 'text-indigo-100' : 'text-slate-500'}`}>{createdAt}</div>
                        </div>
                        <button 
                          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${isActive ? 'bg-white/20 text-white cursor-default' : 'bg-slate-900 text-white shadow-sm hover:bg-indigo-600'}`}
                          disabled={isActive || !vid} 
                          onClick={() => jumpToRecord(vid)}
                        >
                          {isActive ? 'Current' : 'Jump'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>
        </div>,
        document.body
      ) : null}

      <AttachmentPreviewModal
        open={Boolean(reportPreview)}
        attachment={reportPreview}
        title={reportPreview?.originalName || "Report preview"}
        onClose={() => setReportPreview(null)}
      />
    </>
  );
}

