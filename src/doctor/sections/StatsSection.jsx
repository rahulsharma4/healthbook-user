import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { Users, Calendar, CheckSquare, Clock, FileText, Activity, Zap, ChevronRight, AlertCircle, MessageSquare, Bell, UserCheck } from "lucide-react";
import { Loader } from "../../components/Loader.jsx";
import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";
import { Card, CardHeader, CardBody } from "../../components/Card.jsx";
import { EmptyState } from "../../components/EmptyState.jsx";
import { fetchDoctorStats, fetchDoctorTodayAppointments } from "../../services/doctorApi.js";
import { fetchDashboardStats } from "../../services/messagingApi.js";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";
import { useLanguage } from "../../context/LanguageContext.jsx";

function StatTile({ label, value, icon: Icon, colorClass }) {
  const gradientMap = {
    "bg-indigo-600": "from-violet-600 to-indigo-700",
    "bg-slate-950": "from-slate-600 to-slate-800",
    "bg-emerald-600": "from-emerald-500 to-green-600",
    "bg-amber-500": "from-amber-500 to-orange-600",
    "bg-slate-700": "from-indigo-600 to-violet-700",
  };

  const gradient = gradientMap[colorClass] || "from-violet-600 to-indigo-700";

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm transition-all duration-200 hover:border-violet-100 hover:shadow-md">
      <div className="flex items-center gap-3">
        <div className={`rounded-xl bg-gradient-to-br ${gradient} p-2.5 text-white shadow-sm`}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div>
          <div className="mt-0.5 text-2xl font-bold tabular-nums text-slate-900">{value ?? "0"}</div>
        </div>
      </div>
    </div>
  );
}

export function StatsSection() {
  const { t } = useLanguage();
  const navigate = useNavigate();

  const statsQuery = useQuery({
    queryKey: ["doctorStats"],
    queryFn: fetchDoctorStats,
    refetchInterval: 30000,
  });

  const pendingStatsQuery = useQuery({
    queryKey: ["doctorDashboardStats"],
    queryFn: fetchDashboardStats,
    refetchInterval: 15000,
  });

  const todayQuery = useQuery({
    queryKey: ["doctorTodayPreview"],
    queryFn: () => fetchDoctorTodayAppointments({}),
    staleTime: 15000,
  });

  const stats = statsQuery.data;
  const pending = pendingStatsQuery.data || { unreadMessages: 0, unreadNotifications: 0 };
  const todayItems = useMemo(() => (Array.isArray(todayQuery.data?.items) ? todayQuery.data.items : (Array.isArray(todayQuery.data) ? todayQuery.data : [])), [todayQuery.data]);
  const nextUp = useMemo(() => {
    const active = todayItems.filter((a) => {
      const st = String(a?.status || "").toLowerCase();
      return st !== "completed" && st !== "cancelled" && st !== "no_show";
    });
    return active[0] || null;
  }, [todayItems]);

  if (statsQuery.isLoading) return <div className="py-20 flex justify-center"><Loader label="Loading Command Center..." /></div>;

  return (
    <PageContainer className="space-y-6 animate-fade-in pb-16">
      <SectionHeader
        eyebrow="Command Center"
        title={`${t("stats")} Overview`}
        subtitle="Your clinical practice, active queue, and pending attention signals."
        actions={(
          <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
            <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <div className="text-xs font-bold text-emerald-800 tracking-wide uppercase">System Online</div>
          </div>
        )}
      />

      {statsQuery.error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700 flex items-center gap-3">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {parseApiError(statsQuery.error, "Failed to load statistics")}
        </div>
      ) : null}

      {/* Main Stats Row */}
      {stats && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <StatTile label="Patients" value={stats.totalPatients} icon={Users} colorClass="bg-indigo-600" />
          <StatTile label="Today" value={stats.todayAppointments} icon={Calendar} colorClass="bg-slate-950" />
          <StatTile label="Completed" value={stats.completedAppointments} icon={CheckSquare} colorClass="bg-emerald-600" />
          <StatTile label="Pending" value={stats.pendingAppointments} icon={Clock} colorClass="bg-amber-500" />
          <StatTile label="Records" value={stats.totalRecordsCreated} icon={FileText} colorClass="bg-slate-700" />
        </div>
      )}

      {/* Pending Action Signals Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Link
          to="/doctor/messaging"
          className="flex items-center justify-between rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50/70 to-violet-50/70 p-4 transition-all hover:border-indigo-200 hover:shadow-sm"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-md shadow-indigo-500/20 font-bold">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-indigo-900 uppercase tracking-wider">Secure Messages</div>
              <div className="text-sm font-semibold text-slate-600 truncate">
                {pending.unreadMessages > 0 ? `${pending.unreadMessages} unread messages` : "All messages read"}
              </div>
            </div>
          </div>
          {pending.unreadMessages > 0 && (
            <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-rose-500 px-2 text-xs font-bold text-white animate-pulse">
              {pending.unreadMessages}
            </span>
          )}
        </Link>

        <Link
          to="/settings/notifications"
          className="flex items-center justify-between rounded-2xl border border-purple-100 bg-gradient-to-r from-purple-50/70 to-pink-50/70 p-4 transition-all hover:border-purple-200 hover:shadow-sm"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-600 text-white shadow-md shadow-purple-500/20 font-bold">
              <Bell className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-purple-900 uppercase tracking-wider">Clinical Alerts</div>
              <div className="text-sm font-semibold text-slate-600 truncate">
                {pending.unreadNotifications > 0 ? `${pending.unreadNotifications} unread alerts` : "No pending alerts"}
              </div>
            </div>
          </div>
          {pending.unreadNotifications > 0 && (
            <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-rose-500 px-2 text-xs font-bold text-white animate-pulse">
              {pending.unreadNotifications}
            </span>
          )}
        </Link>
      </div>

      {/* Main Grid: Today's Active Queue & Recent Patients & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        
        {/* Today's Active Queue */}
        <Card className="rounded-3xl shadow-sm">
          <CardHeader
            title="Today's Active Queue"
            subtitle="Next patient in clinical workflow"
            actions={(
              <Link
                to="/doctor/appointments"
                className="inline-flex items-center gap-1 rounded-xl bg-indigo-50 text-indigo-700 px-3 py-1.5 text-xs font-extrabold hover:bg-indigo-100 transition"
              >
                Queue
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              </Link>
            )}
          />
          <CardBody>
            {todayQuery.isLoading ? (
              <div className="space-y-3 p-4 bg-slate-50 rounded-2xl animate-pulse">
                <div className="h-4 w-24 bg-slate-200 rounded" />
                <div className="h-6 w-48 bg-slate-200 rounded" />
              </div>
            ) : nextUp ? (
              <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-500/5 via-violet-500/5 to-transparent p-5">
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-indigo-600">
                  <UserCheck className="h-4 w-4 text-indigo-600 animate-pulse shrink-0" />
                  <span>Next Patient Up</span>
                </div>
                <div className="mt-2 text-xl font-extrabold text-slate-900 truncate">{nextUp.patientName || "Patient"}</div>
                <div className="mt-1.5 text-xs font-medium text-slate-600">
                  {nextUp.date ? `${String(nextUp.date)} • ` : ""}
                  {nextUp.timeSlot?.startTime ? String(nextUp.timeSlot.startTime) : ""}
                  {nextUp.meetingLink ? " • Online Video" : " • In-person"}
                </div>
                <div className="mt-5 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => navigate("/doctor/appointments")}
                    className="flex-1 rounded-xl bg-indigo-600 text-white font-extrabold text-xs py-2.5 px-4 shadow-md shadow-indigo-500/25 hover:bg-indigo-700 transition text-center"
                  >
                    Open Queue
                  </button>
                  <button
                    type="button"
                    disabled={!nextUp.patientId}
                    onClick={() => nextUp.patientId && navigate(`/doctor/patient/${encodeURIComponent(String(nextUp.patientId))}`)}
                    className="flex-1 rounded-xl bg-white border border-slate-200 text-slate-700 font-extrabold text-xs py-2.5 px-4 hover:bg-slate-50 transition text-center disabled:opacity-50"
                  >
                    Open Patient
                  </button>
                </div>
              </div>
            ) : (
              <EmptyState title="Queue Empty" description="No active appointments remaining for today." />
            )}
          </CardBody>
        </Card>

        {/* Recent Patients */}
        <Card className="rounded-3xl shadow-sm">
          <CardHeader
            title="Recent Patients"
            subtitle="Latest accessed clinical charts"
            actions={(
              <Link
                to="/doctor/patients"
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-700 hover:bg-slate-50 transition"
              >
                View all
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              </Link>
            )}
          />
          <CardBody className="space-y-2.5">
            {stats?.recentPatients?.length ? stats.recentPatients.slice(0, 4).map((p) => (
              <Link
                key={p.userId}
                to={`/doctor/patient/${encodeURIComponent(String(p.userId))}`}
                className="flex items-center justify-between p-3 rounded-2xl border border-slate-100 bg-white hover:border-slate-200 hover:shadow-sm transition group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-indigo-600 to-indigo-700 text-sm font-semibold text-white shadow-sm font-bold">
                    {p.name?.[0]?.toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 group-hover:text-indigo-600 transition truncate">{p.name || "Unnamed"}</div>
                    <div className="text-[11px] font-semibold text-slate-500 mt-0.5">{p.email ? "Verified Account" : "Pending Access"}</div>
                  </div>
                </div>
                <div className="rounded-xl p-2 text-slate-400 group-hover:text-indigo-600 transition">
                  <ChevronRight className="w-4 h-4 shrink-0" />
                </div>
              </Link>
            )) : (
              <EmptyState icon={Users} title="No recent patients" description="Accessed patient charts will appear here." />
            )}
          </CardBody>
        </Card>

        {/* Quick Actions */}
        <div className="rounded-3xl bg-gradient-to-br from-violet-700 via-indigo-800 to-slate-900 p-6 text-white shadow-xl shadow-violet-900/20 flex flex-col">
          <div className="mb-6">
            <div className="flex items-center gap-2 mb-2">
              <Zap className="w-4 h-4 text-amber-400 shrink-0" />
              <h3 className="text-base font-black uppercase tracking-wider">Quick Actions</h3>
            </div>
            <p className="text-xs font-medium text-indigo-200/90 leading-relaxed">
              Fast clinical shortcuts to manage your practice.
            </p>
          </div>
          
          <div className="space-y-3 mt-auto">
            <Link to="/doctor/availability" className="flex items-center justify-between rounded-2xl bg-white/10 p-3.5 border border-white/10 hover:bg-white/20 transition group">
              <div>
                <div className="text-sm font-bold">Set Availability</div>
                <div className="text-xs text-indigo-200 mt-0.5">Manage consultation slots</div>
              </div>
              <ChevronRight className="w-4 h-4 text-indigo-300 group-hover:translate-x-0.5 transition shrink-0" />
            </Link>

            <Link to="/doctor/records" className="flex items-center justify-between rounded-2xl bg-white/10 p-3.5 border border-white/10 hover:bg-white/20 transition group">
              <div>
                <div className="text-sm font-bold">View All Records</div>
                <div className="text-xs text-indigo-200 mt-0.5">Search full clinical history</div>
              </div>
              <ChevronRight className="w-4 h-4 text-indigo-300 group-hover:translate-x-0.5 transition shrink-0" />
            </Link>

            <Link to="/doctor/analytics" className="flex items-center justify-between rounded-2xl bg-white/10 p-3.5 border border-white/10 hover:bg-white/20 transition group">
              <div>
                <div className="text-sm font-bold">Revenue Analytics</div>
                <div className="text-xs text-indigo-200 mt-0.5">View practice insights</div>
              </div>
              <ChevronRight className="w-4 h-4 text-indigo-300 group-hover:translate-x-0.5 transition shrink-0" />
            </Link>
          </div>
        </div>

      </div>
    </PageContainer>
  );
}
