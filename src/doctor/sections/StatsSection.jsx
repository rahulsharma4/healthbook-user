import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Users, Calendar, CheckSquare, Clock, FileText, Activity, Zap, ChevronRight, AlertCircle } from "lucide-react";
import { Loader } from "../../components/Loader.jsx";
import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";
import { Card, CardHeader, CardBody } from "../../components/Card.jsx";
import { EmptyState } from "../../components/EmptyState.jsx";
import { fetchDoctorStats } from "../../services/doctorApi.js";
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
  const statsQuery = useQuery({
    queryKey: ["doctorStats"],
    queryFn: fetchDoctorStats,
    refetchInterval: 30000,
  });
  const stats = statsQuery.data;

  if (statsQuery.isLoading) return <div className="py-20 flex justify-center"><Loader label="Loading statistics..." /></div>;

  return (
    <PageContainer className="space-y-5 animate-fade-in">
      <SectionHeader
        eyebrow="Overview"
        title={`${t("stats")} Dashboard`}
        subtitle="Your practice at a glance: patients, appointments, and records."
        actions={(
          <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
            <div className="h-2 w-2 rounded-full bg-emerald-500" />
            <div className="text-xs font-semibold text-emerald-700">System Online</div>
          </div>
        )}
      />

      {statsQuery.error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700 flex items-center gap-3">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {parseApiError(statsQuery.error, "Failed to load statistics")}
        </div>
      ) : null}

      {stats && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <StatTile label="Patients" value={stats.totalPatients} icon={Users} colorClass="bg-indigo-600" />
            <StatTile label="Today" value={stats.todayAppointments} icon={Calendar} colorClass="bg-slate-950" />
            <StatTile label="Completed" value={stats.completedAppointments} icon={CheckSquare} colorClass="bg-emerald-600" />
            <StatTile label="Pending" value={stats.pendingAppointments} icon={Clock} colorClass="bg-amber-500" />
            <StatTile label="Records" value={stats.totalRecordsCreated} icon={FileText} colorClass="bg-slate-700" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
             <Card className="lg:col-span-2">
               <CardHeader
                 title="Recent Patients"
                 subtitle="Latest active records"
                 actions={(
                   <Link
                     to="/doctor/patients"
                     className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 h-10 text-xs font-semibold text-slate-900 hover:bg-slate-50"
                   >
                     View all
                     <ChevronRight className="w-3.5 h-3.5" />
                   </Link>
                 )}
               />
               <CardBody className="grid grid-cols-1 md:grid-cols-2 gap-3">
                 {stats?.recentPatients?.length ? stats.recentPatients.map((p) => (
                   <div key={p.userId} className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-slate-300 hover:shadow-sm transition-all duration-200 bg-white">
                     <div className="flex items-center gap-3 min-w-0">
                       <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-indigo-600 to-indigo-700 text-sm font-semibold text-white">
                         {p.name?.[0]?.toUpperCase()}
                       </div>
                       <div className="min-w-0">
                         <div className="text-sm font-semibold text-slate-900 truncate">{p.name || "Unnamed"}</div>
                         <div className="text-xs text-slate-500 mt-0.5">{p.email ? "Verified" : "Pending"}</div>
                       </div>
                     </div>
                     <Link
                       to={`/doctor/patient/${encodeURIComponent(String(p.userId))}`}
                       className="rounded-xl p-2 text-slate-500 transition-all duration-200 hover:bg-violet-50 hover:text-violet-800"
                     >
                       <ChevronRight className="w-4 h-4" />
                     </Link>
                   </div>
                 )) : (
                   <div className="col-span-full">
                     <EmptyState icon={Users} title="No patients yet" description="When patients share access, you’ll see them here." />
                   </div>
                 )}
               </CardBody>
             </Card>

             {/* Quick Actions */}
             <div className="rounded-xl bg-gradient-to-br from-violet-700 via-indigo-800 to-slate-900 p-5 text-white shadow-lg shadow-violet-900/20">
                <div className="mb-5">
                   <div className="flex items-center gap-2 mb-3">
                      <Zap className="w-4 h-4 text-amber-400" />
                      <h3 className="text-sm font-semibold">Quick Actions</h3>
                   </div>
                   <p className="text-xs hb-premium-muted leading-relaxed">
                      Manage your practice efficiently.
                   </p>
                </div>
                
                <div className="space-y-2">
                   <Link to="/doctor/availability" className="hb-premium-action">
                      <div className="text-sm font-medium">Set Availability</div>
                      <div className="text-xs hb-premium-muted mt-0.5">Manage your schedule</div>
                   </Link>
                   <Link to="/doctor/records" className="hb-premium-action">
                      <div className="text-sm font-medium">View Records</div>
                      <div className="text-xs hb-premium-muted mt-0.5">Access patient files</div>
                   </Link>
                   <Link to="/doctor/analytics" className="hb-premium-action">
                      <div className="text-sm font-medium">Analytics</div>
                      <div className="text-xs hb-premium-muted mt-0.5">View insights</div>
                   </Link>
                </div>
             </div>
          </div>
        </>
      )}
    </PageContainer>
  );
}
