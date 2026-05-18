import { useState, useEffect } from "react";
import { Users, TrendingUp, DollarSign, Calendar, PieChart as PieIcon, BarChart3, ChevronDown, Activity, UserCheck, AlertCircle } from "lucide-react";
import { fetchDoctorAnalytics } from "../../services/doctorAnalyticsApi";
import { Loader } from "../../components/Loader";
import { Card, CardHeader, CardBody } from "../../components/Card.jsx";
import { EmptyState } from "../../components/EmptyState.jsx";
import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";

function StatCard({ title, value, icon, color, trend }) {
  const Icon = icon;
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-all duration-200">
      <div className="flex items-center justify-between mb-3">
        <div className={`p-2.5 rounded-lg ${color} text-white`}>
          <Icon className="w-4 h-4" />
        </div>
        {trend && (
          <div className="text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md">
            +{trend}%
          </div>
        )}
      </div>
      <div>
        <div className="text-xs font-medium text-slate-500">{title}</div>
        <div className="text-xl font-bold text-slate-900 mt-0.5">{value}</div>
      </div>
    </div>
  );
}

function SimpleBarChart({ data = [], xKey, yKey, color }) {
  const max = Math.max(...data.map(d => d[yKey] || 0), 0) || 1;
  return (
    <div className="flex items-end justify-between gap-2 h-44 pt-6">
      {data.map((d, i) => {
        const height = (d[yKey] / max) * 100;
        return (
          <div key={i} className="flex-1 flex flex-col items-center group relative h-full">
            <div 
              className={`w-full rounded-lg transition-all duration-700 ease-out shadow-sm ${color} group-hover:brightness-110`} 
              style={{ height: `${Math.max(8, height)}%` }}
            >
               <div className="absolute -top-10 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[10px] font-semibold px-2.5 py-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition-all duration-200 transform group-hover:translate-y-[-4px] whitespace-nowrap z-10 shadow-lg">
                 {d[yKey]} visits
                 <div className="absolute bottom-[-4px] left-1/2 -translate-x-1/2 w-2 h-2 bg-slate-900 rotate-45" />
               </div>
            </div>
            <div className="mt-2 text-[9px] font-semibold text-slate-400 uppercase tracking-wider w-full text-center group-hover:text-indigo-700 transition-colors duration-300">
              {d[xKey]?.split("-")?.[2] || d[xKey]}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function AnalyticsSection() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [days, setDays] = useState(14);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetchDoctorAnalytics(days);
        setData(res);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [days]);

  if (loading) return <div className="py-20 flex justify-center"><Loader label="Loading analytics..." /></div>;
  
  // Safe defaults and guards
  const totals = data?.totals || { totalPatients: 0, completedVisits: 0, totalEarnings: 0, consultationFee: 0 };
  const demographics = data?.demographics || { gender: [], ageRange: [] };
  const appointmentsPerDay = data?.appointmentsPerDay || [];

  if (!data) {
    return (
      <PageContainer>
        <EmptyState icon={Users} title="No Analytics Available" description="Analytics will appear after patient visits." />
      </PageContainer>
    );
  }

  return (
    <PageContainer className="space-y-5 animate-fade-in">
      <SectionHeader
        eyebrow="Analytics"
        title="Practice Insights"
        subtitle="Trends over time: appointments, demographics, and earnings."
        actions={(
          <div className="relative">
            <select 
              value={days} 
              onChange={e => setDays(Number(e.target.value))}
              className="bg-white border border-slate-200 text-sm font-semibold pl-3 pr-9 h-10 rounded-xl outline-none hover:border-violet-500 transition-all duration-200 appearance-none cursor-pointer"
            >
              <option value={7}>Last 7 Days</option>
              <option value={14}>Last 14 Days</option>
              <option value={30}>Last 30 Days</option>
            </select>
            <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
          </div>
        )}
      />

      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard title="Total Patients" value={totals.totalPatients} icon={Users} color="bg-indigo-600" trend="12" />
        <StatCard title="Completed Visits" value={totals.completedVisits} icon={TrendingUp} color="bg-slate-900" trend="8" />
        <StatCard title="Gross Earnings" value={`₹${totals.totalEarnings}`} icon={DollarSign} color="bg-indigo-500" trend="15" />
        <StatCard title="Consultation Fee" value={`₹${totals.consultationFee}`} icon={Activity} color="bg-indigo-500" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Appointments Timeline"
            subtitle="Daily appointment distribution"
            actions={(
              <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-100">
                <BarChart3 className="w-5 h-5" />
              </div>
            )}
          />
          <CardBody>
            <div className="bg-slate-50/50 rounded-2xl p-5 border border-slate-100">
              <SimpleBarChart 
                data={appointmentsPerDay} 
                xKey="date" 
                yKey="count" 
                color="bg-[linear-gradient(to_top,#1c7ed6,#339af0)] shadow-sm shadow-blue-100" 
              />
            </div>
          </CardBody>
        </Card>

        {/* Demographics Section */}
        <div className="hb-premium-panel rounded-xl p-5 text-white space-y-5 relative overflow-hidden group transition-all duration-300 hover:shadow-xl hover:shadow-violet-900/25">
            <div className="absolute -bottom-16 -left-16 w-48 h-48 bg-indigo-500/10 rounded-full blur-[60px] group-hover:scale-110 transition-transform duration-1000" />
            
            <div className="relative">
              <div className="flex items-center gap-3 mb-5">
                 <div className="p-2.5 rounded-xl bg-white/10 text-white shadow-lg shadow-indigo-950/20">
                    <PieIcon className="w-5 h-5" />
                 </div>
                 <h3 className="text-sm font-semibold">Demographics</h3>
              </div>
              
              <div className="space-y-4">
                {(demographics.gender || []).map(g => {
                  const percentage = totals.totalPatients > 0 ? Math.round((g.count / totals.totalPatients) * 100) : 0;
                  const color = g._id === 'male' ? 'bg-indigo-300' : g._id === 'female' ? 'bg-fuchsia-300' : 'bg-slate-500';
                  return (
                    <div key={g._id} className="space-y-2">
                      <div className="flex justify-between items-center text-xs font-medium">
                        <span className="flex items-center gap-2 capitalize">
                          <div className={`w-2.5 h-2.5 rounded-full ${color}`} />
                          {g._id || 'Other'}
                        </span>
                        <span className="text-white font-semibold">{percentage}%</span>
                      </div>
                      <div className="h-2 w-full bg-white/10 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full ${color} transition-all duration-700 ease-out`} style={{ width: `${percentage}%` }} />
                      </div>
                    </div>
                  );
                })}
                {(!demographics.gender || demographics.gender.length === 0) && (
                   <div className="hb-premium-action text-center">
                     <div className="text-xs hb-premium-muted">No demographic data</div>
                   </div>
                )}
              </div>
            </div>

            {/* Age Range */}
            <div className="pt-4 border-t border-white/10 space-y-4 relative">
               <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold hb-premium-muted">Age Ranges</h4>
                  <UserCheck className="w-4 h-4 text-white/30" />
               </div>
               <div className="flex gap-2 items-end h-28">
                  {(demographics.ageRange || []).map((a, i) => {
                    const maxCount = Math.max(...demographics.ageRange.map(x => x.count || 0), 0) || 1;
                    const h = (a.count / maxCount) * 100;
                    return (
                      <div key={i} className="flex-1 flex flex-col items-center gap-2 group/bar relative">
                         <div className="w-full bg-indigo-500/10 rounded-lg transition-all duration-500 group-hover/bar:bg-indigo-500 group-hover/bar:shadow-md relative min-h-[10%]" style={{ height: `${h}%` }}>
                            <div className="absolute top-[-8px] left-1/2 -translate-x-1/2 translate-y-[-100%] opacity-0 group-hover/bar:opacity-100 transition-all duration-200 z-20">
                               <div className="bg-white text-slate-900 text-[10px] font-semibold px-2.5 py-1 rounded-lg shadow-lg whitespace-nowrap">{a.count}</div>
                            </div>
                         </div>
                         <span className="text-[10px] font-medium hb-premium-subtle group-hover/bar:opacity-100 transition-all duration-300">{a._id === 'Unknown' ? '?' : a._id + '+'}</span>
                      </div>
                    )
                  })}
               </div>
            </div>
        </div>
      </div>
    </PageContainer>
  );
}
