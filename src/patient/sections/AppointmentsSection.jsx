import { useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DateTime } from "luxon";
import { useLocation, useNavigate } from "react-router-dom";
import { useToast } from "../../components/ToastProvider.jsx";
import { useLanguage } from "../../context/LanguageContext.jsx";
import { Loader } from "../../components/Loader.jsx";
import { Button } from "../../components/Button.jsx";
import { StatusPill } from "../../components/StatusPill.jsx";
import { TextInput } from "../../components/TextInput.jsx";
import { Card, CardHeader, CardBody } from "../../components/Card.jsx";
import { EmptyState } from "../../components/EmptyState.jsx";
import { LastSynced } from "../../components/LastSynced.jsx";
import { Skeleton } from "../../components/Skeleton.jsx";
import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";
import { PaymentSimulatorModal } from "../../components/PaymentSimulatorModal.jsx";
import {
  bookAppointment,
  cancelAppointment,
  checkInAppointment,
  confirmAppointmentPayment,
  createAppointmentCheckout,
  fetchDoctorAvailability,
  fetchMyMedicineAdherenceStats,
  fetchMyMedicineReminders,
  fetchMyAppointments,
  rescheduleAppointment,
  searchDoctors,
  snoozeMedicineReminder,
  subscribePush,
  setMedicineReminderAction,
  unsubscribePush,
} from "../../services/patientApi.js";
import { fetchMyDependents } from "../../services/dependentApi.js";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";
import { buildAppointmentIcs, downloadIcs } from "../../utils/ics.js";
import { AlertCircle, Loader2 } from "lucide-react";
import { filterAndRank } from "../../utils/searchRank.js";

function formatDateTime(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return String(iso || "-");
  }
}

/** Backend often populates `doctor` as `{ _id, name }`; slots API needs the raw user id string. */
function normalizeDoctorUserId(raw) {
  if (raw == null || raw === "") return "";
  if (typeof raw === "object") {
    const id = raw._id ?? raw.id;
    return id != null ? String(id).trim() : "";
  }
  return String(raw).trim();
}

function selectedDoctorFromAppointment(a) {
  const id = normalizeDoctorUserId(a?.doctor);
  const name =
    (typeof a?.doctor === "object" && a?.doctor?.name ? String(a.doctor.name) : "") ||
    String(a?.doctorName || "").trim();
  return id ? { id, userId: id, name } : null;
}

function formatSlotLabel(slot) {
  const start = String(slot?.startTime ?? slot?.start ?? "");
  const end = String(slot?.endTime ?? slot?.end ?? "");
  const startDt = DateTime.fromFormat(start, "HH:mm");
  const endDt = DateTime.fromFormat(end, "HH:mm");
  if (!startDt.isValid) return start || "-";
  if (!endDt.isValid) return startDt.toFormat("hh:mm a");
  return `${startDt.toFormat("hh:mm a")}–${endDt.toFormat("hh:mm a")}`;
}

function slotsForSelectedDate(availability, bookDate) {
  if (!availability) return [];
  const overrides = Array.isArray(availability.dateOverrides) ? availability.dateOverrides : [];
  const o = overrides.find((x) => String(x?.date || "") === String(bookDate)) || null;
  if (o) {
    if (o.isOff) return [];
    return Array.isArray(o.slots) ? o.slots : [];
  }
  return Array.isArray(availability.slots) ? availability.slots : [];
}

function formatHistoryEntry(h) {
  const at = h?.at ? new Date(h.at).toLocaleString() : "-";
  const from = String(h?.fromStatus || "").trim() || "—";
  const to = String(h?.toStatus || "").trim() || "—";
  const byRole = String(h?.byRole || "").trim();
  const reason = String(h?.reason || "").trim();
  return { at, from, to, byRole, reason };
}

function appointmentModeLabel(a) {
  const vt = String(a?.visitType || "").trim();
  if (vt === "in_person") return "In‑person";
  if (vt === "online") return "Online";
  return a?.meetingLink ? "Online" : "In‑person";
}

function apptFeeLabel(a) {
  const raw = a?.consultationFee ?? a?.fee ?? a?.doctorFee ?? a?.amount ?? null;
  const n = Number(raw ?? 0);
  if (!n) return "—";
  return `₹${n}`;
}

function latestStatusPreview(a) {
  const hist = Array.isArray(a?.statusHistory) ? a.statusHistory : [];
  if (!hist.length) return null;
  const latest = hist.slice().sort((x, y) => new Date(y?.at || 0).getTime() - new Date(x?.at || 0).getTime())[0];
  const at = latest?.at ? formatDateTime(latest.at) : "";
  const to = String(latest?.toStatus || "").trim();
  if (!to) return null;
  return { at, to, by: String(latest?.byRole || "").trim(), reason: String(latest?.reason || "").trim() };
}

function appointmentIcsEnd(startIso) {
  const d = new Date(startIso);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(d.getTime() + 30 * 60 * 1000);
}

function Stepper({ step = 1 }) {
  const steps = [
    { id: 1, label: "Doctor" },
    { id: 2, label: "Slot" },
    { id: 3, label: "Pre‑visit" },
    { id: 4, label: "Confirm" },
  ];
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="text-[11px] font-black uppercase tracking-widest text-slate-500">
          Step {step}/4
        </div>
        <div className="text-[11px] text-slate-400 font-semibold">
          {steps.find((s) => s.id === step)?.label || ""}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2">
        {steps.map((s) => {
          const active = step === s.id;
          const done = step > s.id;
          return (
            <div key={s.id} className="min-w-0">
              <div
                className={[
                  "h-2 w-full rounded-full border",
                  done ? "bg-hb-success border-hb-success-border" :
                  active ? "border-slate-200 bg-gradient-to-r from-violet-600 via-indigo-600 to-indigo-700" :
                  "bg-slate-100 border-slate-200",
                ].join(" ")}
              />
              <div className={["mt-2 text-[10px] font-bold uppercase tracking-wider truncate", done || active ? "text-slate-700" : "text-slate-400"].join(" ")}>
                {s.label}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AppointmentsSection({ onMessage }) {
  const qc = useQueryClient();
  const { push: pushToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const doctorSearchReqRef = useRef(0);
  
  // State
  const [cancellingId, setCancellingId] = useState("");
  const [checkingInId, setCheckingInId] = useState("");
  const [pushState, setPushState] = useState({ enabling: false, enabled: false, error: "" });
  const [remindersState, setRemindersState] = useState({ loading: false, error: "", items: [] });
  const [adherenceState, setAdherenceState] = useState({ loading: false, error: "", days: 7, totals: null, adherencePercent: 0, daily: [], byMedicine: [] });
  const [reschedulingAppt, setReschedulingAppt] = useState(null);
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [doctorSearch, setDoctorSearch] = useState("");
  const [doctorResults, setDoctorResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [availability, setAvailability] = useState(null);
  const [availabilityError, setAvailabilityError] = useState("");
  const [loadingAvailability, setLoadingAvailability] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [pendingPrefillSlot, setPendingPrefillSlot] = useState(null); // { startTime, endTime }
  const [bookDate, setBookDate] = useState(DateTime.now().toISODate());
  const [notes, setNotes] = useState("");
  const [booking, setBooking] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentCheckout, setPaymentCheckout] = useState(null);
  const [paymentPendingApptId, setPaymentPendingApptId] = useState("");
  const [bookStep, setBookStep] = useState(1); // 1 doctor, 2 slot, 3 pre-visit, 4 confirm
  const [visitMode, setVisitMode] = useState("online"); // ui-only for now
  const [bookingFor, setBookingFor] = useState({ subjectType: "self", dependentId: "" });
  const [preVisit, setPreVisit] = useState({
    symptoms: "",
    duration: "",
    vitals: "",
    allergies: "",
    currentMeds: "",
  });

  const vapidPublicKey = String(import.meta?.env?.VITE_VAPID_PUBLIC_KEY || "").trim();

  function urlBase64ToUint8Array(base64String) {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    const rawData = atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
    return outputArray;
  }

  // Queries
  const appointmentsQuery = useInfiniteQuery({
    queryKey: ["myAppointments"],
    initialPageParam: null,
    queryFn: ({ pageParam }) => fetchMyAppointments({ cursor: pageParam || undefined }),
    getNextPageParam: (last) => last.hasMore && last.nextCursor ? last.nextCursor : undefined,
  });

  const appointments = useMemo(
    () => (appointmentsQuery.data?.pages ?? []).flatMap((p) => p.items ?? []),
    [appointmentsQuery.data]
  );

  const dependentsQuery = useQuery({
    queryKey: ["dependents"],
    queryFn: () => fetchMyDependents(),
  });
  const dependents = useMemo(() => (Array.isArray(dependentsQuery.data) ? dependentsQuery.data : []), [dependentsQuery.data]);
  const bookingForLabel = useMemo(() => {
    if (bookingFor.subjectType !== "dependent") return "Self";
    const d = dependents.find((x) => String(x?.id || "") === String(bookingFor.dependentId || ""));
    return d?.fullName ? String(d.fullName) : "Dependent";
  }, [bookingFor.subjectType, bookingFor.dependentId, dependents]);

  // Deep-link support: /patient/appointments?reschedule=<appointmentId>
  useEffect(() => {
    const sp = new URLSearchParams(String(location?.search || ""));
    const targetId = String(sp.get("reschedule") || "").trim();
    if (!targetId) return;
    if (!appointments.length) return;
    const a = appointments.find((x) => String(x?.id || "") === targetId) || null;
    if (!a) return;

    setReschedulingAppt(a);
    setBookingFor({
      subjectType: String(a?.subjectType || "self") === "dependent" ? "dependent" : "self",
      dependentId: String(a?.dependentId || ""),
    });
    const selDoc = selectedDoctorFromAppointment(a);
    if (selDoc) setSelectedDoctor(selDoc);
    setDoctorResults([]);
    setDoctorSearch("");
    setBookStep(2);

    const el = document.getElementById("booking-area");
    if (el) {
      const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - 24);
      window.scrollTo({ top, behavior: "smooth" });
    }
  }, [location?.search, appointments]);

  const loadReminders = async () => {
    setRemindersState((s) => ({ ...s, loading: true, error: "" }));
    try {
      const items = await fetchMyMedicineReminders({ limit: 30 });
      setRemindersState({ loading: false, error: "", items: Array.isArray(items) ? items : [] });
    } catch (e) {
      setRemindersState({ loading: false, error: parseApiError(e, "Failed to load reminders"), items: [] });
    }
  };

  const loadAdherence = async (days = 7) => {
    setAdherenceState((s) => ({ ...s, loading: true, error: "", days }));
    try {
      const data = await fetchMyMedicineAdherenceStats({ days });
      setAdherenceState({
        loading: false,
        error: "",
        days: data.days ?? days,
        totals: data.totals ?? null,
        adherencePercent: Number(data.adherencePercent ?? 0),
        daily: Array.isArray(data.daily) ? data.daily : [],
        byMedicine: data.byMedicine ?? [],
      });
    } catch (e) {
      setAdherenceState((s) => ({ ...s, loading: false, error: parseApiError(e, "Failed to load adherence") }));
    }
  };

  useEffect(() => {
    loadReminders();
    loadAdherence(7);
  }, []);

  // Allow other pages to deep-link into booking flow.
  useEffect(() => {
    const pre = location?.state?.preselectedDoctor || null;
    if (!pre) return;

    const preDate = String(location?.state?.preselectedBookDate || "").trim();
    const preSlot = location?.state?.preselectedSlot || null;

    setReschedulingAppt(null);
    setSelectedDoctor(pre);
    setDoctorResults([]);
    setDoctorSearch("");
    if (preDate) setBookDate(preDate);
    setPendingPrefillSlot(preSlot && typeof preSlot === "object" ? preSlot : null);
    setBookStep(2);

    const el = document.getElementById("booking-area");
    if (el) {
      const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - 24);
      window.scrollTo({ top, behavior: "smooth" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [location?.state]);

  // Actions
  const handleDocSearch = async (val) => {
    setDoctorSearch(val);
    if (val.trim().length < 2) {
      setDoctorResults([]);
      return;
    }
    setSearching(true);
    try {
      const reqId = (doctorSearchReqRef.current += 1);
      const res = await searchDoctors({ search: val, limit: 20 });
      if (reqId !== doctorSearchReqRef.current) return;
      const list = Array.isArray(res) ? res : [];
      const ranked = filterAndRank(
        list,
        val,
        (d) => [
          d?.name,
          d?.user?.name,
          d?.specialization,
          d?.hospitalName,
          d?.city,
          d?.email,
          d?.userId,
          d?.id,
        ],
        { limit: 8 }
      );
      setDoctorResults(ranked);
    } finally {
      setSearching(false);
    }
  };

  const loadSlots = async (docId, date) => {
    if (!docId) return;
    setLoadingAvailability(true);
    setAvailabilityError("");
    try {
      const a = await fetchDoctorAvailability(docId);
      // Filter slots for the selected date if backend doesn't (assuming it returns all)
      setAvailability(a);

      // Apply slot prefill only after availability is loaded, otherwise it may get cleared.
      if (pendingPrefillSlot) {
        const desiredStart = String(pendingPrefillSlot?.startTime ?? pendingPrefillSlot?.start ?? "");
        const desiredEnd = String(pendingPrefillSlot?.endTime ?? pendingPrefillSlot?.end ?? "");
        const allowed = slotsForSelectedDate(a, date);
        const match =
          allowed.find((s) => String(s?.startTime ?? s?.start ?? "") === desiredStart && String(s?.endTime ?? s?.end ?? "") === desiredEnd) ||
          null;
        if (match) setSelectedSlot(match);
        setPendingPrefillSlot(null);
      }
    } catch (e) {
      setAvailability(null);
      setAvailabilityError(parseApiError(e, "Failed to load slots"));
    } finally {
      setLoadingAvailability(false);
    }
  };

  useEffect(() => {
    if (!selectedDoctor) return;
    const docId =
      normalizeDoctorUserId(selectedDoctor.userId) || normalizeDoctorUserId(selectedDoctor.id);
    if (docId) void loadSlots(docId, bookDate);
  }, [selectedDoctor, bookDate]);

  // If date/doctor changes, clear previously selected slot if it no longer exists.
  useEffect(() => {
    if (!selectedSlot) return;
    const allowed = slotsForSelectedDate(availability, bookDate);
    const start = String(selectedSlot?.startTime ?? selectedSlot?.start ?? "");
    const end = String(selectedSlot?.endTime ?? selectedSlot?.end ?? "");
    const stillOk = allowed.some((s) => String(s.startTime) === start && String(s.endTime) === end);
    if (!stillOk) setSelectedSlot(null);
  }, [availability, bookDate, selectedSlot]);

  const onBook = async () => {
    if (!selectedSlot) return;

    setBooking(true);
    try {
      const timeSlot = {
        start: selectedSlot.start ?? selectedSlot.startTime,
        end: selectedSlot.end ?? selectedSlot.endTime,
      };
      const preVisitLines = [
        preVisit.symptoms ? `Symptoms: ${preVisit.symptoms}` : "",
        preVisit.duration ? `Duration: ${preVisit.duration}` : "",
        preVisit.vitals ? `Vitals: ${preVisit.vitals}` : "",
        preVisit.allergies ? `Allergies: ${preVisit.allergies}` : "",
        preVisit.currentMeds ? `Current meds: ${preVisit.currentMeds}` : "",
        visitMode ? `Mode: ${visitMode}` : "",
      ].filter(Boolean);

      const mergedNotes = [
        notes.trim(),
        preVisitLines.length ? `--- Pre-visit ---\n${preVisitLines.join("\n")}` : "",
      ].filter(Boolean).join("\n\n") || undefined;

      if (reschedulingAppt) {
        await rescheduleAppointment(reschedulingAppt.id, {
          date: bookDate,
          timeSlot,
          visitType: visitMode === "in_person" ? "in_person" : "online",
          ...(bookingFor?.subjectType ? { subjectType: bookingFor.subjectType } : {}),
          ...(bookingFor?.subjectType === "dependent" && bookingFor?.dependentId ? { dependentId: bookingFor.dependentId } : {}),
          notes: mergedNotes
        });
        pushToast({ tone: "success", title: t("apptSuccessTitle"), message: t("apptRescheduledMsg") });
      } else {
        const appt = await bookAppointment({
          doctorId:
            normalizeDoctorUserId(selectedDoctor.userId) || normalizeDoctorUserId(selectedDoctor.id),
          date: bookDate,
          timeSlot,
          visitType: visitMode === "in_person" ? "in_person" : "online",
          ...(bookingFor?.subjectType ? { subjectType: bookingFor.subjectType } : {}),
          ...(bookingFor?.subjectType === "dependent" && bookingFor?.dependentId ? { dependentId: bookingFor.dependentId } : {}),
          notes: mergedNotes
        });
        try {
          const apptId = String(appt?.id || appt?._id || appt || "");
          const checkout = await createAppointmentCheckout(apptId);
          setPaymentCheckout(checkout);
          setPaymentPendingApptId(apptId);
          setPaymentModalOpen(true);
        } catch {
          pushToast({ tone: "success", title: t("apptSuccessTitle"), message: t("apptBookedMsg") });
        }
      }
      setSelectedDoctor(null);
      setReschedulingAppt(null);
      setSelectedSlot(null);
      setNotes("");
      setBookStep(1);
      setVisitMode("online");
      setBookingFor({ subjectType: "self", dependentId: "" });
      setPreVisit({ symptoms: "", duration: "", vitals: "", allergies: "", currentMeds: "" });
      qc.invalidateQueries({ queryKey: ["myAppointments"] });
    } catch (e) {
      pushToast({ tone: "error", title: "Failed", message: parseApiError(e) });
    } finally {
      setBooking(false);
    }
  };

  const onConfirmPayment = async ({ paymentOrderId } = {}) => {
    if (!paymentPendingApptId) return;
    try {
      await confirmAppointmentPayment(paymentPendingApptId, { paymentOrderId });
      pushToast({ tone: "success", title: "Payment successful", message: t("apptBookedMsg") });
      setPaymentModalOpen(false);
      setPaymentCheckout(null);
      setPaymentPendingApptId("");
      setSelectedDoctor(null);
      setReschedulingAppt(null);
      setSelectedSlot(null);
      setNotes("");
      setBookStep(1);
      setVisitMode("online");
      setBookingFor({ subjectType: "self", dependentId: "" });
      setPreVisit({ symptoms: "", duration: "", vitals: "", allergies: "", currentMeds: "" });
      qc.invalidateQueries({ queryKey: ["myAppointments"] });
    } catch (e) {
      pushToast({ tone: "error", title: "Payment failed", message: parseApiError(e) });
    }
  };

  const onCancel = async (id) => {
    if (!window.confirm(t("apptCancelConfirm"))) return;
    setCancellingId(id);
    try {
      await cancelAppointment(id);
      pushToast({ tone: "success", title: t("apptCancelledTitle"), message: t("apptCancelledMsg") });
      qc.invalidateQueries({ queryKey: ["myAppointments"] });
    } catch (e) {
      pushToast({ tone: "error", title: "Error", message: parseApiError(e) });
    } finally {
      setCancellingId("");
    }
  };

  const onCheckIn = async (id) => {
    setCheckingInId(id);
    try {
      await checkInAppointment(id);
      pushToast({ tone: "success", title: "Checked-in", message: "You are checked-in. Please wait for your turn." });
      qc.invalidateQueries({ queryKey: ["myAppointments"] });
    } catch (e) {
      pushToast({ tone: "error", title: "Error", message: parseApiError(e) });
    } finally {
      setCheckingInId("");
    }
  };

  const onAddToCalendar = (a) => {
    try {
      const start = a?.slotStart;
      const end = a?.slotEnd || appointmentIcsEnd(a?.slotStart);
      const title = `Appointment with Dr. ${a?.doctorName || "Doctor"}`;
      const description = [
        a?.meetingLink ? `Join: ${a.meetingLink}` : "",
        a?.notes ? `Notes: ${a.notes}` : "",
        `Status: ${a?.status || ""}`,
      ].filter(Boolean).join("\n");
      const ics = buildAppointmentIcs({
        uid: `healthbook-${a?.id || Date.now()}@healthbook`,
        start,
        end,
        title,
        description,
        url: a?.meetingLink || "",
        location: a?.meetingLink ? "Online" : "",
      });
      const dateStr = (() => {
        const d = new Date(start);
        if (Number.isNaN(d.getTime())) return "appointment";
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      })();
      downloadIcs(`healthbook-${dateStr}.ics`, ics);
    } catch (e) {
      pushToast({ tone: "error", title: "Error", message: "Could not generate calendar file." });
    }
  };

  const ensurePushEnabled = async () => {
    if (!("Notification" in window) || !("serviceWorker" in navigator)) {
      setPushState({ enabling: false, enabled: false, error: "Push notifications are not supported in this browser." });
      return;
    }
    setPushState({ enabling: true, enabled: false, error: "" });
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") throw new Error("Permission denied");
      if (!vapidPublicKey) throw new Error("Missing VITE_VAPID_PUBLIC_KEY");

      const reg = await navigator.serviceWorker.register("/sw.js");

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        // Minimal subscription; backend VAPID keys are required for actual delivery in production.
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      await subscribePush(sub.toJSON());
      setPushState({ enabling: false, enabled: true, error: "" });
      pushToast({ tone: "success", title: "Enabled", message: "Medicine reminders enabled." });
    } catch (e) {
      setPushState({ enabling: false, enabled: false, error: "Failed to enable reminders." });
      pushToast({ tone: "error", title: "Error", message: parseApiError(e, "Failed to enable reminders") });
    }
  };

  const disablePush = async () => {
    if (!("serviceWorker" in navigator)) return;
    setPushState((s) => ({ ...s, enabling: true, error: "" }));
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        await unsubscribePush(sub.endpoint);
        await sub.unsubscribe();
      }
      setPushState({ enabling: false, enabled: false, error: "" });
      pushToast({ tone: "success", title: "Disabled", message: "Reminders disabled." });
    } catch (e) {
      setPushState((s) => ({ ...s, enabling: false, error: parseApiError(e, "Failed") }));
    }
  };

  const actOnReminder = async (id, action) => {
    try {
      await setMedicineReminderAction(id, action);
      pushToast({ tone: "success", title: "Saved", message: `Marked as ${action}` });
      loadReminders();
    } catch (e) {
      pushToast({ tone: "error", title: "Error", message: parseApiError(e) });
    }
  };

  const snoozeReminder = async (id, minutes) => {
    try {
      await snoozeMedicineReminder(id, minutes);
      pushToast({ tone: "success", title: "Snoozed", message: `Snoozed for ${minutes} minutes` });
      loadReminders();
    } catch (e) {
      pushToast({ tone: "error", title: "Error", message: parseApiError(e) });
    }
  };

  const apptsListRefreshing = appointmentsQuery.isFetching && !appointmentsQuery.isLoading;
  const remindersRefreshing = remindersState.loading;

  return (
    <PageContainer className="space-y-6 animate-fade-in">
      <SectionHeader
        eyebrow={t("apptEyebrow")}
        title={t("apptHeaderTitle")}
        subtitle={t("apptHeaderSubtitle")}
        actions={(
          <Button
            variant="secondary"
            size="md"
            fullWidth={false}
            loading={pushState.enabling}
            onClick={pushState.enabled ? disablePush : ensurePushEnabled}
          >
            {pushState.enabled ? t("apptDisableReminders") : t("apptEnableReminders")}
          </Button>
        )}
      />
      {pushState.error ? (
        <div className="rounded-xl border border-hb-danger-border bg-hb-danger-subtle p-3 text-sm font-medium text-hb-danger">{pushState.error}</div>
      ) : null}

      {/* Medicine reminders (Taken/Skipped) */}
      <Card className="rounded-3xl">
        <CardHeader
          title="Reminders"
          subtitle="Times are currently evaluated in IST (Asia/Kolkata)."
          actions={(
            <Button
              variant="secondary"
              size="md"
              fullWidth={false}
              onClick={() => void loadReminders()}
              disabled={remindersState.loading}
              leftIcon={remindersRefreshing ? <Loader2 className="h-4 w-4 animate-spin text-indigo-600" aria-hidden /> : null}
            >
              Refresh
            </Button>
          )}
        />
        <CardBody>

        {/* Adherence dashboard */}
        <div className="mt-4 rounded-2xl border border-slate-100 bg-white px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm font-bold text-slate-900">Adherence</div>
            <div className="flex gap-2">
              {[7, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => loadAdherence(d)}
                  className={`h-8 px-3 rounded-lg text-[11px] font-bold border transition-all ${
                    adherenceState.days === d ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                  disabled={adherenceState.loading}
                >
                  {d}d
                </button>
              ))}
            </div>
          </div>

          {adherenceState.error ? (
            <div className="mt-3 rounded-xl border border-hb-danger-border bg-hb-danger-subtle p-3 text-sm font-medium text-hb-danger">{adherenceState.error}</div>
          ) : null}

          {adherenceState.totals ? (
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Total", v: adherenceState.totals.total },
                { label: "Taken", v: adherenceState.totals.taken },
                { label: "Skipped", v: adherenceState.totals.skipped },
                { label: "Missed", v: adherenceState.totals.missed },
              ].map((x) => (
                <div key={x.label} className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
                  <div className="text-[11px] text-slate-500 font-bold uppercase">{x.label}</div>
                  <div className="text-lg font-extrabold text-slate-900">{x.v ?? 0}</div>
                </div>
              ))}
            </div>
          ) : null}

          {adherenceState.totals ? (
            <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 flex items-center justify-between">
              <div className="text-[11px] font-bold text-slate-500 uppercase">Adherence %</div>
              <div className="text-sm font-extrabold text-slate-900">{adherenceState.adherencePercent}%</div>
            </div>
          ) : null}

          {(adherenceState.daily || []).length ? (
            <div className="mt-4">
              <div className="text-[11px] font-bold text-slate-500 uppercase">Daily trend</div>
              <div className="mt-2 space-y-2">
                {(adherenceState.daily || []).slice(-30).map((d) => {
                  const total = Number(d.total || 0);
                  const taken = Number(d.taken || 0);
                  const skipped = Number(d.skipped || 0);
                  const missed = Number(d.missed || 0);
                  const pending = Number(d.pending || 0);
                  const pct = total ? Math.round(((taken + skipped) / total) * 100) : 0;
                  return (
                    <div key={d.dateKey} className="rounded-xl border border-slate-100 bg-white px-3 py-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="text-xs font-bold text-slate-700">{d.dateKey}</div>
                        <div className="text-[11px] font-extrabold text-slate-900">{pct}%</div>
                      </div>
                      <div className="mt-2 h-2 w-full rounded-full bg-slate-100 overflow-hidden flex">
                        <div className="bg-hb-success" style={{ width: `${total ? (taken / total) * 100 : 0}%` }} />
                        <div className="bg-violet-500" style={{ width: `${total ? (skipped / total) * 100 : 0}%` }} />
                        <div className="bg-hb-danger" style={{ width: `${total ? (missed / total) * 100 : 0}%` }} />
                        <div className="bg-hb-warning" style={{ width: `${total ? (pending / total) * 100 : 0}%` }} />
                      </div>
                      <div className="mt-2 text-[11px] text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
                        <span><span className="font-bold text-hb-success">Taken</span> {taken}</span>
                        <span><span className="font-bold text-violet-600">Skipped</span> {skipped}</span>
                        <span><span className="font-bold text-hb-danger">Missed</span> {missed}</span>
                        <span><span className="font-bold text-hb-warning">Pending</span> {pending}</span>
                        <span><span className="font-bold text-slate-700">Total</span> {total}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {(adherenceState.byMedicine || []).length ? (
            <div className="mt-4 space-y-2">
              <div className="text-[11px] font-bold text-slate-500 uppercase">By medicine</div>
              {(adherenceState.byMedicine || []).slice(0, 10).map((m) => (
                <div key={m.medicineName} className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">{m.medicineName}</div>
                    <div className="text-[11px] text-slate-500">
                      Taken {m.taken} • Skipped {m.skipped} • Missed {m.missed} • Pending {m.pending}
                    </div>
                  </div>
                  <div className="text-xs font-bold text-slate-700">{m.total}</div>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {remindersState.error ? (
          <div className="mt-3 rounded-xl border border-hb-danger-border bg-hb-danger-subtle p-3 text-sm font-medium text-hb-danger">{remindersState.error}</div>
        ) : null}

        <div className="mt-4 space-y-2">
          {(remindersState.items || []).map((r) => (
            <div
              key={r.id}
              className="rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 flex items-center justify-between gap-3 transition-colors hover:bg-white hover:border-slate-200 active:scale-[0.995]"
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 truncate">{r.medicineName}</div>
                <div className="text-[11px] text-slate-500">
                  {r.timeKey ? String(r.timeKey).toUpperCase() : ""} • {r.deliverAt ? formatDateTime(r.deliverAt) : "-"}
                </div>
                {r.patientAction ? (
                  <div className="text-[11px] text-slate-600 mt-1">
                    Status: <span className="font-bold">{r.patientAction}</span>
                  </div>
                ) : null}
              </div>
              <div className="flex gap-2 shrink-0">
                <div className="flex gap-2">
                  {[10, 30, 60].map((m) => (
                    <Button
                      key={m}
                      variant="secondary"
                      className="h-8 px-3 text-[11px]"
                      onClick={() => snoozeReminder(r.id, m)}
                      disabled={Boolean(r.patientAction)}
                    >
                      Snooze {m}m
                    </Button>
                  ))}
                </div>
                <Button
                  variant="secondary"
                  className="h-8 px-3 text-[11px]"
                  onClick={() => actOnReminder(r.id, "taken")}
                  disabled={Boolean(r.patientAction)}
                >
                  Taken
                </Button>
                <Button
                  variant="outline"
                  className="h-8 px-3 text-[11px]"
                  onClick={() => actOnReminder(r.id, "skipped")}
                  disabled={Boolean(r.patientAction)}
                >
                  Skipped
                </Button>
              </div>
            </div>
          ))}
          {!remindersState.loading && (remindersState.items || []).length === 0 ? (
            <div className="text-sm text-slate-500">No reminders yet.</div>
          ) : null}
        </div>
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Appointments List */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              My Appointments
              <span className="text-xs font-normal text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                {appointments.length}
              </span>
            </h2>
            <LastSynced at={appointmentsQuery.dataUpdatedAt} />
            <Button
              variant="ghost"
              size="md"
              fullWidth={false}
              disabled={appointmentsQuery.isLoading}
              leftIcon={apptsListRefreshing ? <Loader2 className="h-4 w-4 animate-spin text-indigo-600" aria-hidden /> : null}
              onClick={() => void appointmentsQuery.refetch()}
            >
              Refresh
            </Button>
          </div>

          <div className="space-y-3">
          {appointmentsQuery.error ? (
            <EmptyState
              variant="error"
              icon={AlertCircle}
              title="Couldn't load appointments"
              description={parseApiError(appointmentsQuery.error, "Failed to load appointments")}
              action={<Button onClick={() => void appointmentsQuery.refetch()}>Retry</Button>}
            />
          ) : null}
          {!appointmentsQuery.error && appointmentsQuery.isLoading ? (
            <>
              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-11 w-11 rounded-2xl" />
                  <div className="flex-1">
                    <Skeleton className="h-4 w-56" />
                    <Skeleton className="mt-2 h-3 w-40" />
                  </div>
                  <Skeleton className="h-7 w-24 rounded-full" />
                </div>
                <Skeleton className="h-20 w-full rounded-2xl" />
                <div className="flex flex-wrap gap-2">
                  <Skeleton className="h-9 w-28 rounded-xl" />
                  <Skeleton className="h-9 w-28 rounded-xl" />
                  <Skeleton className="h-9 w-28 rounded-xl" />
                </div>
              </div>
              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-4 opacity-90">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-11 w-11 rounded-2xl" />
                  <div className="flex-1">
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="mt-2 h-3 w-36" />
                  </div>
                  <Skeleton className="h-7 w-20 rounded-full" />
                </div>
                <Skeleton className="h-16 w-full rounded-2xl" />
              </div>
            </>
          ) : null}
            {!appointmentsQuery.error && !appointmentsQuery.isLoading &&
              appointments.map((a) => (
              <div
                key={a.id}
                className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition-[transform,box-shadow] hover:shadow-md active:scale-[0.995]"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 via-indigo-600 to-indigo-700 font-extrabold text-white">
                      {(a?.doctorName || "D").trim().charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="text-sm font-extrabold text-slate-900 truncate">
                          {a.doctorName ? `Dr. ${a.doctorName}` : "Doctor"}
                        </div>
                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[10px] font-black text-slate-700 uppercase tracking-wide">
                          {appointmentModeLabel(a)}
                        </span>
                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[10px] font-black text-slate-700 uppercase tracking-wide">
                          Fee {apptFeeLabel(a)}
                        </span>
                        {String(a?.subjectType || "") === "dependent" && (a?.subjectName || a?.subjectNameSnapshot) ? (
                          <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[10px] font-black text-indigo-800 uppercase tracking-wide">
                            For {String(a?.subjectName || a?.subjectNameSnapshot)}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1 text-xs text-slate-600 font-semibold">
                        {formatDateTime(a.slotStart)}
                      </div>
                      {(() => {
                        const prev = latestStatusPreview(a);
                        if (!prev) return null;
                        return (
                          <div className="mt-2 text-[11px] text-slate-600">
                            Latest: <span className="font-black text-slate-800">{prev.to}</span>
                            {prev.at ? <span className="text-slate-500"> • {prev.at}</span> : null}
                            {prev.reason ? <span className="text-slate-500"> • {prev.reason}</span> : null}
                          </div>
                        );
                      })()}
                    
                    {a.meetingLink ? (
                      <div className="mt-4">
                        <Button
                          variant="secondary"
                          size="md"
                          fullWidth={false}
                          onClick={() => {
                            if (!a.canJoinNow) return;
                            navigate(`/patient/appointments/${encodeURIComponent(String(a.id))}/join`, {
                              state: { from: "/patient/appointments" },
                            });
                          }}
                          disabled={!a.canJoinNow}
                          className={a.canJoinNow ? "bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700 hover:border-indigo-700 focus:ring-indigo-100" : "bg-slate-100 text-slate-500 border-slate-200"}
                        >
                          {a.canJoinNow ? t("apptJoinVideoCall") : t("apptJoinOpensNearTime")}
                        </Button>
                        <div className="mt-2 text-[11px] text-slate-500">
                          Having issues? Run{" "}
                          <button
                            type="button"
                            className="font-bold text-indigo-700 underline underline-offset-2 hover:text-indigo-800"
                            onClick={() => navigate("/patient/telemedicine/test")}
                          >
                            pre-call test
                          </button>{" "}
                          or{" "}
                          <button
                            type="button"
                            className="font-bold text-indigo-700 underline underline-offset-2 hover:text-indigo-800"
                            onClick={() => window.open(a.meetingLink, "_blank", "noreferrer")}
                          >
                            open in new tab
                          </button>
                          .
                        </div>
                        {!a.canJoinNow && a.joinOpensAt ? (
                          <div className="mt-2 text-[11px] text-slate-500">
                            Join opens at {formatDateTime(a.joinOpensAt)}
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    {/* In-person check-in */}
                    {(!a.meetingLink && a.status === "confirmed") ? (
                      <div className="mt-4 flex items-center gap-2">
                        <Button
                          variant="secondary"
                          className="px-4 h-9 text-xs border border-hb-success-border bg-hb-success-subtle text-hb-success"
                          loading={checkingInId === a.id}
                          onClick={() => onCheckIn(a.id)}
                          disabled={Boolean(a.canCheckInNow === false)}
                        >
                          Check in
                        </Button>
                        <span className="text-[11px] text-slate-500">
                          {a.canCheckInNow
                            ? "Check-in available now"
                            : a.checkInOpensAt
                              ? `Check-in opens at ${formatDateTime(a.checkInOpensAt)}`
                              : "Check-in opens near start"}
                        </span>
                      </div>
                    ) : null}

                    {a.queueToken ? (
                      <div className="mt-3 text-xs font-semibold text-slate-700">
                        Queue token: <span className="font-bold">{a.queueToken}</span>
                        <button
                          type="button"
                          onClick={() => navigate(`/patient/queue/${encodeURIComponent(String(a.id))}`)}
                          className="ml-3 text-indigo-700 font-extrabold underline underline-offset-2 hover:text-indigo-800"
                          title="Track queue status"
                        >
                          Track queue
                        </button>
                      </div>
                    ) : null}

                    <div className="mt-4">
                      <StatusPill status={a.status} />
                    </div>

                    {/* Timeline */}
                    <div className="mt-4">
                      <details className="rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3">
                        <summary className="cursor-pointer text-xs font-bold text-slate-600 select-none">
                          Timeline
                        </summary>
                        <div className="mt-3 space-y-2">
                          {(Array.isArray(a.statusHistory) ? a.statusHistory : [])
                            .slice()
                            .sort((x, y) => new Date(x?.at || 0).getTime() - new Date(y?.at || 0).getTime())
                            .map((h, idx) => {
                              const row = formatHistoryEntry(h);
                              return (
                                <div key={idx} className="text-[11px] text-slate-600 flex flex-col gap-0.5">
                                  <div className="font-semibold text-slate-700">
                                    {row.from} → {row.to} {row.byRole ? <span className="text-slate-500">({row.byRole})</span> : null}
                                  </div>
                                  <div className="text-slate-500">{row.at}</div>
                                  {row.reason ? <div className="text-slate-500">Reason: {row.reason}</div> : null}
                                </div>
                              );
                            })}
                          {(!a.statusHistory || a.statusHistory.length === 0) ? (
                            <div className="text-[11px] text-slate-500">No history yet.</div>
                          ) : null}
                        </div>
                      </details>
                    </div>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-2">
                  {onMessage && (
                    <Button
                      variant="secondary"
                      fullWidth={false}
                      className="h-9 px-3 text-[11px] bg-indigo-50 text-indigo-700 border-indigo-100"
                      onClick={() =>
                      onMessage({ userId: normalizeDoctorUserId(a.doctor), name: a.doctorName })
                    }
                    >
                      Message
                    </Button>
                  )}
                  <Button variant="secondary" fullWidth={false} className="h-9 px-3 text-[11px]" onClick={() => onAddToCalendar(a)}>
                    {t("apptAddToCalendar")}
                  </Button>
                  <Button
                    variant="secondary"
                    fullWidth={false}
                    className="h-9 px-3 text-[11px]"
                    onClick={() => {
                      setReschedulingAppt(a);
                      setBookingFor({
                        subjectType: String(a?.subjectType || "self") === "dependent" ? "dependent" : "self",
                        dependentId: String(a?.dependentId || ""),
                      });
                      const selDoc = selectedDoctorFromAppointment(a);
                      if (selDoc) setSelectedDoctor(selDoc);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    {t("apptReschedule")}
                  </Button>
                  <Button
                    variant="outline"
                    fullWidth={false}
                    className="h-9 px-3 text-[11px] border-hb-danger-border text-hb-danger hover:bg-hb-danger-subtle"
                    loading={cancellingId === a.id}
                    onClick={() => onCancel(a.id)}
                  >
                    {t("apptCancel")}
                  </Button>
                </div>
              </div>
            ))}
            {!appointmentsQuery.isLoading && !appointmentsQuery.error && appointments.length === 0 && (
              <EmptyState
                title="No appointments yet"
                description="Book your first visit using the booking panel."
                className="bg-white"
              />
            )}
          </div>
        </div>

        {/* Booking Form */}
        <div className="space-y-4" id="booking-area">
          <h2 className="text-xl font-bold text-slate-900">
            {reschedulingAppt ? t("apptReschedulePageTitle") : t("apptBookNewTitle")}
          </h2>
          
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
            {!reschedulingAppt ? (
              <Stepper step={bookStep} />
            ) : null}

            {!reschedulingAppt && (
              <div className="space-y-3">
                <TextInput 
                  label="Find a Doctor" 
                  placeholder="Search name or specialization..."
                  value={doctorSearch}
                  onChange={e => handleDocSearch(e.target.value)}
                />
                <div className="space-y-2">
                  {searching && <Loader label="Searching..." />}
                  {doctorResults.map(d => (
                    <button
                      key={d.userId || d.id}
                      onClick={() => {
                        setSelectedDoctor(d);
                        setDoctorResults([]);
                        setDoctorSearch("");
                        setBookStep(2);
                      }}
                      className="w-full flex items-center justify-between p-3 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-indigo-50 transition-[transform,colors] active:scale-[0.99] group"
                    >
                      <div className="text-left">
                        <div className="text-sm font-bold text-slate-900 group-hover:text-indigo-700">{d.name || d.user?.name}</div>
                        <div className="text-[10px] text-slate-500 uppercase font-semibold">{d.specialization} • {d.hospitalName || "Hospital"}</div>
                      </div>
                      <div className="text-indigo-600">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                        </svg>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedDoctor && (
              <div className="space-y-6 animate-in fade-in slide-in-from-top-2 duration-300">
                <div className="flex items-center justify-between p-4 rounded-2xl bg-indigo-50 border border-indigo-100">
                  <div className="min-w-0">
                    <div className="text-xs text-indigo-600 font-bold uppercase tracking-tight">Specialist Selection</div>
                    <div className="text-sm font-bold text-slate-900 truncate">{selectedDoctor.name || selectedDoctor.user?.name}</div>
                  </div>
                  {!reschedulingAppt && (
                    <button type="button" onClick={() => { setSelectedDoctor(null); setSelectedSlot(null); setBookStep(1); }} className="text-[10px] uppercase font-bold text-slate-400 underline underline-offset-2 hover:text-hb-danger">Change Doctor</button>
                  )}
                </div>

                {/* STEP 2: Slot */}
                {bookStep === 2 ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <label className="text-xs font-bold text-slate-700 uppercase">Visit mode</label>
                        <div className="flex gap-2">
                          {["online", "in_person"].map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setVisitMode(m)}
                              className={[
                                "flex-1 rounded-xl border px-4 py-2 text-sm font-extrabold transition-all",
                                visitMode === m ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                              ].join(" ")}
                            >
                              {m === "online" ? "Online" : "In-person"}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-2">
                        <label className="text-xs font-bold text-slate-700 uppercase">Booking for</label>
                        <select
                          className="h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-extrabold text-slate-900 focus:ring-4 focus:ring-indigo-100 outline-none"
                          value={bookingFor.subjectType === "dependent" ? `dependent:${bookingFor.dependentId}` : "self"}
                          onChange={(e) => {
                            const v = String(e.target.value || "");
                            if (v === "self") return setBookingFor({ subjectType: "self", dependentId: "" });
                            if (v.startsWith("dependent:")) {
                              const id = v.split(":")[1] || "";
                              return setBookingFor({ subjectType: "dependent", dependentId: id });
                            }
                          }}
                        >
                          <option value="self">Self</option>
                          {dependents.map((d) => (
                            <option key={d.id} value={`dependent:${d.id}`}>{d.fullName}</option>
                          ))}
                        </select>
                        {bookingFor.subjectType === "dependent" && !bookingFor.dependentId ? (
                          <div className="text-[11px] text-amber-700">Select a family member (or add one in Family).</div>
                        ) : null}
                      </div>
                      <div className="space-y-2">
                        <label className="text-xs font-bold text-slate-700 uppercase">Consultation Date</label>
                        <input 
                          type="date"
                          min={DateTime.now().toISODate()}
                          value={bookDate}
                          onChange={e => setBookDate(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:ring-4 focus:ring-indigo-100 outline-none focus:border-indigo-400 transition-all font-semibold"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-bold text-slate-700 uppercase">Available Slots for {DateTime.fromISO(bookDate).toLocaleString(DateTime.DATE_MED)}</label>

                      {loadingAvailability ? (
                        <div className="space-y-2">
                          <Loader label="Fetching time slots..." />
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {[0, 1, 2, 3, 4, 5].map((i) => (
                              <Skeleton key={i} className="h-12 w-full rounded-xl" />
                            ))}
                          </div>
                        </div>
                      ) : availabilityError ? (
                        <EmptyState
                          variant="error"
                          icon={AlertCircle}
                          title="Couldn't load slots"
                          description={availabilityError}
                          action={
                            <Button
                              onClick={() => {
                                const docId =
                                  normalizeDoctorUserId(selectedDoctor.userId) || normalizeDoctorUserId(selectedDoctor.id);
                                if (docId) void loadSlots(docId, bookDate);
                              }}
                            >
                              Retry
                            </Button>
                          }
                        />
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {slotsForSelectedDate(availability, bookDate).map((s, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setSelectedSlot(s)}
                              className={`p-3 rounded-xl text-xs font-semibold border transition-[transform,colors,box-shadow] active:scale-[0.97] ${
                                selectedSlot?.startTime === s.startTime
                                  ? "bg-indigo-600 border-indigo-600 text-white shadow-lg shadow-indigo-100"
                                  : "bg-white border-slate-200 text-slate-700 hover:border-indigo-400"
                              }`}
                            >
                              {formatSlotLabel(s)}
                            </button>
                          ))}
                          {slotsForSelectedDate(availability, bookDate).length === 0 && (
                            <div className="col-span-full text-xs text-slate-500 py-4 text-center">
                              No slots available for this date.
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex gap-3">
                      <Button variant="outline" className="flex-1" onClick={() => setBookStep(1)} disabled={booking}>
                        Back
                      </Button>
                      <Button
                        variant="secondary"
                        className="flex-1"
                        disabled={!selectedSlot || booking}
                        onClick={() => setBookStep(3)}
                      >
                        Continue
                      </Button>
                    </div>
                  </div>
                ) : null}

                {/* STEP 3: Pre-visit */}
                {bookStep === 3 ? (
                  <div className="space-y-3">
                    <div className="rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                      This info helps the doctor prepare. You can keep it brief.
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-slate-700 uppercase">Symptoms</label>
                      <textarea
                        rows={3}
                        className="w-full rounded-2xl border border-slate-200 p-3 text-sm focus:ring-4 focus:ring-indigo-100 outline-none focus:border-indigo-400 transition-all"
                        placeholder="e.g. fever, cough, headache..."
                        value={preVisit.symptoms}
                        onChange={(e) => setPreVisit((s) => ({ ...s, symptoms: e.target.value }))}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <TextInput
                        label="Duration"
                        placeholder="e.g. 3 days"
                        value={preVisit.duration}
                        onChange={(e) => setPreVisit((s) => ({ ...s, duration: e.target.value }))}
                      />
                      <TextInput
                        label="Vitals (optional)"
                        placeholder="e.g. BP 120/80, Temp 101F"
                        value={preVisit.vitals}
                        onChange={(e) => setPreVisit((s) => ({ ...s, vitals: e.target.value }))}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <TextInput
                        label="Allergies (optional)"
                        placeholder="e.g. penicillin"
                        value={preVisit.allergies}
                        onChange={(e) => setPreVisit((s) => ({ ...s, allergies: e.target.value }))}
                      />
                      <TextInput
                        label="Current medicines (optional)"
                        placeholder="e.g. paracetamol"
                        value={preVisit.currentMeds}
                        onChange={(e) => setPreVisit((s) => ({ ...s, currentMeds: e.target.value }))}
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-slate-700 uppercase">Additional Notes (optional)</label>
                      <textarea 
                        rows={2}
                        className="w-full rounded-2xl border border-slate-200 p-3 text-sm focus:ring-4 focus:ring-indigo-100 outline-none focus:border-indigo-400 transition-all"
                        placeholder="Any other important info..."
                        value={notes}
                        onChange={e => setNotes(e.target.value)}
                      />
                    </div>
                    <div className="flex gap-3">
                      <Button variant="outline" className="flex-1" onClick={() => setBookStep(2)} disabled={booking}>
                        Back
                      </Button>
                      <Button variant="secondary" className="flex-1" onClick={() => setBookStep(4)} disabled={booking}>
                        Continue
                      </Button>
                    </div>
                  </div>
                ) : null}

                {/* STEP 4: Confirm */}
                {bookStep === 4 ? (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
                      <div className="text-xs font-bold text-slate-500 uppercase">Review & confirm</div>
                      <div className="mt-1 text-sm font-extrabold text-slate-900 truncate">
                        {selectedDoctor?.name || selectedDoctor?.user?.name || "Doctor"}
                      </div>
                      <div className="mt-1 text-xs text-slate-700">
                        Mode: <span className="font-bold">{visitMode === "online" ? "Online" : "In-person"}</span>{" • "}
                        For: <span className="font-bold">{bookingForLabel}</span>{" • "}
                        Date: <span className="font-bold">{DateTime.fromISO(bookDate).toLocaleString(DateTime.DATE_MED)}</span>
                      </div>
                      <div className="mt-1 text-xs text-slate-700">
                        Slot: <span className="font-bold">{selectedSlot ? formatSlotLabel(selectedSlot) : "—"}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
                        <div className="text-xs font-bold text-slate-500 uppercase">Clinic & fee</div>
                        <div className="mt-1 text-sm font-extrabold text-slate-900 truncate">
                          {selectedDoctor?.clinicName || selectedDoctor?.hospitalName || selectedDoctor?.hospital || "Clinic / Hospital"}
                        </div>
                        <div className="mt-1 text-xs text-slate-600">
                          {selectedDoctor?.city ? <span className="font-semibold text-slate-700">{selectedDoctor.city}</span> : null}
                          {selectedDoctor?.specialization ? <span>{selectedDoctor.city ? " • " : ""}{selectedDoctor.specialization}</span> : null}
                        </div>
                        <div className="mt-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                          <span className="font-bold">Consultation fee:</span>{" "}
                          {Number(selectedDoctor?.consultationFee ?? 0) ? `₹${Number(selectedDoctor.consultationFee)}` : "—"}
                          <span className="text-slate-500"> (final breakup shown at payment)</span>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
                        <div className="text-xs font-bold text-slate-500 uppercase">Policy</div>
                        <div className="mt-2 space-y-2 text-xs text-slate-600 leading-relaxed">
                          <div>
                            <span className="font-semibold text-slate-800">Cancel/Reschedule:</span>{" "}
                            You can reschedule from your appointments list. If possible, update at least{" "}
                            <span className="font-semibold text-slate-800">2 hours</span> before the visit.
                          </div>
                          <div>
                            <span className="font-semibold text-slate-800">Online visits:</span>{" "}
                            The join button becomes available near the appointment time.
                          </div>
                          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800">
                            <span className="font-bold">Payments:</span> You’ll pay securely in the next step (simulated for now). For in‑person visits, the platform fee may be collected online and the doctor’s full fee is paid at the clinic.
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-3">
                      {reschedulingAppt ? (
                        <Button variant="outline" className="flex-1" onClick={() => {
                          setReschedulingAppt(null);
                          setSelectedDoctor(null);
                          setSelectedSlot(null);
                          setBookStep(1);
                        }}>
                          Cancel
                        </Button>
                      ) : (
                        <Button variant="outline" className="flex-1" onClick={() => setBookStep(3)} disabled={booking}>
                          Back
                        </Button>
                      )}
                      <Button 
                        variant="secondary" 
                        className="flex-1" 
                        loading={booking} 
                        disabled={
                          !selectedSlot ||
                          (bookingFor.subjectType === "dependent" && !String(bookingFor.dependentId || "").trim())
                        }
                        onClick={onBook}
                      >
                        {reschedulingAppt ? t("apptConfirmReschedule") : t("apptConfirmBooking")}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </div>

      <PaymentSimulatorModal
        isOpen={paymentModalOpen}
        onClose={() => {
          setPaymentModalOpen(false);
          setPaymentCheckout(null);
          setPaymentPendingApptId("");
        }}
        checkout={paymentCheckout}
        onConfirm={onConfirmPayment}
      />
    </PageContainer>
  );
}
