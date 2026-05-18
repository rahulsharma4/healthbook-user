import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";
import { Card, CardBody, CardHeader } from "../../components/Card.jsx";
import { Button } from "../../components/Button.jsx";
import { Skeleton } from "../../components/Skeleton.jsx";
import { Loader } from "../../components/Loader.jsx";
import { EmptyState } from "../../components/EmptyState.jsx";
import { fetchDashboardStats } from "../../services/messagingApi.js";
import { fetchDoctorTodayAppointments, searchPatientsForDoctor } from "../../services/doctorApi.js";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";

function StatTile({ label, value, hint }) {
  return (
    <div className="hb-stat-tile">
      <div className="hb-stat-tile-label">{label}</div>
      <div className="hb-stat-tile-value">{value}</div>
      {hint ? <div className="hb-stat-tile-hint">{hint}</div> : null}
    </div>
  );
}

export function HomeSection() {
  const navigate = useNavigate();
  const qc = useQueryClient();

  const refetchDoctorHome = () => {
    void qc.invalidateQueries({ queryKey: ["doctorDashboardStats"] });
    void qc.invalidateQueries({ queryKey: ["doctorTodayPreview"] });
    void qc.invalidateQueries({ queryKey: ["doctorRecentPatientsPreview"] });
  };

  const statsQuery = useQuery({
    queryKey: ["doctorDashboardStats"],
    queryFn: fetchDashboardStats,
    refetchInterval: 15000,
    staleTime: 10000,
  });

  const todayQuery = useQuery({
    queryKey: ["doctorTodayPreview"],
    queryFn: () => fetchDoctorTodayAppointments({}),
    staleTime: 15 * 1000,
  });

  const recentPatientsQuery = useQuery({
    queryKey: ["doctorRecentPatientsPreview"],
    queryFn: () => searchPatientsForDoctor({ limit: 6 }),
    staleTime: 30 * 1000,
  });

  const error =
    statsQuery.error ? parseApiError(statsQuery.error, "Failed to load dashboard") :
    todayQuery.error ? parseApiError(todayQuery.error, "Failed to load today queue") :
    recentPatientsQuery.error ? parseApiError(recentPatientsQuery.error, "Failed to load patients") :
    "";

  const stats = statsQuery.data || { unreadMessages: 0, pendingAppointments: 0, unreadNotifications: 0 };
  const todayItems = useMemo(() => (Array.isArray(todayQuery.data?.items) ? todayQuery.data.items : (Array.isArray(todayQuery.data) ? todayQuery.data : [])), [todayQuery.data]);
  const nextUp = useMemo(() => {
    const active = todayItems.filter((a) => {
      const st = String(a?.status || "").toLowerCase();
      return st !== "completed" && st !== "cancelled" && st !== "no_show";
    });
    return active[0] || null;
  }, [todayItems]);

  const recentPatients = useMemo(() => (Array.isArray(recentPatientsQuery.data) ? recentPatientsQuery.data : []), [recentPatientsQuery.data]);

  return (
    <PageContainer className="space-y-6 animate-fade-in">
      <SectionHeader
        eyebrow="Doctor"
        title="Today at a glance"
        subtitle="Your queue, recent patients, and pending actions."
        actions={(
          <div className="flex gap-2">
            <Button variant="secondary" fullWidth={false} onClick={() => navigate("/doctor/appointments")}>
              Open today queue
            </Button>
            <Button variant="outline" fullWidth={false} onClick={() => navigate("/doctor/patients")}>
              Find patient
            </Button>
          </div>
        )}
      />

      {error ? (
        <EmptyState
          variant="error"
          icon={AlertCircle}
          title="Couldn't load dashboard"
          description={error}
          action={<Button onClick={() => refetchDoctorHome()}>Retry</Button>}
        />
      ) : null}

      {!error ? (
      <>
      <Card className="rounded-3xl">
        <CardHeader title="Pending actions" subtitle="Quick signals that need attention." />
        <CardBody>
          {statsQuery.isLoading ? <Loader label="Loading..." /> : null}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatTile label="Unread messages" value={Number(stats.unreadMessages ?? 0)} hint="Messaging" />
            <StatTile label="Pending appointments" value={Number(stats.pendingAppointments ?? 0)} hint="Appointments" />
            <StatTile label="Unread notifications" value={Number(stats.unreadNotifications ?? 0)} hint="Alerts" />
          </div>
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="rounded-3xl lg:col-span-2">
          <CardHeader
            title="Today queue"
            subtitle="Next patient + quick jump into workflow."
            actions={(
              <Button variant="secondary" fullWidth={false} onClick={() => navigate("/doctor/appointments")}>
                Open
              </Button>
            )}
          />
          <CardBody>
            {todayQuery.isLoading ? (
              <div className="space-y-3 rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-6 w-full max-w-xs" />
                <Skeleton className="h-4 w-48" />
              </div>
            ) : null}
            {!todayQuery.isLoading && nextUp ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4">
                <div className="text-xs font-black uppercase tracking-widest text-slate-500">Next up</div>
                <div className="mt-1 text-lg font-extrabold text-slate-900">{nextUp.patientName || "Patient"}</div>
                <div className="mt-1 text-sm text-slate-700">
                  {nextUp.date ? `${String(nextUp.date)} • ` : ""}
                  {nextUp.timeSlot?.startTime ? String(nextUp.timeSlot.startTime) : ""}
                  {nextUp.meetingLink ? " • Online" : " • In-person"}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" fullWidth={false} onClick={() => navigate("/doctor/appointments")}>
                    Open queue
                  </Button>
                  <Button variant="ghost" size="sm" fullWidth={false} onClick={() => navigate(`/doctor/patient/${encodeURIComponent(String(nextUp.patientId || ""))}`)} disabled={!nextUp.patientId}>
                    Open patient
                  </Button>
                </div>
              </div>
            ) : !todayQuery.isLoading ? (
              <EmptyState title="No appointments for today" description="When you have bookings, your queue will appear here." />
            ) : null}
          </CardBody>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader title="Recent patients" subtitle="Jump back into active cases." actions={(
            <Button variant="secondary" fullWidth={false} onClick={() => navigate("/doctor/patients")}>
              View all
            </Button>
          )} />
          <CardBody>
            {recentPatientsQuery.isLoading ? (
              <div className="space-y-2">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-14 w-full rounded-2xl" />
                ))}
              </div>
            ) : null}
            {!recentPatientsQuery.isLoading && recentPatients.length ? (
              <div className="space-y-2">
                {recentPatients.slice(0, 6).map((p) => (
                  <button
                    key={String(p.userId || p._id || p.id)}
                    type="button"
                    onClick={() => {
                      const pid = p.userId || p._id || p.id;
                      if (pid) navigate(`/doctor/patient/${encodeURIComponent(String(pid))}`);
                    }}
                    className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left hover:bg-slate-50"
                  >
                    <div className="truncate text-sm font-semibold text-slate-900">{p.name || "Patient"}</div>
                    <div className="mt-1 truncate text-xs text-slate-600">{p.city ? String(p.city) : "—"}</div>
                  </button>
                ))}
              </div>
            ) : !recentPatientsQuery.isLoading ? (
              <div className="text-sm text-slate-600">No patients yet.</div>
            ) : null}
          </CardBody>
        </Card>
      </div>
      </>
      ) : null}
    </PageContainer>
  );
}

