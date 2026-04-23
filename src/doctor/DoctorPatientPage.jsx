import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AppShell } from "../components/AppShell.jsx";
import { Loader } from "../components/Loader.jsx";
import { Button } from "../components/Button.jsx";
import { StatusPill } from "../components/StatusPill.jsx";
import { fetchDoctorPatientFullHistory, fetchDoctorPatientRecords } from "../services/doctorApi.js";
import { getApiErrorMessage as parseApiError } from "../utils/apiError.js";

function RecordCard({ r }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs text-slate-500">{r.createdAt ? new Date(r.createdAt).toLocaleString() : "-"}</div>
          <div className="mt-1 text-sm font-semibold text-slate-900">
            Diagnosis: <span className="font-normal text-slate-700">{r.diagnosis || "-"}</span>
          </div>
          <div className="mt-1 text-sm text-slate-700">
            Doctor: <span className="font-medium">{r.doctorName || "-"}</span>
          </div>
        </div>
        <div className="shrink-0">
          <StatusPill status={`v${r.version ?? 1}`} />
        </div>
      </div>
      {r.notes ? <div className="mt-3 text-sm text-slate-700">{r.notes}</div> : null}
    </div>
  );
}

export default function DoctorPatientPage() {
  const { id } = useParams();
  const patientId = String(id || "").trim();

  const [mode, setMode] = useState("mine"); // mine | full
  const [page, setPage] = useState(1);
  const limit = 10;

  const [state, setState] = useState({ loading: true, error: "" });
  const [records, setRecords] = useState([]);
  const [total, setTotal] = useState(0);

  const totalPages = useMemo(() => Math.max(1, Math.ceil((total || 0) / limit)), [total]);

  useEffect(() => {
    let alive = true;
    setState({ loading: true, error: "" });

    (async () => {
      try {
        const res =
          mode === "full"
            ? await fetchDoctorPatientFullHistory(patientId, { page, limit })
            : await fetchDoctorPatientRecords(patientId, { page, limit });
        if (!alive) return;
        setRecords(res.records ?? []);
        setTotal(res.total ?? 0);
      } catch (e) {
        if (!alive) return;
        setRecords([]);
        setTotal(0);
        setState({ loading: false, error: parseApiError(e, "Failed to load patient records") });
        return;
      }
      if (alive) setState({ loading: false, error: "" });
    })();

    return () => {
      alive = false;
    };
  }, [patientId, mode, page]);

  return (
    <AppShell title="Patient Records">
      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm text-slate-600">
            Patient ID: <span className="font-mono font-semibold text-slate-900">{patientId}</span>
          </div>
          <Link className="text-sm font-semibold text-indigo-600 hover:text-indigo-700" to="/doctor/dashboard">
            ← Back to dashboard
          </Link>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("mine");
                  setPage(1);
                }}
                className={[
                  "rounded-lg px-4 py-2 text-sm font-semibold transition",
                  mode === "mine" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900",
                ].join(" ")}
              >
                My records
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("full");
                  setPage(1);
                }}
                className={[
                  "rounded-lg px-4 py-2 text-sm font-semibold transition",
                  mode === "full" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900",
                ].join(" ")}
              >
                Full history
              </button>
            </div>

            <div className="text-sm text-slate-600">
              Page <span className="font-semibold text-slate-900">{page}</span> of{" "}
              <span className="font-semibold text-slate-900">{totalPages}</span>
            </div>
          </div>

          {state.loading ? <Loader label="Loading records..." /> : null}
          {state.error ? (
            <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {state.error}
            </div>
          ) : null}

          {!state.loading && !state.error && records.length === 0 ? (
            <div className="mt-3 text-sm text-slate-600">No records found.</div>
          ) : null}

          <div className="mt-3 grid grid-cols-1 gap-3">
            {records.map((r) => (
              <RecordCard key={r.id} r={r} />
            ))}
          </div>

          {!state.loading && !state.error && totalPages > 1 ? (
            <div className="mt-4 flex items-center justify-between gap-3">
              <div className="w-28">
                <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  Prev
                </Button>
              </div>
              <div className="w-28">
                <Button
                  variant="secondary"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </AppShell>
  );
}

