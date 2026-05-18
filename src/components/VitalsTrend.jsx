import { useMemo } from "react";

function Sparkline({ data, color = "#6366f1", height = 30 }) {
  const points = useMemo(() => {
    if (!data || data.length === 0) return "";
    
    // If only one data point, render a horizontal line
    if (data.length === 1) {
      return `0,${height/2} 100,${height/2}`;
    }

    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    const width = 100;
    
    return data.map((val, i) => {
      const x = (i / (data.length - 1)) * width;
      const y = height - ((val - min) / range) * height;
      return `${x},${y}`;
    }).join(" ");
  }, [data, height]);

  if (!points) return null;

  return (
    <svg viewBox={`0 0 100 ${height}`} className="w-full h-8 overflow-visible" preserveAspectRatio="none">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
        className="opacity-80"
      />
    </svg>
  );
}

export function VitalsTrend({ records }) {
  const validRecords = useMemo(() => {
    return (records ?? [])
      .filter(r => r.vitals && typeof r.vitals === "object")
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  }, [records]);

  const trends = useMemo(() => {
    const data = { bpSystolic: [], bpDiastolic: [], sugar: [], pulse: [], temp: [], spo2: [] };
    validRecords.forEach(r => {
      const v = r.vitals;
      if (v.bpSystolic) data.bpSystolic.push(v.bpSystolic);
      if (v.bpDiastolic) data.bpDiastolic.push(v.bpDiastolic);
      if (v.sugarMgDl) data.sugar.push(v.sugarMgDl);
      if (v.pulseBpm) data.pulse.push(v.pulseBpm);
      if (v.temperatureC) data.temp.push(v.temperatureC);
      if (v.spo2Percent) data.spo2.push(v.spo2Percent);
    });
    return data;
  }, [validRecords]);

  if (validRecords.length === 0) return null;

  const last = validRecords[validRecords.length - 1].vitals;

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
      <TrendCard 
        title="BP (Sys/Dia)" 
        value={last.bpSystolic ? `${last.bpSystolic}/${last.bpDiastolic}` : "--"} 
        data={trends.bpSystolic} 
        color="#f43f5e" 
      />
      <TrendCard 
        title="Sugar" 
        unit="mg/dL"
        value={last.sugarMgDl || "--"} 
        data={trends.sugar} 
        color="#f59e0b" 
      />
      <TrendCard 
        title="Pulse" 
        unit="BPM"
        value={last.pulseBpm || "--"} 
        data={trends.pulse} 
        color="#ec4899" 
      />
      <TrendCard 
        title="Temp" 
        unit="°C"
        value={last.temperatureC || "--"} 
        data={trends.temp} 
        color="#06b6d4" 
      />
      <TrendCard 
        title="SpO2" 
        unit="%"
        value={last.spo2Percent || "--"} 
        data={trends.spo2} 
        color="#10b981" 
      />
      <TrendCard 
        title="Last Visit" 
        value={new Date(validRecords[validRecords.length-1].createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} 
        isDate 
      />
    </div>
  );
}

function TrendCard({ title, value, unit, data, color, isDate }) {
  return (
    <div className="flex flex-col p-4 bg-white rounded-2xl border border-slate-100 shadow-sm transition-all hover:border-indigo-100">
      <div className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">{title}</div>
      <div className="flex items-baseline gap-1">
        <div className="text-sm font-black text-slate-800">{value}</div>
        {unit && value !== "--" && <span className="text-[9px] font-bold text-slate-400">{unit}</span>}
      </div>
      {!isDate && (
        <div className="mt-3">
          {data && data.length > 0 ? (
            <Sparkline data={data} color={color} />
          ) : (
            <div className="h-4 flex items-center">
               <div className="w-full h-[1px] bg-slate-100 italic text-[8px] text-slate-300">No history</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
