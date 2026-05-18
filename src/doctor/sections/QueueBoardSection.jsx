import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DateTime } from "luxon";
import { AlertCircle, CheckCircle2, Megaphone, UserCheck } from "lucide-react";

import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";
import { Card, CardBody, CardHeader } from "../../components/Card.jsx";
import { Button } from "../../components/Button.jsx";
import { Loader } from "../../components/Loader.jsx";
import { EmptyState } from "../../components/EmptyState.jsx";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";
import { callNextInQueue, fetchDoctorTodayQueue, markQueueArrived, markQueueServed } from "../../services/doctorApi.js";

function StatusPill({ status }) {
  const s = String(status || "");
  const tone =
    s === "in_progress" ? "border-indigo-200 bg-indigo-50 text-indigo-800" :
    s === "checked_in" ? "border-emerald-200 bg-emerald-50 text-emerald-800" :
    s === "confirmed" ? "border-slate-200 bg-slate-50 text-slate-700" :
    "border-slate-200 bg-white text-slate-700";
  return (
    <span className={["inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-black uppercase tracking-wider", tone].join(" ")}>
      {s.replaceAll("_", " ")}
    </span>
  );
}

export function QueueBoardSection() {
  const qc = useQueryClient();
  const date = DateTime.now().toISODate();

  const queueQuery = useQuery({
    queryKey: ["doctorQueueToday", { date }],
    queryFn: () => fetchDoctorTodayQueue({ date }),
    refetchInterval: 10_000,
  });

  const items = useMemo(() => (Array.isArray(queueQuery.data?.items) ? queueQuery.data.items : []), [queueQuery.data]);
  const active = useMemo(() => items.filter((x) => ["confirmed", "checked_in", "in_progress"].includes(String(x.status || ""))), [items]);

  const callNextMutation = useMutation({
    mutationFn: callNextInQueue,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["doctorQueueToday"] }),
  });
  const arrivedMutation = useMutation({
    mutationFn: (id) => markQueueArrived(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["doctorQueueToday"] }),
  });
  const servedMutation = useMutation({
    mutationFn: (id) => markQueueServed(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["doctorQueueToday"] }),
  });

  const error = queueQuery.error ? parseApiError(queueQuery.error, "Failed to load queue") : "";

  return (
    <PageContainer className="space-y-6 animate-fade-in">
      <SectionHeader
        eyebrow="Clinic"
        title="Queue board"
        subtitle="In-person queue (token + ETA). Use ‘Call next’ and mark arrivals/served."
        actions={(
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="md"
              fullWidth={false}
              loading={callNextMutation.isPending}
              onClick={() => callNextMutation.mutate()}
            >
              <Megaphone className="h-4 w-4" /> Call next
            </Button>
          </div>
        )}
      />

      {error ? (
        <EmptyState
          variant="error"
          icon={AlertCircle}
          title="Couldn't load queue"
          description={error}
          action={<Button onClick={() => qc.invalidateQueries({ queryKey: ["doctorQueueToday"] })}>Retry</Button>}
        />
      ) : null}

      {queueQuery.isLoading ? <Loader label="Loading queue..." /> : null}

      {!queueQuery.isLoading && !error && active.length === 0 ? (
        <EmptyState title="No in-person queue today" description="Check-ins will appear here with token and ETA." />
      ) : null}

      <Card className="rounded-3xl">
        <CardHeader title="Today" subtitle={`Date: ${date}`} />
        <CardBody>
          <div className="space-y-3">
            {active.map((a) => {
              const token = a.queueToken ?? null;
              const eta = a.queue?.etaMinutes;
              const canArrive = ["confirmed", "checked_in"].includes(String(a.status || ""));
              const canServe = ["in_progress", "checked_in"].includes(String(a.status || ""));
              return (
                <div key={a.id} className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="text-sm font-extrabold text-slate-900">
                        Token {token ?? "—"}
                      </div>
                      <StatusPill status={a.status} />
                      {typeof eta === "number" ? (
                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-black text-slate-700">
                          ETA ~ {eta}m
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1 text-xs text-slate-600">
                      {a.subjectNameSnapshot || a.patientName || "Patient"} • {DateTime.fromISO(a.slotStart).toFormat("hh:mm a")}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="md"
                      fullWidth={false}
                      disabled={!canArrive}
                      loading={arrivedMutation.isPending}
                      onClick={() => arrivedMutation.mutate(String(a.id))}
                      title="Mark arrived (check-in)"
                    >
                      <UserCheck className="h-4 w-4" /> Mark arrived
                    </Button>
                    <Button
                      variant="secondary"
                      size="md"
                      fullWidth={false}
                      disabled={!canServe}
                      loading={servedMutation.isPending}
                      onClick={() => servedMutation.mutate(String(a.id))}
                      className="bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700 hover:border-emerald-700"
                      title="Mark served (completed)"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Served
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </CardBody>
      </Card>
    </PageContainer>
  );
}

