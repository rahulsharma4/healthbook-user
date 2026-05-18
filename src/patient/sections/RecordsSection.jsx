import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";

import { Loader } from "../../components/Loader.jsx";
import { Button } from "../../components/Button.jsx";
import { TextInput } from "../../components/TextInput.jsx";
import { AttachmentPreviewModal } from "../../components/AttachmentPreviewModal.jsx";
import { UploadReportsSection } from "../../components/UploadReportsSection.jsx";
import { VitalsTrend } from "../../components/VitalsTrend.jsx";
import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";
import { fetchPatientDoctorsList, fetchPatientRecords, downloadPrescriptionBlob, fetchRecordVersions } from "../../services/patientApi.js";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

function formatDateTime(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleString();
  } catch {
    return String(iso || "-");
  }
}

function isDataUrl(url) {
  return String(url || "").startsWith("data:");
}

function RecordCard({ record }) {
  const meds = Array.isArray(record.medicines) ? record.medicines : [];
  const atts = Array.isArray(record.attachments) ? record.attachments : [];
  const [previewAtt, setPreviewAtt] = useState(null);
  const [downloading, setDownloading] = useState(false);

  const vitals = record?.vitals && typeof record.vitals === "object" ? record.vitals : {};
  const vitalsBits = [
    vitals.bpSystolic != null && vitals.bpDiastolic != null ? `BP ${vitals.bpSystolic}/${vitals.bpDiastolic}` : null,
    vitals.sugarMgDl != null ? `Sugar ${vitals.sugarMgDl} mg/dL` : null,
    vitals.pulseBpm != null ? `Pulse ${vitals.pulseBpm} bpm` : null,
    vitals.temperatureC != null ? `Temp ${vitals.temperatureC}°C` : null,
    vitals.spo2Percent != null ? `SpO₂ ${vitals.spo2Percent}%` : null,
  ].filter(Boolean);

  const severity = String(record?.severity || "low").toLowerCase();
  const severityColors = {
    low: "bg-slate-100 text-slate-700 border-slate-200",
    medium: "bg-amber-50 text-amber-800 border-amber-200",
    high: "bg-rose-50 text-rose-800 border-rose-200",
    critical: "bg-red-600 text-white border-red-700 font-extrabold animate-pulse",
  }[severity] || "bg-slate-100 text-slate-700 border-slate-200";

  const onViewPrescription = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const blob = await downloadPrescriptionBlob(record.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Prescription_${record.id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      alert("Failed to download prescription");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm hover:shadow-md transition-all">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            {formatDateTime(record.createdAt)}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-black text-slate-900">
              {record.diagnosis || "Medical Consultation"}
            </h3>
            {record.diagnosisIcd ? (
              <span className="rounded-lg bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-black text-indigo-800">
                ICD: {record.diagnosisIcd}
              </span>
            ) : null}
          </div>
          <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-slate-700">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-[10px] font-black text-slate-700">
              {(record.doctorName || "D").charAt(0).toUpperCase()}
            </span>
            <span>{record.doctorName ? `Dr. ${record.doctorName}` : String(record.doctor || "Doctor")}</span>
          </div>
        </div>
        <div className="shrink-0 flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            className="h-10 px-4 text-xs font-extrabold"
            onClick={onViewPrescription}
            disabled={!record.prescriptionUrl || downloading}
            loading={downloading}
          >
            <svg className="w-4 h-4 mr-1.5 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Download Prescription
          </Button>
        </div>
      </div>

      {/* Badges / Vitals row */}
      <div className="mt-4 flex flex-wrap gap-2 text-xs font-bold">
        {record.visitType ? (
          <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1 text-slate-700 uppercase tracking-wide text-[11px]">
            {record.visitType === "online" ? "🌐 Online Consultation" : "🏥 In-person Visit"}
          </span>
        ) : null}
        {record.severity ? (
          <span className={`rounded-xl border px-3 py-1 uppercase tracking-wide text-[11px] ${severityColors}`}>
            Severity: {record.severity}
          </span>
        ) : null}
        {vitalsBits.length ? (
          <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1 text-emerald-800 tracking-wide text-[11px]">
            ❤️ {vitalsBits.join(" • ")}
          </span>
        ) : null}
      </div>

      {/* Clinical details grid */}
      {Boolean(record.symptoms || record.tests || record.allergies || record.warnings || record.followUpDate) && (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 rounded-2xl bg-slate-50/70 p-4 border border-slate-100 text-xs">
          {record.symptoms ? (
            <div className="space-y-1">
              <div className="font-extrabold uppercase tracking-wider text-slate-500 text-[10px]">Symptoms</div>
              <div className="font-bold text-slate-900">{record.symptoms}</div>
            </div>
          ) : null}
          {record.tests ? (
            <div className="space-y-1">
              <div className="font-extrabold uppercase tracking-wider text-indigo-600 text-[10px]">Tests / Investigations</div>
              <div className="font-bold text-slate-900">{record.tests}</div>
            </div>
          ) : null}
          {record.allergies ? (
            <div className="space-y-1">
              <div className="font-extrabold uppercase tracking-wider text-rose-600 text-[10px]">Allergies</div>
              <div className="font-bold text-rose-800">{record.allergies}</div>
            </div>
          ) : null}
          {record.warnings ? (
            <div className="space-y-1 md:col-span-2 lg:col-span-1">
              <div className="font-extrabold uppercase tracking-wider text-amber-700 text-[10px]">Warnings & Advice</div>
              <div className="font-bold text-amber-900">{record.warnings}</div>
            </div>
          ) : null}
          {record.followUpDate ? (
            <div className="space-y-1">
              <div className="font-extrabold uppercase tracking-wider text-emerald-600 text-[10px]">Follow-up Date</div>
              <div className="font-bold text-emerald-800">{new Date(record.followUpDate).toLocaleDateString()}</div>
            </div>
          ) : null}
        </div>
      )}

      {/* Visit Notes */}
      {record.notes ? (
        <div className="mt-5 rounded-2xl border-l-4 border-indigo-600 bg-indigo-50/50 p-4 text-xs text-slate-700 leading-relaxed font-medium">
          <div className="font-extrabold uppercase tracking-wider text-indigo-900 text-[10px] mb-1">Doctor's Visit Notes</div>
          {record.notes}
        </div>
      ) : null}

      {/* Prescription / Medications */}
      {meds.length > 0 && (
        <div className="mt-6">
          <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-2">
            <span>💊 Prescription / Medications ({meds.length})</span>
            <div className="h-px flex-1 bg-slate-100" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {meds.map((m, i) => (
              <div key={i} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-indigo-300 transition-colors flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-black text-slate-900 text-sm truncate">{m.name}</div>
                    {m.dosageForm ? (
                      <span className="shrink-0 rounded-lg bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-black uppercase text-slate-700">
                        {m.dosageForm}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-bold text-indigo-700">
                    {m.dosage ? <span>{m.dosage}</span> : null}
                    {m.strength && m.dosage ? <span>•</span> : null}
                    {m.strength ? <span>{m.strength}</span> : null}
                    {(m.dosage || m.strength) && m.route ? <span>•</span> : null}
                    {m.route ? <span className="text-slate-600 capitalize">{m.route}</span> : null}
                  </div>
                  
                  <div className="mt-2.5 flex items-center gap-2 text-xs font-bold text-slate-800">
                    <span className="rounded-lg bg-slate-900 text-white px-2 py-0.5 text-[11px] font-mono tracking-wide font-black">
                      {m.frequency || "As directed"}
                    </span>
                    {m.timing ? <span className="text-slate-600 text-[11px] font-semibold tracking-tight">{m.timing}</span> : null}
                    {m.duration ? <span className="ml-auto text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-2 py-0.5 text-[10px] font-black">{m.duration}</span> : null}
                  </div>

                  {m.withFood ? (
                    <div className="mt-2 text-[11px] font-semibold text-slate-600 bg-slate-50 border border-slate-100 rounded-xl px-2.5 py-1 inline-block">
                      🍴 Instructions: <span className="font-bold text-slate-800 uppercase tracking-tight">{m.withFood.replace("_", " ")}</span>
                    </div>
                  ) : null}

                  {m.prn ? (
                    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900 font-semibold space-y-0.5">
                      <div className="font-extrabold uppercase text-[10px] tracking-wider text-amber-800 flex items-center gap-1">
                        <span>⚠️ PRN (As Needed)</span>
                      </div>
                      {m.prnReason ? <div>Reason: <span className="font-bold">{m.prnReason}</span></div> : null}
                      <div className="flex flex-wrap gap-x-3 text-[10px] text-amber-800">
                        {m.prnMaxPerDay ? <span>Max: <strong className="text-amber-900">{m.prnMaxPerDay}/day</strong></span> : null}
                        {m.prnMinGapHours ? <span>Min gap: <strong className="text-amber-900">{m.prnMinGapHours} hrs</strong></span> : null}
                        {m.prnMaxDailyDose ? <span>Max daily: <strong className="text-amber-900">{m.prnMaxDailyDose}</strong></span> : null}
                      </div>
                    </div>
                  ) : null}
                </div>

                {m.notes ? (
                  <div className="mt-3 pt-2 border-t border-slate-100 text-[11px] text-slate-500 italic">
                    Note: <span className="font-semibold text-slate-700">{m.notes}</span>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Attachments */}
      {atts.length > 0 ? (
        <div className="mt-6 border-t border-slate-100 pt-5">
          <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-3">📎 Attachments ({atts.length})</div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
            {atts.map((a) => {
              const url = String(a?.url ?? "");
              const mime = String(a?.mimeType ?? "");
              const isImg = mime.startsWith("image/");
              return (
                <div
                  key={String(a?.publicId ?? url)}
                  className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 hover:bg-white transition-colors"
                >
                  {isImg ? (
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
                      <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />
                    </div>
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-indigo-600 font-black text-xs">
                      PDF
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-black text-slate-900">{isImg ? "Image Attachment" : "PDF Document"}</div>
                    <div className="truncate text-[10px] font-bold text-slate-500 uppercase">{mime.split("/")[1] || "file"} • {a.sizeBytes ? `${Math.round(a.sizeBytes/1024)} KB` : "Document"}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewAtt({
                          url,
                          mimeType: mime,
                          originalName: a?.originalName || "",
                          publicId: a?.publicId || "",
                        })
                      }
                      className="rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs font-black text-indigo-600 hover:bg-indigo-50 shadow-sm transition-all"
                    >
                      Preview
                    </button>
                    {!isImg && (
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-xl border border-slate-200 bg-white p-1 text-slate-600 hover:text-slate-900 shadow-sm transition-all"
                        title="Open in new tab"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                        </svg>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <AttachmentPreviewModal
            open={Boolean(previewAtt)}
            attachment={previewAtt}
            onClose={() => setPreviewAtt(null)}
          />
        </div>
      ) : null}
    </div>
  );
}

export function RecordsSection() {
  const [search, setSearch] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [versionsModal, setVersionsModal] = useState({ open: false, loading: false, error: "", versions: [] });
  const openVersions = async (recordId) => {
    setVersionsModal({ open: true, loading: true, error: "", versions: [] });
    try {
      const res = await fetchRecordVersions(recordId);
      setVersionsModal({ open: true, loading: false, error: "", versions: res.versions ?? [] });
    } catch (err) {
      setVersionsModal({ open: true, loading: false, error: parseApiError(err), versions: [] });
    }
  };

  const clientTimeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", []);

  const listFilters = useMemo(
    () => ({
      limit: 10,
      doctorId: doctorId || undefined,
      from: from || undefined,
      to: to || undefined,
      diagnosis: diagnosis || undefined,
      search: search || undefined,
      timeZone: from || to ? clientTimeZone : undefined,
    }),
    [doctorId, from, to, diagnosis, search, clientTimeZone],
  );

  const recordsQuery = useInfiniteQuery({
    queryKey: ["patientRecords", listFilters],
    initialPageParam: null,
    queryFn: async ({ pageParam }) =>
      fetchPatientRecords({
        ...listFilters,
        cursor: pageParam || undefined,
      }),
    getNextPageParam: (last) => (last?.hasMore && last?.nextCursor ? last.nextCursor : undefined),
  });

  const records = useMemo(
    () => (recordsQuery.data?.pages ?? []).flatMap((p) => p?.records ?? []),
    [recordsQuery.data?.pages],
  );

  const doctorsQuery = useQuery({
    queryKey: ["patientRecordDoctors"],
    queryFn: () => fetchPatientDoctorsList(),
    staleTime: 5 * 60_000,
  });

  const doctorOptions = doctorsQuery.data ?? [];

  return (
    <PageContainer className="space-y-6 animate-fade-in">
      <SectionHeader
        eyebrow="Medical Records"
        title="Health History & Trends"
        subtitle="Your health parameters and consultation history."
      />

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Medical history & Trends</h2>
            <p className="mt-0.5 text-sm text-slate-500">Your health parameters and consultation history.</p>
          </div>
        </div>

        {records.length > 0 && (
          <div className="mb-8">
             <VitalsTrend records={records} />
          </div>
        )}

        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-left sm:col-span-2 lg:col-span-4">
            <span className="mb-1 block text-sm font-medium text-slate-700">Search</span>
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
              }}
              placeholder="Search diagnosis…"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
            />
            <div className="mt-1 text-xs text-slate-500">Search matches diagnosis text.</div>
          </label>

          <label className="block text-left">
            <span className="mb-1 block text-sm font-medium text-slate-700">Doctor</span>
            <select
              value={doctorId}
              onChange={(e) => {
                setDoctorId(e.target.value);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-400 focus:ring-4 focus:ring-slate-100"
            >
              <option value="">All</option>
              {doctorOptions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            {doctorsQuery.isLoading ? <div className="mt-1 text-[11px] text-slate-500">Loading doctors…</div> : null}
            {doctorsQuery.error ? (
              <div className="mt-1 text-[11px] text-rose-700">{parseApiError(doctorsQuery.error, "Failed to load doctors")}</div>
            ) : null}
          </label>

          <TextInput
            label="Diagnosis"
            name="diagnosis"
            value={diagnosis}
            onChange={(e) => {
              setDiagnosis(e.target.value);
            }}
            placeholder="Exact / contains"
          />

          <TextInput
            label="From"
            name="from"
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
            }}
          />

          <TextInput
            label="To"
            name="to"
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
            }}
          />

          {(from || to) && (
            <p className="text-xs text-slate-500 sm:col-span-2 lg:col-span-4">
              Date range uses your device time zone ({clientTimeZone}).
            </p>
          )}

          <div className="flex items-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setSearch("");
                setDiagnosis("");
                setDoctorId("");
                setFrom("");
                setTo("");
              }}
            >
              Clear
            </Button>
          </div>
        </div>

        {recordsQuery.isLoading && !recordsQuery.data ? <Loader label="Loading records..." /> : null}
        {recordsQuery.error ? (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {parseApiError(recordsQuery.error, "Failed to load records")}
          </div>
        ) : null}

        {!recordsQuery.error ? (
          <div className="space-y-3">
            {records.map((r) => (
              <div key={r.id}>
                <RecordCard record={r} />
                <div className="flex justify-end mt-2">
                  <button type="button" onClick={() => openVersions(r.id)} className="text-xs text-indigo-600 font-semibold hover:underline">
                    View Versions
                  </button>
                </div>
              </div>
            ))}
            {records.length === 0 && !recordsQuery.isLoading ? (
              <div className="text-sm text-slate-600">No records found yet.</div>
            ) : null}
            {recordsQuery.hasNextPage ? (
              <div className="flex justify-center pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  loading={recordsQuery.isFetchingNextPage}
                  onClick={() => recordsQuery.fetchNextPage()}
                >
                  Load older records
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <UploadReportsSection roleTitle="Patient account" />

      {versionsModal.open ? createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 sm:p-6 overflow-hidden animate-fade-in">
          <div className="absolute inset-0" onClick={() => setVersionsModal((s) => ({ ...s, open: false }))} />
          <div className="relative w-full max-w-lg rounded-3xl border border-slate-200 bg-white shadow-2xl flex flex-col max-h-[90vh] min-h-0 overflow-hidden">
            <div className="flex items-center justify-between p-4 sm:p-6 border-b border-slate-100 bg-white z-10 shrink-0">
              <div className="text-sm font-semibold text-slate-900">Record Versions</div>
              <button
                type="button"
                className="rounded-xl border border-slate-200 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-600 transition-colors shadow-sm"
                onClick={() => setVersionsModal((s) => ({ ...s, open: false }))}
              >
                Close
              </button>
            </div>
            <div className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto overscroll-contain sidebar-scroll bg-slate-50/50">
              {versionsModal.loading ? <Loader label="Loading versions..." /> : null}
              {versionsModal.error ? <div className="text-sm text-rose-700 p-3 bg-rose-50 rounded-xl border border-rose-200">{versionsModal.error}</div> : null}
              {!versionsModal.loading && !versionsModal.error ? (
                <div className="space-y-2.5">
                  {versionsModal.versions.map((v) => (
                    <div key={v.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm text-sm text-slate-900 flex justify-between items-center">
                      <span className="font-semibold text-indigo-600">v{v.version ?? "?"}</span>
                      <span className="text-xs text-slate-500">{v.createdAt ? new Date(v.createdAt).toLocaleString() : ""}</span>
                    </div>
                  ))}
                  {versionsModal.versions.length === 0 ? <div className="text-sm text-slate-600 text-center py-4">No versions found.</div> : null}
                </div>
              ) : null}
            </div>
          </div>
        </div>,
        document.body
      ) : null}
    </PageContainer>
  );
}

