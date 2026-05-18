import { useEffect, useState } from "react";
import { DateTime } from "luxon";
import { Loader } from "../../components/Loader.jsx";
import { Button } from "../../components/Button.jsx";
import { TextInput } from "../../components/TextInput.jsx";
import { Modal } from "../../components/Modal.jsx";
import { fetchDoctorAvailability, upsertMyAvailability } from "../../services/doctorApi.js";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";
import { Clock, Calendar, Zap, Trash2, Plus, AlertCircle, Globe, ChevronRight, ShieldAlert } from "lucide-react";
import { Card, CardHeader, CardBody } from "../../components/Card.jsx";
import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";

export function AvailabilitySection() {
  const [availability, setAvailability] = useState(null);
  const [state, setState] = useState({ loading: true, saving: false, error: "", ok: "" });
  const [editingOverride, setEditingOverride] = useState(null);
  const [showOverrideModal, setShowOverrideModal] = useState(false);
  const [showGeneratorModal, setShowGeneratorModal] = useState(false);
  const [genForm, setGenForm] = useState({ start: "09:00", end: "17:00", interval: "30" });

  useEffect(() => {
    const load = async () => {
      setState(s => ({ ...s, loading: true, error: "" }));
      try {
        const a = await fetchDoctorAvailability("me");
        setAvailability(a || { timezone: "Asia/Kolkata", availableDays: ["mon", "tue", "wed", "thu", "fri"], slots: [], dateOverrides: [] });
      } catch (e) {
        setState(s => ({ ...s, error: parseApiError(e, "Failed to load availability") }));
      } finally {
        setState(s => ({ ...s, loading: false }));
      }
    };
    load();
  }, []);

  const save = async () => {
    setState(s => ({ ...s, saving: true, error: "", ok: "" }));
    try {
      const payload = { ...availability, timezone: "Asia/Kolkata" };
      const updated = await upsertMyAvailability(payload);
      setAvailability(updated);
      setState(s => ({ ...s, saving: false, ok: "Schedule saved!" }));
      setTimeout(() => setState(s => ({ ...s, ok: "" })), 3000);
    } catch (e) {
      setState(s => ({ ...s, saving: false, error: parseApiError(e, "Save failed") }));
    }
  };

  if (state.loading) return <div className="py-20 flex justify-center"><Loader label="Loading schedule..." /></div>;

  return (
    <PageContainer className="space-y-5 animate-fade-in">
      <SectionHeader
        eyebrow="Availability"
        title="Manage Your Schedule"
        subtitle="Set weekly slots and date-specific overrides. Timezone is locked to IST."
        actions={(
          <Button
            onClick={save}
            disabled={state.saving}
            loading={state.saving}
            size="md"
            fullWidth={false}
          >
            Save Changes
          </Button>
        )}
      />

       {state.error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">{state.error}</div>}
       {state.ok && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">{state.ok}</div>}

       <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
             {/* Timezone */}
             <Card>
                <CardBody>
                <div className="flex items-center gap-3 mb-3">
                   <div className="rounded-lg bg-violet-50 p-2 text-violet-700">
                      <Globe className="w-4 h-4" />
                   </div>
                   <div>
                      <h4 className="text-xs font-medium text-slate-500 uppercase tracking-wide">Timezone</h4>
                      <div className="text-sm font-semibold text-slate-900">Asia / Kolkata (IST)</div>
                   </div>
                </div>
                
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                   <div className="flex items-center gap-3">
                      <ShieldAlert className="w-5 h-5 text-indigo-700" />
                      <span className="text-xs font-semibold text-slate-700">Timezone is locked to IST</span>
                   </div>
                   <div className="text-xs font-medium text-slate-400">UTC +05:30</div>
                </div>
                </CardBody>
             </Card>

             {/* Weekly Schedule */}
             <Card>
                <CardHeader
                  title="Weekly Schedule"
                  subtitle="Set your recurring availability"
                  actions={(
                    <button 
                      onClick={() => setShowGeneratorModal(true)}
                      className="h-10 px-4 rounded-xl bg-slate-900 text-white hover:bg-indigo-600 transition-all duration-200 shadow-sm flex items-center gap-2 text-xs font-semibold"
                    >
                      <Zap className="w-4 h-4 text-amber-400" />
                      Auto Generate
                    </button>
                  )}
                />
                <CardBody>
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-5 gap-3">
                   <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100">
                         <Clock className="w-5 h-5" />
                      </div>
                      <div>
                         <h4 className="text-sm font-semibold text-slate-900">Weekly Schedule</h4>
                         <p className="text-xs text-slate-500 mt-0.5">Set your recurring availability</p>
                      </div>
                   </div>
                </div>

                <div className="space-y-5">
                   {/* Day picker */}
                   <div className="flex flex-wrap gap-2">
                      {["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map(day => {
                        const isActive = availability?.availableDays?.includes(day);
                        return (
                          <button
                            key={day}
                            onClick={() => {
                              const curr = availability?.availableDays || [];
                              const next = isActive ? curr.filter(d => d !== day) : [...curr, day];
                              setAvailability({ ...availability, availableDays: next });
                            }}
                            className={`h-12 flex-1 min-w-[60px] rounded-lg text-xs font-semibold uppercase tracking-wide transition-all duration-300 border ${
                              isActive 
                                ? "bg-indigo-600 border-indigo-600 text-white shadow-md" 
                                : "bg-white border-slate-200 text-slate-400 hover:border-indigo-300 hover:text-indigo-700"
                            }`}
                          >
                            {day}
                          </button>
                        )
                      })}
                   </div>

                   {/* Time slots */}
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {availability?.slots?.map((s, i) => (
                        <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 hover:border-indigo-300 hover:bg-white transition-all duration-300 group">
                           <div className="flex-1 flex items-center justify-between gap-2">
                              <input 
                                type="time" 
                                value={s.startTime} 
                                onChange={e => {
                                  const next = [...availability.slots];
                                  next[i].startTime = e.target.value;
                                  setAvailability({...availability, slots: next});
                                }} 
                                className="bg-transparent border-none p-0 w-24 text-sm font-semibold text-slate-900 focus:text-indigo-700 transition-colors duration-300 outline-none cursor-pointer" 
                              />
                              <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-indigo-600 transition-colors duration-300" />
                              <input 
                                type="time" 
                                value={s.endTime} 
                                onChange={e => {
                                  const next = [...availability.slots];
                                  next[i].endTime = e.target.value;
                                  setAvailability({...availability, slots: next});
                                }} 
                                className="bg-transparent border-none p-0 w-24 text-sm font-semibold text-right text-slate-900 focus:text-indigo-700 transition-colors duration-300 outline-none cursor-pointer" 
                              />
                           </div>
                           <button onClick={() => setAvailability({...availability, slots: availability.slots.filter((_, idx) => idx !== i)})} className="p-2 rounded-lg text-slate-300 hover:text-rose-600 hover:bg-rose-50 transition-all duration-300">
                              <Trash2 className="w-4 h-4" />
                           </button>
                        </div>
                      ))}
                      <button 
                        onClick={() => setAvailability({...availability, slots: [...(availability?.slots || []), {startTime: "09:00", endTime: "10:00"}]})}
                        className="h-14 flex items-center justify-center rounded-xl border-2 border-dashed border-slate-200 text-slate-400 hover:text-indigo-700 hover:border-indigo-400 transition-all duration-300 text-xs font-semibold group"
                      >
                         <Plus className="w-4 h-4 mr-2 group-hover:rotate-90 transition-transform duration-300" /> Add Slot
                      </button>
                   </div>
                </div>
                </CardBody>
             </Card>
          </div>

          <div className="space-y-5">
             {/* Date Overrides */}
             <div className="hb-premium-panel rounded-xl p-5 text-white relative overflow-hidden group">
                <div className="flex items-center gap-3 mb-4 pb-3 border-b border-white/10 relative z-10">
                   <div className="p-2 rounded-lg bg-indigo-600 text-white shadow-lg">
                      <Calendar className="w-5 h-5" />
                   </div>
                   <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-white">Date Overrides</h4>
                      <p className="text-xs hb-premium-muted mt-0.5">Special schedule exceptions</p>
                   </div>
                </div>

                <div className="space-y-3 relative z-10">
                   {availability?.dateOverrides?.map((ov, i) => (
                      <div key={i} className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/5 hover:bg-white/10 hover:border-white/15 transition-all duration-300 group/item">
                         <div>
                            <div className="text-sm font-semibold text-white">{ov.date}</div>
                            <div className={`text-[10px] font-semibold uppercase tracking-wide mt-1 inline-block px-2 py-0.5 rounded-md ${ov.isOff ? 'bg-rose-600/80' : 'bg-indigo-600/80'}`}>
                               {ov.isOff ? 'Closed' : 'Custom Hours'}
                            </div>
                         </div>
                         <div className="flex gap-2 opacity-30 group-hover/item:opacity-100 transition-all duration-300">
                            <Plus className="w-4 h-4 cursor-pointer hover:text-emerald-400 transition-colors" onClick={() => { setEditingOverride({...ov}); setShowOverrideModal(true); }} />
                            <Trash2 className="w-4 h-4 cursor-pointer hover:text-rose-400 transition-colors" onClick={() => setAvailability({...availability, dateOverrides: availability.dateOverrides.filter((_, idx) => idx !== i)})} />
                         </div>
                      </div>
                   ))}
                   <button 
                     onClick={() => {
                        const today = DateTime.now().toISODate();
                        setEditingOverride({ date: today, slots: [], isOff: false });
                        setShowOverrideModal(true);
                     }}
                     className="hb-premium-btn"
                   >
                      Add Override
                   </button>
                </div>
             </div>

             {/* Info Card */}
             <div className="p-5 rounded-xl bg-white border border-slate-200 flex flex-col gap-3 shadow-sm">
                <div className="p-2 rounded-lg bg-slate-100 text-slate-700 w-fit">
                   <AlertCircle className="w-5 h-5" />
                </div>
                <div className="space-y-1.5">
                   <p className="text-xs font-medium text-slate-400 uppercase tracking-wide">Important</p>
                   <p className="text-sm font-semibold text-slate-700 leading-relaxed">
                      Keep your schedule accurate so patients can find and book appointments easily.
                   </p>
                </div>
             </div>
          </div>
       </div>

       {/* Overrides Modal */}
       <Modal 
         isOpen={showOverrideModal} 
         onClose={() => setShowOverrideModal(false)}
         title="Date Override"
         footer={(
            <div className="flex gap-3 w-full">
               <button onClick={() => setShowOverrideModal(false)} className="flex-1 py-2.5 rounded-lg bg-slate-100 text-slate-500 text-sm font-semibold hover:bg-slate-200 transition-all duration-300">Cancel</button>
               <button onClick={() => {
                  const curr = availability.dateOverrides || [];
                  const idx = curr.findIndex(o => o.date === editingOverride.date);
                  let next;
                  if (idx > -1) {
                    next = [...curr];
                    next[idx] = editingOverride;
                  } else {
                    next = [...curr, editingOverride];
                  }
                  setAvailability({...availability, dateOverrides: next});
                  setShowOverrideModal(false);
               }} className="flex-1 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-indigo-600 transition-all duration-300 shadow-sm">Save Override</button>
            </div>
         )}
       >
         <div className="space-y-5 py-4">
            <TextInput label="Date" type="date" value={editingOverride?.date || ""} onChange={e => setEditingOverride({...editingOverride, date: e.target.value})} />
            
            <label className="flex items-center gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer hover:border-indigo-400 hover:bg-white transition-all duration-300 group">
               <input 
                 type="checkbox" 
                 checked={editingOverride?.isOff || false} 
                 onChange={e => setEditingOverride({...editingOverride, isOff: e.target.checked})}
                 className="w-5 h-5 rounded text-indigo-600 border-slate-300 cursor-pointer"
               />
               <div>
                  <div className="text-sm font-semibold text-slate-900">Mark as Closed</div>
                  <div className="text-xs text-slate-500 mt-0.5">No appointments will be available on this date.</div>
               </div>
            </label>

            {!editingOverride?.isOff && (
               <div className="space-y-3">
                  <div className="flex items-center justify-between">
                     <h4 className="text-xs font-medium text-slate-500 uppercase tracking-wide">Custom Slots</h4>
                     <button onClick={() => setEditingOverride({...editingOverride, slots: [...editingOverride.slots, {startTime: "09:00", endTime: "10:00"}]})} className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 transition-colors">+ Add Slot</button>
                  </div>
                  <div className="space-y-2">
                     {editingOverride?.slots?.map((s, i) => (
                        <div key={i} className="flex items-center gap-3 bg-white p-3 rounded-xl border border-slate-200 hover:border-indigo-300 transition-all duration-300">
                           <input type="time" value={s.startTime} onChange={e => {
                              const next = [...editingOverride.slots];
                              next[i].startTime = e.target.value;
                              setEditingOverride({...editingOverride, slots: next});
                           }} className="flex-1 bg-slate-50 border-none rounded-lg px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:bg-white transition-all duration-300" />
                           <input type="time" value={s.endTime} onChange={e => {
                              const next = [...editingOverride.slots];
                              next[i].endTime = e.target.value;
                              setEditingOverride({...editingOverride, slots: next});
                           }} className="flex-1 bg-slate-50 border-none rounded-lg px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:bg-white transition-all duration-300" />
                           <button onClick={() => setEditingOverride({...editingOverride, slots: editingOverride.slots.filter((_, idx) => idx !== i)})} className="p-2 rounded-lg text-slate-300 hover:text-rose-600 hover:bg-rose-50 transition-all duration-300">
                              <Trash2 className="w-4 h-4" />
                           </button>
                        </div>
                     ))}
                  </div>
               </div>
            )}
         </div>
       </Modal>

       {/* Generator Modal */}
       <Modal 
         isOpen={showGeneratorModal} 
         onClose={() => setShowGeneratorModal(false)}
         title="Auto Generate Slots"
         footer={(
            <div className="flex gap-3 w-full">
               <button onClick={() => setShowGeneratorModal(false)} className="flex-1 py-2.5 rounded-lg bg-slate-100 text-slate-500 text-sm font-semibold hover:bg-slate-200 transition-all duration-300">Cancel</button>
               <button onClick={() => {
                  const slots = [];
                  const interval = Number(genForm.interval) || 30;
                  let curr = DateTime.fromFormat(genForm.start, "HH:mm");
                  const end = DateTime.fromFormat(genForm.end, "HH:mm");
                  while (curr.plus({ minutes: interval }) <= end) {
                     slots.push({ startTime: curr.toFormat("HH:mm"), endTime: curr.plus({ minutes: interval }).toFormat("HH:mm") });
                     curr = curr.plus({ minutes: interval });
                  }
                  setAvailability({...availability, slots});
                  setShowGeneratorModal(false);
               }} className="flex-1 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-indigo-600 transition-all duration-300 shadow-sm">Generate</button>
            </div>
         )}
       >
         <div className="space-y-5 py-4">
            <div className="grid grid-cols-2 gap-4">
               <TextInput label="Start Time" type="time" value={genForm.start} onChange={e => setGenForm({...genForm, start: e.target.value})} />
               <TextInput label="End Time" type="time" value={genForm.end} onChange={e => setGenForm({...genForm, end: e.target.value})} />
            </div>
            <TextInput label="Slot Duration (Minutes)" type="number" value={genForm.interval} onChange={e => setGenForm({...genForm, interval: e.target.value})} />
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex gap-3">
               <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
               <div className="space-y-1">
                  <p className="text-xs font-semibold text-amber-800">Warning</p>
                  <p className="text-xs text-amber-700 leading-relaxed">
                     This will replace all existing slots. Date overrides will not be affected.
                  </p>
               </div>
            </div>
         </div>
       </Modal>
    </PageContainer>
  );
}
