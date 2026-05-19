import { useEffect, useMemo, useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Button } from "../../components/Button.jsx";
import { TextInput } from "../../components/TextInput.jsx";
import { Modal } from "../../components/Modal.jsx";
import { StatusPill } from "../../components/StatusPill.jsx";
import { useToast } from "../../components/ToastProvider.jsx";
import { fetchDoctorAppointments, fetchDoctorProfile, fetchDoctorTodayAppointments, updateAppointmentStatus } from "../../services/doctorApi.js";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";
import { Calendar as CalendarIcon, MessageSquare, CheckCircle2, XCircle, AlertCircle, Video, ChevronRight, Loader2 } from "lucide-react";
import { Card, CardBody } from "../../components/Card.jsx";
import { EmptyState } from "../../components/EmptyState.jsx";
import { Skeleton } from "../../components/Skeleton.jsx";
import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";

function formatDateTime(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return String(iso || "-");
  }
}

function AppointmentItem({ a, onAction, busy, onMessage }) {
  const navigate = useNavigate();
  const isPending = a.status === "pending";
  const isConfirmed = a.status === "confirmed";
  const isCheckedIn = a.status === "checked_in";
  const isInProgress = a.status === "in_progress";
  const visitType = String(a?.visitType || (a?.meetingLink ? "online" : "in_person"));
  const visitLabel = visitType === "in_person" ? "In‑person" : "Online";
  const hasMeetingLink = String(a?.meetingLink || "").trim().length > 0;
  const canJoinNow = Boolean(a?.canJoinNow);

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm group transition-[transform,box-shadow,border-color] duration-200 hover:shadow-md hover:border-slate-300 active:scale-[0.995]">
      <div className="flex flex-col xl:flex-row justify-between gap-4 items-start xl:items-center">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-emerald-500 to-green-600 flex items-center justify-center text-white font-semibold text-sm group-hover:scale-105 transition-transform duration-300 shrink-0">
            {a.patientName?.charAt(0) || "P"}
          </div>
          <div className="flex-1 min-w-0 space-y-1">
             <div className="flex items-center gap-2">
                <h4 className="text-sm font-semibold text-slate-900 truncate">{a.patientName}</h4>
                <StatusPill status={a.status} />
                <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[10px] font-black text-slate-700 uppercase tracking-wide">
                  {visitLabel}
                </span>
             </div>
             <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <CalendarIcon className="w-3 h-3 text-emerald-500" />
                {formatDateTime(a.slotStart)}
             </div>
             {a.queueToken ? (
               <div className="mt-2 text-[11px] font-bold text-slate-700">
                 Queue token: <span className="text-emerald-700">{a.queueToken}</span>
               </div>
             ) : null}
             {a.notes && (
                <p className="text-xs text-slate-500 line-clamp-1 italic bg-slate-50 p-1.5 rounded-lg border border-slate-100">"{a.notes}"</p>
             )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto pt-3 xl:pt-0 border-t xl:border-none border-slate-100">
          {visitType === "online" && hasMeetingLink ? (
            <Button
              variant="secondary"
              size="sm"
              fullWidth={false}
              disabled={busy || !canJoinNow}
              leftIcon={<Video className="w-4 h-4" />}
              onClick={() =>
                navigate(`/doctor/appointments/${encodeURIComponent(String(a.id))}/join`, {
                  state: { from: "/doctor/appointments" },
                })
              }
              className={
                canJoinNow
                  ? "bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700 hover:border-indigo-700 focus:ring-indigo-100"
                  : "bg-slate-100 text-slate-500 border-slate-200"
              }
            >
              {canJoinNow ? "Join" : "Join near time"}
            </Button>
          ) : null}

          {visitType === "online" && hasMeetingLink ? (
            <Button
              variant="ghost"
              size="sm"
              fullWidth={false}
              disabled={busy}
              onClick={() => navigate("/doctor/telemedicine/test")}
              className="rounded-xl"
            >
              Pre-call test
            </Button>
          ) : null}

          {isPending ? (
            <Button
              variant="secondary"
              size="sm"
              fullWidth={false}
              disabled={busy}
              leftIcon={<CheckCircle2 className="w-4 h-4" />}
              onClick={() => onAction(a, "confirmed")}
              className="bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700 hover:border-emerald-700 focus:ring-emerald-100"
            >
              Approve
            </Button>
          ) : null}

          {isConfirmed ? (
            <Button
              variant="secondary"
              size="sm"
              fullWidth={false}
              disabled={busy}
              leftIcon={<CheckCircle2 className="w-4 h-4" />}
              onClick={() => onAction(a, "checked_in")}
              className="bg-amber-600 text-white border-amber-600 hover:bg-amber-700 hover:border-amber-700 focus:ring-amber-100"
            >
              Check-in
            </Button>
          ) : null}

          {(isCheckedIn || isConfirmed) ? (
            <Button
              variant="secondary"
              size="sm"
              fullWidth={false}
              disabled={busy}
              leftIcon={<CheckCircle2 className="w-4 h-4" />}
              onClick={() => onAction(a, "in_progress")}
              className="bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700 hover:border-indigo-700 focus:ring-indigo-100"
            >
              In progress
            </Button>
          ) : null}

          {isInProgress ? (
            <Button
              variant="secondary"
              size="sm"
              fullWidth={false}
              disabled={busy}
              leftIcon={<CheckCircle2 className="w-4 h-4" />}
              onClick={() => onAction(a, "completed")}
              className="bg-slate-900 text-white border-slate-900 hover:bg-slate-950 hover:border-slate-950 focus:ring-slate-100"
            >
              Complete
            </Button>
          ) : null}

          {(isConfirmed || isCheckedIn) ? (
            <Button
              variant="secondary"
              size="sm"
              fullWidth={false}
              disabled={busy}
              leftIcon={<AlertCircle className="w-4 h-4" />}
              onClick={() => onAction(a, "no_show")}
              className="bg-white text-amber-700 border-amber-200 hover:bg-amber-50 focus:ring-amber-100"
            >
              No-show
            </Button>
          ) : null}

          {(isPending || isConfirmed) ? (
            <Button
              variant="secondary"
              size="sm"
              fullWidth={false}
              disabled={busy}
              leftIcon={<XCircle className="w-4 h-4" />}
              onClick={() => onAction(a, "rejected")}
              className="bg-white text-hb-danger border-hb-danger-border hover:bg-hb-danger-subtle focus:ring-hb-danger-subtle"
            >
              Reject
            </Button>
          ) : null}

          <Button
            variant="ghost"
            size="sm"
            iconOnly
            fullWidth={false}
            onClick={() => onMessage({ userId: a.patient, name: a.patientName })}
            leftIcon={<MessageSquare className="w-4 h-4" />}
            className="rounded-xl"
          >
            Message
          </Button>
        </div>
      </div>
      <div className="mt-4">
        <details className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
          <summary className="cursor-pointer text-xs font-bold text-slate-600 select-none">Timeline</summary>
          <div className="mt-3 space-y-2">
            {(Array.isArray(a.statusHistory) ? a.statusHistory : [])
              .slice()
              .sort((x, y) => new Date(x?.at || 0).getTime() - new Date(y?.at || 0).getTime())
              .map((h, idx) => (
                <div key={idx} className="text-[11px] text-slate-600">
                  <div className="font-semibold text-slate-700">
                    {String(h?.fromStatus || "—")} → {String(h?.toStatus || "—")}
                    {h?.byRole ? <span className="text-slate-500"> ({String(h.byRole)})</span> : null}
                  </div>
                  <div className="text-slate-500">{h?.at ? new Date(h.at).toLocaleString() : "-"}</div>
                  {h?.reason ? <div className="text-slate-500">Reason: {String(h.reason)}</div> : null}
                </div>
              ))}
            {(!a.statusHistory || a.statusHistory.length === 0) ? (
              <div className="text-[11px] text-slate-500">No history yet.</div>
            ) : null}
          </div>
        </details>
      </div>
    </div>
  );
}

export function AppointmentsSection({ onMessage }) {
  const qc = useQueryClient();
  const { push: pushToast } = useToast();
  const [busyKey, setBusyKey] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [viewMode, setViewMode] = useState("today"); // today | all
  const [myProfile, setMyProfile] = useState(null);

  useEffect(() => {
    let alive = true;
    fetchDoctorProfile()
      .then((p) => {
        if (alive) setMyProfile(p);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const { data, isLoading, isFetching, error, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ["doctorAppointments", { status: statusFilter !== "all" ? statusFilter : undefined }],
    initialPageParam: null,
    queryFn: ({ pageParam }) => fetchDoctorAppointments({ cursor: pageParam || undefined, status: statusFilter !== "all" ? statusFilter : undefined }),
    getNextPageParam: (last) => (last?.hasMore && last?.nextCursor ? last.nextCursor : undefined),
    enabled: viewMode === "all",
  });

  const appointments = useMemo(() => (data?.pages ?? []).flatMap((p) => p?.items ?? []), [data]);

  const todayQuery = useQuery({
    queryKey: ["doctorTodayAppointments"],
    queryFn: () => fetchDoctorTodayAppointments(),
    enabled: viewMode === "today",
    staleTime: 10 * 1000,
  });

  const todayItems = useMemo(() => (Array.isArray(todayQuery.data?.items) ? todayQuery.data.items : []), [todayQuery.data]);

  const todaySorted = useMemo(() => {
    const pri = (st) => {
      const s = String(st || "");
      if (s === "in_progress") return 0;
      if (s === "checked_in") return 1;
      if (s === "confirmed") return 2;
      if (s === "pending") return 3;
      if (s === "completed") return 9;
      return 8;
    };
    return (todayItems || []).slice().sort((a, b) => {
      const pa = pri(a.status);
      const pb = pri(b.status);
      if (pa !== pb) return pa - pb;
      const aq = a?.queueToken == null ? Number.POSITIVE_INFINITY : Number(a.queueToken);
      const bq = b?.queueToken == null ? Number.POSITIVE_INFINITY : Number(b.queueToken);
      if (aq !== bq) return aq - bq;
      return new Date(a?.slotStart || 0).getTime() - new Date(b?.slotStart || 0).getTime();
    });
  }, [todayItems]);

  const nextUp = todaySorted.find((x) => ["in_progress", "checked_in", "confirmed"].includes(String(x?.status || ""))) || null;

  const queueAppointments = useMemo(() => {
    const items = appointments.filter((a) => ["checked_in", "in_progress"].includes(String(a?.status || "")));
    return items.sort((a, b) => {
      const aq = a?.queueToken == null ? Number.POSITIVE_INFINITY : Number(a.queueToken);
      const bq = b?.queueToken == null ? Number.POSITIVE_INFINITY : Number(b.queueToken);
      if (aq !== bq) return aq - bq;
      const at = a?.checkedInAt ? new Date(a.checkedInAt).getTime() : new Date(a?.slotStart || 0).getTime();
      const bt = b?.checkedInAt ? new Date(b.checkedInAt).getTime() : new Date(b?.slotStart || 0).getTime();
      return at - bt;
    });
  }, [appointments]);

  const [actionModal, setActionModal] = useState({ open: false, appt: null, status: "", reason: "", meetingLink: "" });
  const [focusMode, setFocusMode] = useState(false);
  const [focusedId, setFocusedId] = useState("");

  const onActionTrigger = (appt, status) => {
    setActionModal({
      open: true,
      appt,
      status,
      reason: "",
      meetingLink: status === "confirmed" ? (appt.meetingLink || `https://meet.jit.si/HealthBook-${appt.id}#config.disableDeepLinking=true`) : ""
    });
  };

  const focusAppt = useMemo(() => {
    if (!focusMode) return null;
    const desired = focusedId ? todaySorted.find((x) => String(x?.id) === String(focusedId)) : null;
    return desired || nextUp || null;
  }, [focusMode, focusedId, todaySorted, nextUp]);

  const goNextFocus = () => {
    const candidates = todaySorted.filter((x) => ["in_progress", "checked_in", "confirmed"].includes(String(x?.status || "")));
    if (!candidates.length) return;
    const currIdx = candidates.findIndex((x) => String(x?.id) === String(focusAppt?.id));
    const next = candidates[(currIdx + 1) % candidates.length];
    if (next?.id) setFocusedId(String(next.id));
  };

  const confirmAction = async () => {
    const { appt, status, reason, meetingLink } = actionModal;
    const key = `${appt.id}:${status}`;
    setBusyKey(key);
    setActionModal({ ...actionModal, open: false });
    try {
      await updateAppointmentStatus(appt.id, status, reason, meetingLink);
      pushToast({ tone: "success", title: "Updated", message: `Appointment ${status} successfully` });
      qc.invalidateQueries({ queryKey: ["doctorAppointments"] });
      qc.invalidateQueries({ queryKey: ["doctorTodayAppointments"] });
    } catch (e) {
      pushToast({ tone: "error", title: "Error", message: parseApiError(e) });
    } finally {
      setBusyKey("");
    }
  };

  const allListRefreshing = viewMode === "all" && isFetching && !isLoading && Boolean(data);
  const todayListRefreshing = viewMode === "today" && todayQuery.isFetching && !todayQuery.isLoading;
  const listRefreshSpin = viewMode === "today" ? todayListRefreshing : allListRefreshing;

  return (
    <PageContainer className="space-y-5 animate-fade-in">
      <SectionHeader
        eyebrow="Appointments"
        title={viewMode === "today" ? "Today Queue" : "Consultation Log"}
        subtitle={viewMode === "today" ? "Run today's clinic: next-up, queue, and one-click workflow." : "Approve, check-in, move to in-progress, and complete with a full status timeline."}
        actions={(
          <div className="flex flex-col gap-2 items-end">
            <div className="flex shrink-0 gap-1 rounded-2xl bg-slate-100 p-1 border border-slate-200">
              {[
                { id: "today", label: "Today" },
                { id: "all", label: "All" },
              ].map((tab) => (
                <Button
                  key={tab.id}
                  variant={viewMode === tab.id ? "secondary" : "ghost"}
                  size="sm"
                  fullWidth={false}
                  onClick={() => setViewMode(tab.id)}
                  className={viewMode === tab.id ? "bg-white shadow-sm border border-slate-200" : ""}
                >
                  {tab.label}
                </Button>
              ))}
            </div>

            {viewMode === "all" ? (
              <div className="flex flex-wrap justify-end gap-1 rounded-2xl bg-slate-100 p-1 border border-slate-200">
                {["all", "pending", "confirmed", "checked_in", "in_progress", "no_show", "completed", "rejected", "cancelled"].map((tab) => (
                  <Button
                    key={tab}
                    variant={statusFilter === tab ? "secondary" : "ghost"}
                    size="sm"
                    fullWidth={false}
                    onClick={() => setStatusFilter(tab)}
                    className={statusFilter === tab ? "bg-white shadow-sm border border-slate-200" : ""}
                  >
                    {tab.charAt(0).toUpperCase() + tab.slice(1)}
                  </Button>
                ))}
              </div>
            ) : null}
          </div>
        )}
      />

      <div className="flex justify-end">
        <Button
          variant="ghost"
          size="sm"
          fullWidth={false}
          disabled={viewMode === "today" ? todayQuery.isLoading : isLoading && !data}
          leftIcon={listRefreshSpin ? <Loader2 className="h-4 w-4 animate-spin text-indigo-600" aria-hidden /> : null}
          onClick={() => {
            void qc.invalidateQueries({ queryKey: viewMode === "today" ? ["doctorTodayAppointments"] : ["doctorAppointments"] });
          }}
        >
          Refresh
        </Button>
      </div>

      <div className="space-y-3">
        {viewMode === "all" && isLoading && !data ? (
          <div className="grid grid-cols-1 gap-3">
            {[0, 1].map((i) => (
              <div key={i} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
                <div className="flex gap-3">
                  <Skeleton className="h-10 w-10 shrink-0 rounded-lg" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-3 w-36" />
                  </div>
                </div>
                <Skeleton className="h-14 w-full rounded-xl" />
              </div>
            ))}
          </div>
        ) : null}
        {viewMode === "all" && error ? (
          <EmptyState
            variant="error"
            icon={AlertCircle}
            title="Couldn't load appointments"
            description={parseApiError(error)}
            action={<Button onClick={() => void qc.invalidateQueries({ queryKey: ["doctorAppointments"] })}>Retry</Button>}
          />
        ) : null}
        {viewMode === "today" && todayQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex gap-3">
                  <Skeleton className="h-10 w-10 shrink-0 rounded-lg" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-56" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : null}
        {viewMode === "today" && todayQuery.error ? (
          <EmptyState
            variant="error"
            icon={AlertCircle}
            title="Couldn't load today's queue"
            description={parseApiError(todayQuery.error)}
            action={<Button onClick={() => void qc.invalidateQueries({ queryKey: ["doctorTodayAppointments"] })}>Retry</Button>}
          />
        ) : null}

        {/* TODAY view */}
        {viewMode === "today" ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-widest text-slate-500">Next up</div>
                  <div className="text-sm font-semibold text-slate-900">
                    {nextUp ? `${nextUp.patientName || "Patient"} • ${formatDateTime(nextUp.slotStart)}` : "No active appointments right now"}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant={focusMode ? "secondary" : "ghost"}
                    fullWidth={false}
                    onClick={() => {
                      setFocusMode((v) => {
                        const next = !v;
                        if (next) setFocusedId(String(nextUp?.id || ""));
                        return next;
                      });
                    }}
                  >
                    {focusMode ? "Exit focus" : "Focus mode"}
                  </Button>
                  {focusMode ? (
                    <Button variant="ghost" fullWidth={false} onClick={goNextFocus} disabled={!focusAppt}>
                      Next patient
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>

            {focusMode && focusAppt ? (
              <div className="rounded-3xl border border-indigo-200 bg-indigo-50/30 p-3">
                <div className="px-2 pb-2">
                  <div className="text-[11px] font-black uppercase tracking-widest text-indigo-700">Focused</div>
                  <div className="text-xs text-slate-600">One patient at a time for faster flow.</div>
                </div>
                <AppointmentItem
                  key={`focus:${focusAppt.id}`}
                  a={focusAppt}
                  onAction={onActionTrigger}
                  busy={busyKey.startsWith(`${focusAppt.id}:`)}
                  onMessage={onMessage}
                />
              </div>
            ) : null}

            {!todayQuery.error ? (
              <div className="grid grid-cols-1 gap-3">
                {todaySorted
                  .filter((x) => (!focusMode ? true : String(x?.id) !== String(focusAppt?.id)))
                  .map((a) => (
                    <AppointmentItem
                      key={`today:${a.id}`}
                      a={a}
                      onAction={onActionTrigger}
                      busy={busyKey.startsWith(`${a.id}:`)}
                      onMessage={onMessage}
                    />
                  ))}
                {!todayQuery.isLoading && todaySorted.length === 0 ? (
                  <Card>
                    <CardBody>
                      <EmptyState icon={CalendarIcon} title="No appointments today" description="New bookings for today will show here." />
                    </CardBody>
                  </Card>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Queue (in-person) + All list */}
        {viewMode === "all" && !error && queueAppointments.length > 0 ? (
          <div className="rounded-2xl border border-hb-success-border bg-hb-success-subtle/60 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-hb-success">Queue</div>
                <div className="text-sm font-semibold text-slate-900">Checked-in / In-progress</div>
              </div>
              <div className="rounded-full border border-hb-success-border bg-white px-2.5 py-1 text-xs font-bold text-hb-success">
                {queueAppointments.length}
              </div>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3">
              {queueAppointments.map((a) => (
                <AppointmentItem
                  key={`queue:${a.id}`}
                  a={a}
                  onAction={onActionTrigger}
                  busy={busyKey.startsWith(`${a.id}:`)}
                  onMessage={onMessage}
                />
              ))}
            </div>
          </div>
        ) : null}

        {viewMode === "all" && !error ? (
          <div className="grid grid-cols-1 gap-3">
            {appointments.map((a) => (
              <AppointmentItem 
                key={a.id} 
                a={a} 
                onAction={onActionTrigger} 
                busy={busyKey.startsWith(`${a.id}:`)} 
                onMessage={onMessage}
              />
            ))}
            {!isLoading && appointments.length === 0 && (
              <Card>
                <CardBody>
                  <EmptyState icon={CalendarIcon} title="No appointments found" description="New bookings will show here. Use filters to view history." />
                </CardBody>
              </Card>
            )}
          </div>
        ) : null}

        {viewMode === "all" && !error && hasNextPage && (
          <div className="flex justify-center pt-4">
            <button 
               onClick={() => fetchNextPage()} 
               disabled={isFetchingNextPage}
               className="px-6 py-2.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-500 hover:bg-white hover:text-emerald-600 hover:border-emerald-300 hover:shadow-md transition-all duration-300 disabled:opacity-50"
            >
              {isFetchingNextPage ? "Loading..." : "Load More"}
            </button>
          </div>
        )}
      </div>

      {/* Action Modal */}
      <Modal 
        isOpen={actionModal.open} 
        onClose={() => setActionModal({ ...actionModal, open: false })}
        title={actionModal.status === "confirmed" ? "Confirm Appointment" : "Update Status"}
        footer={(
          <div className="flex gap-3 w-full">
            <button 
              className="flex-1 py-2.5 rounded-lg bg-slate-100 text-slate-500 text-sm font-semibold hover:bg-slate-200 transition-all duration-300"
              onClick={() => setActionModal({ ...actionModal, open: false })}
            >
              Cancel
            </button>
            <button 
              className="flex-1 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-all duration-300 shadow-sm"
              onClick={confirmAction}
            >
              Confirm
            </button>
          </div>
        )}
      >
        <div className="space-y-4 py-3">
          <p className="text-sm text-slate-600 leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-100">
            Change appointment status to <span className="font-semibold capitalize text-hb-success">{actionModal.status}</span>. This will be reflected in the patient's dashboard.
          </p>
          
          {actionModal.status === "rejected" && (
             <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600">Reason (optional)</label>
                <textarea 
                  placeholder="Enter reason for rejection..." 
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-hb-danger-subtle outline-none min-h-[100px] transition-all duration-300"
                  value={actionModal.reason} 
                  onChange={e => setActionModal({ ...actionModal, reason: e.target.value })}
                />
             </div>
          )}

          {actionModal.status === "confirmed" && (
            <div className="space-y-3">
                {String(actionModal?.appt?.visitType || (actionModal?.appt?.meetingLink ? "online" : "in_person")) === "online" ? (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-600">Meeting Link</label>
                      <div className="relative">
                        <Video className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input
                          type="text"
                          placeholder="https://meet.example.com/..."
                          className="w-full h-10 bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 text-sm text-slate-900 focus:ring-2 focus:ring-hb-success-subtle outline-none transition-all duration-300"
                          value={actionModal.meetingLink}
                          onChange={(e) => setActionModal({ ...actionModal, meetingLink: e.target.value })}
                        />
                      </div>
                    </div>
                    <div className="flex gap-3 rounded-xl border border-hb-success-border bg-hb-success-subtle p-3">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-hb-success" />
                      <p className="text-xs leading-relaxed text-hb-success">
                        A Jitsi meeting link is auto-generated. You can replace it with your own Zoom or Google Meet link.
                      </p>
                    </div>
                  </>
                ) : (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                      This is an <span className="font-bold">in‑person</span> visit. No meeting link is required. Patient will check in at the clinic and receive a queue token.
                    </div>
                    {myProfile?.clinic?.address || myProfile?.clinic?.phone || myProfile?.clinic?.name ? (
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <div className="text-[11px] font-black uppercase tracking-widest text-slate-500">Clinic</div>
                        <div className="mt-2 text-sm font-semibold text-slate-900">{myProfile?.clinic?.name || "Clinic"}</div>
                        {myProfile?.clinic?.address ? <div className="mt-1 text-xs text-slate-600">{myProfile.clinic.address}</div> : null}
                        {myProfile?.clinic?.phone ? <div className="mt-1 text-xs text-slate-600">Phone: {myProfile.clinic.phone}</div> : null}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                        Clinic address/phone are missing in your profile. Add them in <span className="font-semibold">Profile → Clinic</span> so patients get offline directions.
                      </div>
                    )}
                  </div>
                )}
             </div>
          )}
        </div>
      </Modal>
    </PageContainer>
  );
}
