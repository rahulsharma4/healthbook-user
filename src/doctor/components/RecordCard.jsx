import { useState } from "react";
import { downloadPrescriptionBlob } from "../../services/doctorApi.js";
import { AttachmentPreviewModal } from "../../components/AttachmentPreviewModal.jsx";

export function RecordCard({ r, onOpenVersions }) {
  const [downloading, setDownloading] = useState(false);
  const [previewAtt, setPreviewAtt] = useState(null);

  const meds = Array.isArray(r?.medicines) ? r.medicines : [];
  const atts = Array.isArray(r?.attachments) ? r.attachments : [];

  const vitals = r?.vitals && typeof r.vitals === "object" ? r.vitals : {};
  const vitalsBits = [
    vitals.bpSystolic != null && vitals.bpDiastolic != null ? `BP ${vitals.bpSystolic}/${vitals.bpDiastolic}` : null,
    vitals.sugarMgDl != null ? `Sugar ${vitals.sugarMgDl} mg/dL` : null,
    vitals.pulseBpm != null ? `Pulse ${vitals.pulseBpm} bpm` : null,
    vitals.temperatureC != null ? `Temp ${vitals.temperatureC}°C` : null,
    vitals.spo2Percent != null ? `SpO₂ ${vitals.spo2Percent}%` : null,
  ].filter(Boolean);

  const severity = String(r?.severity || "low").toLowerCase();
  const severityColors = {
    low: "bg-slate-100 text-slate-700 border-slate-200",
    medium: "bg-amber-50 text-amber-800 border-amber-200",
    high: "bg-rose-50 text-rose-800 border-rose-200",
    critical: "bg-red-600 text-white border-red-700 font-extrabold animate-pulse",
  }[severity] || "bg-slate-100 text-slate-700 border-slate-200";

  const onDownloadPdf = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const blob = await downloadPrescriptionBlob(r.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Prescription_${r.id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      alert("Failed to download prescription");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      id={`record-${String(r?.id ?? "")}`}
      className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm hover:shadow-md hover:border-indigo-200 transition-all"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            {r?.createdAt ? new Date(r.createdAt).toLocaleString() : "-"}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-black text-slate-900">
              {r?.diagnosis || "Medical Consultation"}
            </h3>
            {r?.diagnosisIcd ? (
              <span className="rounded-lg bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-black text-indigo-800">
                ICD: {r.diagnosisIcd}
              </span>
            ) : null}
          </div>
          <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-slate-700">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-[10px] font-black text-slate-700">
              {(r?.doctorName || "D").charAt(0).toUpperCase()}
            </span>
            <span>{r?.doctorName ? `Dr. ${r.doctorName}` : "Doctor"}</span>
          </div>
        </div>
        <div className="shrink-0 flex items-center gap-2">
          {onOpenVersions && (
            <button
              type="button"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-all shadow-sm"
              onClick={() => onOpenVersions(r)}
            >
              Versions
            </button>
          )}
          <button
            type="button"
            className="rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-2 text-xs font-extrabold text-indigo-700 hover:bg-indigo-100 transition-all shadow-sm disabled:opacity-50 flex items-center gap-1.5"
            onClick={onDownloadPdf}
            disabled={downloading || !r?.prescriptionUrl}
          >
            <svg className="w-4 h-4 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            {downloading ? "..." : "Prescription PDF"}
          </button>
        </div>
      </div>

      {/* Badges / Vitals row */}
      <div className="mt-4 flex flex-wrap gap-2 text-xs font-bold">
        {r?.visitType ? (
          <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1 text-slate-700 uppercase tracking-wide text-[11px]">
            {r.visitType === "online" ? "🌐 Online Consultation" : "🏥 In-person Visit"}
          </span>
        ) : null}
        {r?.severity ? (
          <span className={`rounded-xl border px-3 py-1 uppercase tracking-wide text-[11px] ${severityColors}`}>
            Severity: {r.severity}
          </span>
        ) : null}
        {vitalsBits.length ? (
          <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1 text-emerald-800 tracking-wide text-[11px]">
            ❤️ {vitalsBits.join(" • ")}
          </span>
        ) : null}
      </div>

      {/* Clinical details grid */}
      {Boolean(r?.symptoms || r?.tests || r?.allergies || r?.warnings || r?.followUpDate) && (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 rounded-2xl bg-slate-50/70 p-4 border border-slate-100 text-xs">
          {r?.symptoms ? (
            <div className="space-y-1">
              <div className="font-extrabold uppercase tracking-wider text-slate-500 text-[10px]">Symptoms</div>
              <div className="font-bold text-slate-900">{r.symptoms}</div>
            </div>
          ) : null}
          {r?.tests ? (
            <div className="space-y-1">
              <div className="font-extrabold uppercase tracking-wider text-indigo-600 text-[10px]">Tests / Investigations</div>
              <div className="font-bold text-slate-900">{r.tests}</div>
            </div>
          ) : null}
          {r?.allergies ? (
            <div className="space-y-1">
              <div className="font-extrabold uppercase tracking-wider text-rose-600 text-[10px]">Allergies</div>
              <div className="font-bold text-rose-800">{r.allergies}</div>
            </div>
          ) : null}
          {r?.warnings ? (
            <div className="space-y-1 md:col-span-2 lg:col-span-1">
              <div className="font-extrabold uppercase tracking-wider text-amber-700 text-[10px]">Warnings & Advice</div>
              <div className="font-bold text-amber-900">{r.warnings}</div>
            </div>
          ) : null}
          {r?.followUpDate ? (
            <div className="space-y-1">
              <div className="font-extrabold uppercase tracking-wider text-emerald-600 text-[10px]">Follow-up Date</div>
              <div className="font-bold text-emerald-800">{new Date(r.followUpDate).toLocaleDateString()}</div>
            </div>
          ) : null}
        </div>
      )}

      {/* Visit Notes */}
      {r?.notes ? (
        <div className="mt-5 rounded-2xl border-l-4 border-indigo-600 bg-indigo-50/50 p-4 text-xs text-slate-700 leading-relaxed font-medium">
          <div className="font-extrabold uppercase tracking-wider text-indigo-900 text-[10px] mb-1">Doctor's Visit Notes</div>
          {r.notes}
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
