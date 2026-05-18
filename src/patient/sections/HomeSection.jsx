import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { AlertCircle, CalendarDays, MessageSquare } from "lucide-react";
import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";
import { Card, CardBody, CardHeader } from "../../components/Card.jsx";
import { Button } from "../../components/Button.jsx";
import { Loader } from "../../components/Loader.jsx";
import { EmptyState } from "../../components/EmptyState.jsx";
import { fetchDashboardStats } from "../../services/messagingApi.js";
import { fetchConversations } from "../../services/messagingApi.js";
import { searchDoctors } from "../../services/patientApi.js";
import { fetchMyAppointments } from "../../services/patientApi.js";
import { fetchMyUploads } from "../../services/uploadApi.js";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";
import { useLanguage } from "../../context/LanguageContext.jsx";

function StatTile({ label, value, hint }) {
  return (
    <div className="hb-stat-tile">
      <div className="hb-stat-tile-label">{label}</div>
      <div className="hb-stat-tile-value">{value}</div>
      {hint ? <div className="hb-stat-tile-hint">{hint}</div> : null}
    </div>
  );
}

function VerifiedPill() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-hb-success-border bg-hb-success-subtle px-2 py-0.5 text-[10px] font-extrabold uppercase text-hb-success">
      Verified
    </span>
  );
}

function MiniDoctorCard({ d, onBook, onOpen }) {
  const name = d?.name || "Doctor";
  const spec = String(d?.specialization || "").trim();
  const city = String(d?.city || "").trim();
  const fee = Number(d?.consultationFee ?? 0);
  const img = String(d?.profileImageUrl || "").trim();

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition-[transform,box-shadow] hover:shadow-md active:scale-[0.995] flex gap-4">
      <div className="h-12 w-12 shrink-0 rounded-2xl bg-slate-100 overflow-hidden flex items-center justify-center">
        {img ? (
          <img src={img} alt={name} className="h-full w-full object-cover" />
        ) : (
          <div className="text-slate-600 font-extrabold">{name?.[0]?.toUpperCase?.() || "D"}</div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpen?.(d)}
                className="text-left text-sm font-extrabold text-slate-900 truncate hover:underline underline-offset-2"
                title="View profile"
              >
                {name}
              </button>
              <VerifiedPill />
            </div>
            <div className="mt-1 text-[10px] text-slate-500 uppercase font-semibold truncate">
              {spec || "Specialist"}{city ? ` • ${city}` : ""}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <div className="text-[11px] font-semibold text-slate-500">{fee ? `₹${fee}` : "—"}</div>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-end">
          <Button variant="secondary" size="md" fullWidth={false} onClick={() => onBook(d)}>
            Book
          </Button>
        </div>
      </div>
    </div>
  );
}

export function HomeSection() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const refetchDashboard = () => {
    void qc.invalidateQueries({ queryKey: ["dashboardStats"] });
    void qc.invalidateQueries({ queryKey: ["topDoctorsPreview"] });
    void qc.invalidateQueries({ queryKey: ["myAppointmentsPreview"] });
    void qc.invalidateQueries({ queryKey: ["myUploadsPreview"] });
    void qc.invalidateQueries({ queryKey: ["conversationsPreview"] });
  };

  const statsQuery = useQuery({
    queryKey: ["dashboardStats"],
    queryFn: fetchDashboardStats,
    refetchInterval: 15000,
    staleTime: 10000,
  });

  const topDoctorsQuery = useQuery({
    queryKey: ["topDoctorsPreview"],
    queryFn: () => searchDoctors({ sort: "experience", order: "desc", limit: 4 }),
    staleTime: 60 * 1000,
  });

  const apptsQuery = useQuery({
    queryKey: ["myAppointmentsPreview"],
    queryFn: () => fetchMyAppointments({ limit: 10 }),
    staleTime: 20 * 1000,
  });

  const uploadsQuery = useQuery({
    queryKey: ["myUploadsPreview"],
    queryFn: () => fetchMyUploads({ page: 1, limit: 50 }),
    staleTime: 20 * 1000,
  });

  const convosQuery = useQuery({
    queryKey: ["conversationsPreview"],
    queryFn: fetchConversations,
    staleTime: 10 * 1000,
  });

  const stats = statsQuery.data || { unreadMessages: 0, pendingAppointments: 0, unreadNotifications: 0 };
  const topDoctors = useMemo(() => (Array.isArray(topDoctorsQuery.data) ? topDoctorsQuery.data : []), [topDoctorsQuery.data]);

  const error =
    statsQuery.error ? parseApiError(statsQuery.error, "Failed to load dashboard") :
    topDoctorsQuery.error ? parseApiError(topDoctorsQuery.error, "Failed to load doctors") :
    apptsQuery.error ? parseApiError(apptsQuery.error, "Failed to load appointments") :
    uploadsQuery.error ? parseApiError(uploadsQuery.error, "Failed to load reports") :
    convosQuery.error ? parseApiError(convosQuery.error, "Failed to load messages") :
    "";

  const onBook = (doctor) => {
    navigate("/patient/appointments", { state: { preselectedDoctor: doctor } });
  };
  const onOpen = (doctor) => {
    const id = doctor?.userId || doctor?.id || "";
    if (!id) return;
    navigate(`/patient/doctors/${encodeURIComponent(String(id))}`);
  };

  const nextAppointment = useMemo(() => {
    const items = apptsQuery.data?.items ?? apptsQuery.data?.appointments ?? [];
    const list = Array.isArray(items) ? items : [];
    const candidates = list.filter((a) => {
      const st = String(a?.status || "").toLowerCase();
      return st !== "cancelled" && st !== "completed" && st !== "no_show";
    });
    const toStartTime = (a) => {
      const dateStr = String(a?.date || a?.appointmentDate || "");
      const start = String(a?.timeSlot?.startTime ?? a?.timeSlot?.start ?? "");
      if (!dateStr || !start) return null;
      const dt = new Date(`${dateStr}T${start}:00`);
      return Number.isNaN(dt.getTime()) ? null : dt;
    };
    const sorted = candidates
      .map((a) => ({ a, t: toStartTime(a) }))
      .filter((x) => x.t)
      .sort((x, y) => x.t.getTime() - y.t.getTime());
    const now = Date.now();
    const upcoming = sorted.find((x) => x.t.getTime() >= now - 5 * 60 * 1000);
    return upcoming?.a || null;
  }, [apptsQuery.data]);

  const pendingReportsCount = useMemo(() => {
    const items = uploadsQuery.data?.items ?? [];
    const list = Array.isArray(items) ? items : [];
    // "Pending" = uploaded but metadata not filled (title or reportDate) – realistic workflow
    return list.filter((x) => !(String(x?.title || "").trim()) || !x?.reportDate).length;
  }, [uploadsQuery.data]);

  const recentConvos = useMemo(() => {
    const items = convosQuery.data ?? [];
    const list = Array.isArray(items) ? items : [];
    return list.slice(0, 3);
  }, [convosQuery.data]);

  return (
    <PageContainer className="space-y-6 animate-fade-in">
      <SectionHeader
        eyebrow={t("dashboard")}
        title={t("welcome")}
        subtitle={t("patientHomeSubtitle")}
        actions={(
          <div className="flex gap-2">
            <Button variant="secondary" size="md" fullWidth={false} onClick={() => navigate("/patient/doctors")}>
              {t("patientHomeBrowseDoctors")}
            </Button>
            <Button variant="outline" size="md" fullWidth={false} onClick={() => navigate("/patient/appointments")}>
              {t("patientHomeBookNow")}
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
          action={<Button onClick={() => refetchDashboard()}>Retry</Button>}
        />
      ) : null}

      <Card className="rounded-3xl">
        <CardHeader title={t("upcoming")} subtitle={t("patientHomeUpcomingSubtitle")} />
        <CardBody>
          {statsQuery.isLoading ? <Loader label="Loading..." /> : null}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatTile label={t("patientHomePendingAppointments")} value={Number(stats.pendingAppointments ?? 0)} hint={t("appointments")} />
            <StatTile label={t("patientHomeUnreadMessages")} value={Number(stats.unreadMessages ?? 0)} hint={t("messaging")} />
            <StatTile label={t("patientHomeUnreadNotifications")} value={Number(stats.unreadNotifications ?? 0)} hint={t("notifications")} />
          </div>
        </CardBody>
      </Card>

      {Number(stats.unreadMessages ?? 0) > 0 ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-violet-200 bg-violet-50/50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <MessageSquare className="mt-0.5 h-5 w-5 shrink-0 text-violet-600" aria-hidden />
            <p className="text-sm leading-relaxed text-violet-900">
              You have unread messages — open Messaging to continue.
            </p>
          </div>
          <Button variant="secondary" size="sm" fullWidth={false} className="shrink-0 sm:self-center" onClick={() => navigate("/patient/messaging")}>
            {t("messaging")}
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="rounded-3xl lg:col-span-2">
          <CardHeader
            title="Next appointment"
            subtitle="Your upcoming visit at a glance."
            actions={(
              <Button variant="secondary" size="md" fullWidth={false} onClick={() => navigate("/patient/appointments")}>
                Open appointments
              </Button>
            )}
          />
          <CardBody>
            {apptsQuery.isLoading ? <Loader label="Loading appointment..." /> : null}
            {!apptsQuery.isLoading && nextAppointment ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4">
                <div className="text-xs font-black uppercase tracking-widest text-slate-500">
                  {String(nextAppointment?.status || "scheduled")}
                </div>
                <div className="mt-1 text-lg font-extrabold text-slate-900">
                  {nextAppointment?.doctorName || nextAppointment?.doctor?.name || "Doctor"}
                </div>
                <div className="mt-1 text-sm text-slate-700">
                  {nextAppointment?.date ? `${String(nextAppointment.date)} • ` : ""}
                  {nextAppointment?.timeSlot?.startTime ? String(nextAppointment.timeSlot.startTime) : ""}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    fullWidth={false}
                    onClick={() => navigate("/patient/appointments")}
                  >
                    View details
                  </Button>
                  {nextAppointment?.meetingLink ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      fullWidth={false}
                      onClick={() => window.open(nextAppointment.meetingLink, "_blank", "noreferrer")}
                    >
                      Join call
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : !apptsQuery.isLoading ? (
              <EmptyState
                icon={CalendarDays}
                title="No upcoming appointments"
                description="Book a slot with your doctor to see it here."
                action={<Button onClick={() => navigate("/patient/appointments")}>Book appointment</Button>}
              />
            ) : null}
          </CardBody>
        </Card>

        <div className="hb-premium-panel rounded-3xl p-5 space-y-4 transition-all duration-300 hover:shadow-xl hover:shadow-violet-900/25">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-white/10">
            <div className="min-w-0">
              <div className="text-[13px] font-extrabold tracking-tight truncate">Pending reports</div>
              <div className="text-xs hb-premium-muted mt-1 leading-relaxed">Uploads that need titles/dates.</div>
            </div>
          </div>
          {uploadsQuery.isLoading ? <Loader label="Loading reports..." /> : null}
          {!uploadsQuery.isLoading ? (
            <div className="space-y-3">
              <div className="text-3xl font-extrabold">{pendingReportsCount}</div>
              <button type="button" className="hb-premium-btn" onClick={() => navigate("/patient/profile")}>
                Open reports
              </button>
              <div className="text-[11px] hb-premium-muted">
                Tip: Add a title + report date for easier doctor review.
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <Card className="rounded-3xl">
        <CardHeader
          title="Recent messages"
          subtitle="Continue where you left off."
          actions={(
            <Button variant="secondary" size="md" fullWidth={false} onClick={() => navigate("/patient/messaging")}>
              Open inbox
            </Button>
          )}
        />
        <CardBody>
          {convosQuery.isLoading ? <Loader label="Loading conversations..." /> : null}
          {!convosQuery.isLoading && recentConvos.length ? (
            <div className="space-y-2">
              {recentConvos.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => navigate(`/patient/messaging?c=${encodeURIComponent(String(c.id))}`)}
                  className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:bg-slate-50 active:scale-[0.99] active:bg-slate-100"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="truncate text-sm font-semibold text-slate-900">{c.otherUser?.name || "Chat"}</div>
                    {Number(c.unreadCount ?? 0) ? (
                      <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[11px] font-bold text-white">
                        {Number(c.unreadCount) > 99 ? "99+" : String(c.unreadCount)}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1 truncate text-xs text-slate-600">{c.lastMessage?.text || "—"}</div>
                </button>
              ))}
            </div>
          ) : !convosQuery.isLoading ? (
            <EmptyState
              icon={MessageSquare}
              title="No messages yet"
              description="Start a secure chat from a doctor's profile."
              action={<Button variant="secondary" onClick={() => navigate("/patient/messaging")}>Open inbox</Button>}
              secondaryAction={<Button variant="outline" onClick={() => navigate("/patient/doctors")}>Browse doctors</Button>}
            />
          ) : null}
        </CardBody>
      </Card>

      <Card className="rounded-3xl">
        <CardHeader
          title={t("topDoctors")}
          subtitle={t("patientHomeTopDoctorsSubtitle")}
          actions={(
            <Button variant="secondary" size="md" fullWidth={false} onClick={() => navigate("/patient/doctors")}>
              {t("patientHomeViewAll")}
            </Button>
          )}
        />
        <CardBody>
          {topDoctorsQuery.isLoading ? <Loader label="Loading doctors..." /> : null}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {topDoctors.map((d) => (
              <MiniDoctorCard key={d.userId || d.id} d={d} onBook={onBook} onOpen={onOpen} />
            ))}
          </div>
        </CardBody>
      </Card>

      <Card className="rounded-3xl">
        <CardHeader title={t("quickActions")} subtitle={t("patientHomeQuickActionsSubtitle")} />
        <CardBody>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Button variant="secondary" size="md" fullWidth onClick={() => navigate("/patient/records")}>
              {t("patientHomeViewRecords")}
            </Button>
            <Button variant="secondary" size="md" fullWidth onClick={() => navigate("/patient/appointments")}>
              {t("appointments")}
            </Button>
            <Button variant="secondary" size="md" fullWidth onClick={() => navigate("/patient/access")}>
              {t("manageAccess")}
            </Button>
          </div>
        </CardBody>
      </Card>
    </PageContainer>
  );
}

