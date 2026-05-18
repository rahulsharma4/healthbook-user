import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { Loader } from "../../components/Loader.jsx";
import { Button } from "../../components/Button.jsx";
import { TextInput } from "../../components/TextInput.jsx";
import { useDebouncedValue } from "../../utils/useDebouncedValue.js";
import {
  fetchDoctorPatientFullHistory,
  fetchDoctorPatientRecords,
  searchPatientsForDoctor,
  fetchDoctorPatientCityFacets,
  redeemShareToken,
  fetchRecordVersions,
} from "../../services/doctorApi.js";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";
import { Search, MapPin, MessageSquare, History, FileText, ChevronRight, Zap, Filter, ShieldCheck, UserCheck } from "lucide-react";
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

export function PatientsSection({ onMessage }) {
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");
  const [cities, setCities] = useState([]);
  const [results, setResults] = useState([]);
  const [searchState, setSearchState] = useState({ loading: false, error: "" });

  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [patientHistoryMode, setPatientHistoryMode] = useState("mine"); 
  const [patientRecords, setPatientRecords] = useState([]);
  const [patientsState, setPatientsState] = useState({ loading: false, error: "" });
  const [recordsNextCursor, setRecordsNextCursor] = useState(null);
  const [recordsHasMore, setRecordsHasMore] = useState(false);
  const [loadingMoreRecords, setLoadingMoreRecords] = useState(false);

  // Redeem share token
  const [redeemTokenInput, setRedeemTokenInput] = useState("");
  const [redeemState, setRedeemState] = useState({ submitting: false, error: "", ok: "", patientId: "" });

  const [versionsModal, setVersionsModal] = useState({ open: false, loading: false, error: "", versions: [] });

  const debouncedQuery = useDebouncedValue(query, 300);

  const runSearch = async () => {
    const q = debouncedQuery.trim();
    if (!q) {
      setResults([]);
      return;
    }
    setSearchState({ loading: true, error: "" });
    try {
      const items = await searchPatientsForDoctor({ search: q, city, limit: 10 });
      setResults(Array.isArray(items) ? items : []);
      setSearchState({ loading: false, error: "" });
    } catch (e) {
      setResults([]);
      setSearchState({ loading: false, error: parseApiError(e, "Search failed") });
    }
  };

  useEffect(() => {
    void runSearch();
  }, [debouncedQuery, city]);

  useEffect(() => {
    let alive = true;
    fetchDoctorPatientCityFacets().then((data) => {
      if (alive) setCities(data || []);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const runPatientSearch = async (mode = patientHistoryMode, pid = selectedPatientId) => {
    const patientId = String(pid || "");
    if (!patientId) return;

    setPatientsState({ loading: true, error: "" });
    try {
      const res =
        mode === "full"
          ? await fetchDoctorPatientFullHistory(patientId, { limit: 10 })
          : await fetchDoctorPatientRecords(patientId, { limit: 10 });
      setPatientRecords(res.records ?? []);
      setRecordsNextCursor(res.nextCursor ?? null);
      setRecordsHasMore(Boolean(res.hasMore));
      setPatientsState({ loading: false, error: "" });
    } catch (e) {
      setPatientsState({ loading: false, error: parseApiError(e) });
      setPatientRecords([]);
      setRecordsNextCursor(null);
      setRecordsHasMore(false);
    }
  };

  const loadMorePatientRecords = async () => {
    const patientId = String(selectedPatientId || "");
    if (!patientId || !recordsNextCursor || loadingMoreRecords || patientsState.loading) return;
    setLoadingMoreRecords(true);
    try {
      const res =
        patientHistoryMode === "full"
          ? await fetchDoctorPatientFullHistory(patientId, { cursor: recordsNextCursor, limit: 10 })
          : await fetchDoctorPatientRecords(patientId, { cursor: recordsNextCursor, limit: 10 });
      setPatientRecords((prev) => [...prev, ...(res.records ?? [])]);
      setRecordsNextCursor(res.nextCursor ?? null);
      setRecordsHasMore(Boolean(res.hasMore));
    } catch (e) {
      setPatientsState({ loading: false, error: parseApiError(e) });
    } finally {
      setLoadingMoreRecords(false);
    }
  };

  useEffect(() => {
    if (!selectedPatientId) return;
    void runPatientSearch(patientHistoryMode, selectedPatientId);
  }, [selectedPatientId, patientHistoryMode]);

  const submitRedeemToken = async (e) => {
    e.preventDefault();
    const raw = redeemTokenInput.trim();
    if (!raw) {
      setRedeemState((s) => ({ ...s, error: "Paste the token from your patient.", ok: "", patientId: "" }));
      return;
    }
    setRedeemState({ submitting: true, error: "", ok: "", patientId: "" });
    try {
      const grant = await redeemShareToken(raw);
      const pid = grant?.patient != null ? String(grant.patient) : "";
      setRedeemTokenInput("");
      setRedeemState({
        submitting: false,
        error: "",
        ok: "Token redeemed successfully!",
        patientId: pid,
      });
      if (pid) {
        setSelectedPatientId(pid);
        void runPatientSearch(patientHistoryMode, pid);
      }
    } catch (err) {
      setRedeemState({ submitting: false, error: parseApiError(err), ok: "", patientId: "" });
    }
  };

  const openVersions = async (r) => {
    setVersionsModal({ open: true, loading: true, error: "", versions: [] });
    try {
      const res = await fetchRecordVersions(r.id);
      setVersionsModal({ open: true, loading: false, error: "", versions: res.versions ?? [] });
    } catch (err) {
      setVersionsModal({ open: true, loading: false, error: parseApiError(err), versions: [] });
    }
  };

  return (
    <PageContainer className="space-y-5 animate-fade-in">
      <SectionHeader
        eyebrow="Patients"
        title="Patient Directory"
        subtitle="Search patients, redeem access tokens, and review record history."
      />

       <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-1 space-y-5">
             {/* Filters */}
             <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center gap-2 mb-4">
                   <Filter className="h-4 w-4 text-violet-600" />
                   <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Filters</h3>
                </div>
                
                <div className="space-y-3">
                   <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-700">City</label>
                      <select 
                        value={city} 
                        onChange={e => setCity(e.target.value)} 
                        className="w-full h-10 bg-slate-50 border border-slate-200 focus:border-violet-500 focus:bg-white rounded-lg px-3 text-sm text-slate-800 outline-none transition-all duration-300"
                      >
                         <option value="">All Cities</option>
                         {cities.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                   </div>
                </div>
             </div>

             {/* Redeem Token */}
             <div className="hb-premium-panel rounded-xl p-5 text-white space-y-4">
                <div>
                   <h3 className="text-xs font-semibold uppercase tracking-wide mb-1 text-white">Redeem Token</h3>
                   <p className="text-xs hb-premium-muted leading-relaxed">Enter an access token shared by a patient.</p>
                </div>
                <form onSubmit={submitRedeemToken} className="space-y-3">
                   <input 
                    type="text" 
                    placeholder="Paste token here..." 
                    value={redeemTokenInput}
                    onChange={e => setRedeemTokenInput(e.target.value)}
                    className="hb-premium-input text-sm"
                   />
                   <button 
                     type="submit" 
                     className="hb-premium-btn"
                   >
                      {redeemState.submitting ? 'Processing...' : 'Redeem Access'}
                   </button>
                </form>
                {redeemState.ok && <p className="text-xs text-emerald-400 bg-emerald-500/10 p-3 rounded-lg border border-emerald-500/20">{redeemState.ok}</p>}
                {redeemState.error && <p className="text-xs text-rose-400 bg-rose-500/10 p-3 rounded-lg border border-rose-500/20">{redeemState.error}</p>}
             </div>
          </div>

          <div className="lg:col-span-2 space-y-5">
             {/* Search Results */}
             <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm min-h-[400px] flex flex-col">
                <div className="flex items-center justify-between mb-4">
                   <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Search Results</h3>
                   <div className="text-xs font-medium text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-md">{results.length} found</div>
                </div>

                <div className="mb-4">
                  <label className="text-xs font-medium text-slate-700 block mb-1.5">Search</label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search by name, email, or ID..."
                      className="w-full h-10 rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400 transition-all"
                    />
                    {searchState.loading ? (
                      <div className="absolute right-3 top-1/2 -translate-y-1/2">
                        <Loader size="sm" />
                      </div>
                    ) : null}
                  </div>
                  {searchState.error ? (
                    <div className="mt-2 text-xs text-rose-600">{searchState.error}</div>
                  ) : null}
                </div>

                <div className="flex-1 space-y-2">
                   {results.map((p) => {
                      const pid = String(p.userId ?? p._id ?? p.id ?? "");
                      const isActive = selectedPatientId === pid;
                      return (
                        <button
                          key={pid}
                          onClick={() => setSelectedPatientId(pid)}
                          className={`w-full flex items-center justify-between p-3 rounded-xl border transition-all duration-300 group ${
                            isActive 
                              ? 'bg-slate-900 border-slate-900 text-white shadow-lg' 
                              : 'bg-white border-slate-200 hover:border-indigo-300 hover:shadow-md'
                          }`}
                        >
                          <div className="flex items-center gap-3 text-left">
                             <div className={`h-10 w-10 rounded-lg flex items-center justify-center font-semibold text-sm transition-all duration-300 ${isActive ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500 group-hover:bg-indigo-600 group-hover:text-white'}`}>
                                {p.name?.[0]?.toUpperCase()}
                             </div>
                             <div>
                                <div className={`text-sm font-semibold ${isActive ? 'text-white' : 'text-slate-900'}`}>{p.name}</div>
                                <div className={`text-xs mt-0.5 ${isActive ? 'text-white/40' : 'text-slate-400'}`}>{p.email}</div>
                             </div>
                          </div>
                          <ChevronRight className={`w-4 h-4 transition-all duration-300 ${isActive ? 'translate-x-1 text-indigo-300' : 'text-slate-300 group-hover:text-indigo-700'}`} />
                        </button>
                      );
                   })}
                   {!searchState.loading && query && results.length === 0 && (
                      <div className="py-16 text-center border-2 border-dashed border-slate-100 rounded-xl">
                         <Search className="w-10 h-10 text-slate-200 mx-auto mb-3" />
                         <p className="text-sm text-slate-400">No patients found</p>
                      </div>
                   )}
                   {searchState.loading && <div className="py-16 flex justify-center"><Loader label="Searching..." /></div>}
                </div>
             </div>
          </div>
       </div>

       {/* Detailed Records Section */}
       {selectedPatientId && (
          <div className="animate-fade-in pt-4 space-y-5">
             <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-200 gap-4">
                <div className="space-y-2">
                   <h3 className="text-xs font-semibold text-indigo-700 uppercase tracking-wide">Patient Records</h3>
                   <div className="flex items-center gap-4">
                      <button 
                        onClick={() => setPatientHistoryMode("mine")} 
                        className={`text-xs font-semibold transition-all duration-300 relative pb-1 ${patientHistoryMode === 'mine' ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'}`}
                      >
                         My Records
                         {patientHistoryMode === 'mine' && <div className="absolute -bottom-0.5 left-0 w-full h-0.5 bg-indigo-600 rounded-full" />}
                      </button>
                      <button 
                        onClick={() => setPatientHistoryMode("full")} 
                        className={`text-xs font-semibold transition-all duration-300 relative pb-1 ${patientHistoryMode === 'full' ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'}`}
                      >
                         Full History
                         {patientHistoryMode === 'full' && <div className="absolute -bottom-0.5 left-0 w-full h-0.5 bg-indigo-600 rounded-full" />}
                      </button>
                   </div>
                </div>
                <Link to={`/doctor/patient/${selectedPatientId}`} className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-indigo-600 transition-all duration-300 shadow-sm flex items-center gap-2 group">
                   View Full Profile
                   <ChevronRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
                </Link>
             </div>

             <div className="space-y-4">
                {patientsState.loading ? <div className="py-16 flex justify-center"><Loader label="Loading records..." /></div> : (
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {patientRecords.map((r) => (
                        <div key={r.id} className="bg-white rounded-xl p-5 border border-slate-200 group hover:border-indigo-300 hover:shadow-md transition-all duration-300">
                           <div className="flex justify-between items-start mb-3">
                              <div className="p-2 rounded-lg bg-slate-100 text-slate-600 group-hover:bg-indigo-600 group-hover:text-white transition-all duration-300">
                                 <FileText className="w-5 h-5" />
                              </div>
                              <div className="text-right">
                                 <div className="text-[10px] font-medium text-slate-400 uppercase tracking-wide">{formatDateTime(r.createdAt)}</div>
                                 <div className="mt-0.5 text-xs font-semibold text-indigo-700 max-w-[180px] truncate">{r.doctorName}</div>
                              </div>
                           </div>
                           
                           <h4 className="text-base font-bold text-slate-900 leading-snug mb-1 group-hover:text-indigo-800 transition-colors duration-300">{r.diagnosis || "No diagnosis"}</h4>
                           <p className="text-xs text-slate-400 leading-relaxed mb-4">{r.hospitalName || "—"}</p>

                           <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                              <button 
                                onClick={() => onMessage?.({ userId: r.patient, name: r.patientName || "Patient" })}
                                className="flex-1 h-9 rounded-lg bg-slate-900 text-white text-[10px] font-semibold uppercase tracking-wide hover:bg-indigo-600 transition-all duration-300 flex items-center justify-center gap-2"
                              >
                                 <MessageSquare className="w-3.5 h-3.5" /> Message
                              </button>
                              <button 
                                onClick={() => openVersions(r)}
                                className="h-9 px-3 rounded-lg bg-white border border-slate-200 text-slate-500 text-[10px] font-semibold hover:border-slate-900 hover:text-slate-900 transition-all duration-300 flex items-center justify-center gap-2"
                              >
                                 <History className="w-3.5 h-3.5" /> v{r.version || "1"}
                              </button>
                              <Link 
                                to={`/doctor/patient/${r.patient}?edit=${r.id}`}
                                className="h-9 w-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-sm hover:bg-indigo-700 hover:scale-105 transition-all duration-300"
                              >
                                 <ChevronRight className="w-4 h-4" />
                              </Link>
                           </div>
                        </div>
                      ))}
                   </div>
                )}
                
                {!patientsState.loading && patientRecords.length === 0 && (
                   <div className="py-16 bg-white rounded-xl border-2 border-dashed border-slate-200 flex flex-col items-center justify-center text-center">
                       <FileText className="w-10 h-10 text-slate-200 mb-3" />
                       <p className="text-sm text-slate-400">No records found</p>
                   </div>
                )}

                {recordsHasMore && (
                   <div className="flex justify-center pt-4">
                      <button onClick={loadMorePatientRecords} disabled={loadingMoreRecords} className="px-6 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-indigo-600 transition-all duration-300 shadow-sm disabled:opacity-50">
                         {loadingMoreRecords ? "Loading..." : "Load More Records"}
                      </button>
                   </div>
                )}
             </div>
          </div>
       )}

       {/* Versions Modal */}
       {versionsModal.open ? createPortal(
         <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 sm:p-6 overflow-hidden animate-fade-in">
            <div className="absolute inset-0" onClick={() => setVersionsModal(s => ({...s, open: false}))} />
            <div className="relative w-full max-w-lg bg-white rounded-3xl border border-slate-200 shadow-2xl flex flex-col max-h-[90vh] min-h-0 overflow-hidden">
               <div className="flex items-start justify-between p-6 border-b border-slate-100 bg-white z-10 shrink-0">
                  <div>
                    <h3 className="text-xs font-semibold text-indigo-700 uppercase tracking-wide">Version History</h3>
                    <p className="text-lg font-bold text-slate-900 mt-0.5">Record Versions</p>
                  </div>
                  <button onClick={() => setVersionsModal(s => ({...s, open: false}))} className="p-2 rounded-lg bg-slate-50 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all duration-300">
                     <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
                  </button>
               </div>
               
               <div className="flex-1 min-h-0 p-6 overflow-y-auto overscroll-contain sidebar-scroll bg-slate-50/50">
                  {versionsModal.loading ? <div className="py-10 flex justify-center"><Loader label="Loading versions..." /></div> : (
                     <div className="space-y-3 pr-1">
                        {versionsModal.versions.map((v) => (
                           <div key={v.id} className="flex items-center justify-between p-4 rounded-2xl bg-white border border-slate-200 hover:border-indigo-300 shadow-sm transition-all duration-300 group">
                              <div className="flex items-center gap-3">
                                 <div className="h-10 w-10 rounded-xl bg-slate-900 text-white shadow-sm flex items-center justify-center font-semibold text-sm group-hover:bg-indigo-600 transition-all duration-300">v{v.version}</div>
                                 <div>
                                    <div className="text-sm font-semibold text-slate-900">Version {v.version}</div>
                                    <div className="text-[10px] text-slate-500 mt-0.5">{new Date(v.createdAt).toLocaleString()}</div>
                                 </div>
                              </div>
                              <button className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-indigo-600 transition-all duration-300 shadow-sm">View</button>
                           </div>
                        ))}
                        {versionsModal.versions.length === 0 && <p className="text-center py-10 text-sm text-slate-500">No version history available</p>}
                     </div>
                  )}
               </div>
            </div>
         </div>,
         document.body
       ) : null}
    </PageContainer>
  );
}
