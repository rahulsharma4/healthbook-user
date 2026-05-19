import { useState, useEffect, useMemo, useRef } from "react";
import { Bell, CheckCheck, Trash2, X, Info, AlertCircle } from "lucide-react";
import { fetchNotifications, markNotificationRead, markAllRead, deleteNotification, clearNotifications } from "../services/notificationApi";
import { DateTime } from "luxon";
import { useNavigate } from "react-router-dom";
import { useToast } from "./ToastProvider.jsx";
import { cancelAppointment } from "../services/patientApi.js";
import { updateAppointmentStatus } from "../services/doctorApi.js";
import { buildAppointmentIcs, downloadIcs } from "../utils/ics.js";
import { getApiErrorMessage as parseApiError } from "../utils/apiError.js";
import { useLanguage } from "../context/LanguageContext.jsx";
import { useQuery, useQueryClient } from "@tanstack/react-query";

function appointmentIcsEnd(startIso) {
  const d = new Date(startIso);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(d.getTime() + 30 * 60 * 1000);
}

export function NotificationCenter() {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);
  const navigate = useNavigate();
  const { push: pushToast } = useToast();
  const { t } = useLanguage();

  const queryClient = useQueryClient();

  const notificationsQuery = useQuery({
    queryKey: ["notifications", { limit: 20 }],
    queryFn: () => fetchNotifications({ limit: 20 }),
    refetchInterval: () => (document?.hidden ? false : 30000),
    refetchIntervalInBackground: false,
  });

  const notifications = useMemo(() => notificationsQuery.data?.items || [], [notificationsQuery.data]);
  const unreadCount = useMemo(() => Number(notificationsQuery.data?.unreadCount || 0) || 0, [notificationsQuery.data]);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) return;
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [queryClient]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleMarkRead = async (id) => {
    try {
      await markNotificationRead(id);
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    } catch (err) {
      console.error(err);
    }
  };

  const handleOpen = async (n) => {
    const url = String(n?.metadata?.url || "").trim();
    if (!url) return;
    try {
      if (!n.isRead) {
        await markNotificationRead(n.id);
        await queryClient.invalidateQueries({ queryKey: ["notifications"] });
      }
    } catch {}
    setIsOpen(false);
    navigate(url);
  };

  const roleFromUrl = (url) => {
    const u = String(url || "").trim();
    if (u.startsWith("/doctor")) return "doctor";
    if (u.startsWith("/patient")) return "patient";
    return "";
  };

  const openJoinCall = async (n) => {
    const apptId = String(n?.metadata?.appointmentId || "").trim();
    const url = String(n?.metadata?.url || "").trim();
    const role = roleFromUrl(url);
    const meetingLink = String(n?.metadata?.meetingLink || "").trim();
    if (!apptId) {
      if (meetingLink) window.open(meetingLink, "_blank", "noreferrer");
      return;
    }
    setIsOpen(false);
    const joinPath = role === "doctor" ? `/doctor/appointments/${encodeURIComponent(apptId)}/join` : `/patient/appointments/${encodeURIComponent(apptId)}/join`;
    navigate(joinPath, { state: { from: role === "doctor" ? "/doctor/appointments" : "/patient/appointments" } });
    try {
      if (!n.isRead) {
        await markNotificationRead(n.id);
        await queryClient.invalidateQueries({ queryKey: ["notifications"] });
      }
    } catch {}
  };

  const addToCalendarFromNotification = (n) => {
    try {
      const start = n?.metadata?.slotStartIso || n?.metadata?.slotStart || "";
      const end = n?.metadata?.slotEndIso || n?.metadata?.slotEnd || appointmentIcsEnd(start);
      const doctorName = String(n?.metadata?.doctorName || "Doctor");
      const title = `Appointment with Dr. ${doctorName}`;
      const description = [
        n?.metadata?.meetingLink ? `Join: ${n.metadata.meetingLink}` : "",
        n?.message ? `Note: ${n.message}` : "",
      ].filter(Boolean).join("\n");
      const ics = buildAppointmentIcs({
        uid: `healthbook-${n?.metadata?.appointmentId || n?.id || Date.now()}@healthbook`,
        start,
        end,
        title,
        description,
        url: n?.metadata?.meetingLink || "",
        location: n?.metadata?.meetingLink ? "Online" : "",
      });
      const dateStr = (() => {
        const d = new Date(start);
        if (Number.isNaN(d.getTime())) return "appointment";
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      })();
      downloadIcs(`healthbook-${dateStr}.ics`, ics);
    } catch {
      pushToast({ tone: "error", title: "Error", message: t("notificationCalendarError") });
    }
  };

  const doPatientCancel = async (n) => {
    const id = String(n?.metadata?.appointmentId || "").trim();
    if (!id) return;
    if (!window.confirm(t("notificationConfirmCancelAppt"))) return;
    try {
      await cancelAppointment(id);
      pushToast({ tone: "success", title: t("notificationCancelledTitle"), message: t("notificationCancelledMsg") });
      try { await markNotificationRead(n.id); } catch {}
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    } catch (e) {
      pushToast({ tone: "error", title: "Error", message: parseApiError(e) });
    }
  };

  const goPatientReschedule = async (n) => {
    const id = String(n?.metadata?.appointmentId || "").trim();
    if (!id) return;
    setIsOpen(false);
    navigate(`/patient/appointments?reschedule=${encodeURIComponent(id)}`);
    try {
      if (!n.isRead) await markNotificationRead(n.id);
    } catch {}
  };

  const doDoctorStatus = async (n, status) => {
    const id = String(n?.metadata?.appointmentId || "").trim();
    if (!id) return;
    try {
      await updateAppointmentStatus(id, status);
      pushToast({ tone: "success", title: t("notificationUpdatedTitle"), message: `Marked as ${status.replace("_", " ")}.` });
      try { await markNotificationRead(n.id); } catch {}
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    } catch (e) {
      pushToast({ tone: "error", title: "Error", message: parseApiError(e) });
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllRead();
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteNotification(id);
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition-all hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-600 active:scale-95"
        aria-label="Notifications"
      >
        <Bell className={`h-5 w-5 transition-transform ${unreadCount > 0 ? "text-indigo-600 animate-pulse stroke-[2.5]" : "text-slate-600"}`} />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1.5 text-[10px] font-black text-white ring-2 ring-white shadow-md animate-bounce-subtle">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="fixed inset-x-4 top-[80px] z-[200] overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl transition-all animate-fade-in sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-3 sm:w-[420px] sm:max-w-[calc(100vw-2rem)]">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-6 py-4">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-indigo-600 stroke-[2.5]" />
              <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">{t("notificationCenterTitle")}</h3>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="text-[10px] font-extrabold text-indigo-600 hover:text-indigo-800 uppercase tracking-widest transition-colors px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 rounded-lg shadow-sm"
              >
                {t("notificationClearAllNew")}
              </button>
            )}
          </div>

          <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100">
            {notifications.length > 0 ? (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`group relative flex gap-3.5 p-5 transition-all hover:bg-slate-50/80 ${!n.isRead ? "bg-indigo-50/35" : ""}`}
                >
                  <div className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${!n.isRead ? "bg-indigo-600 shadow-[0_0_8px_rgba(99,102,241,0.65)]" : "bg-slate-200"}`} />
                  <div className="flex-1 min-w-0 space-y-2">
                    <button
                      type="button"
                      onClick={() => handleOpen(n)}
                      className={`text-left w-full text-xs leading-relaxed tracking-tight ${!n.isRead ? "font-black text-slate-900" : "font-medium text-slate-600"} ${n?.metadata?.url ? "hover:underline underline-offset-2" : ""}`}
                      disabled={!String(n?.metadata?.url || "").trim()}
                      title={String(n?.metadata?.url || "").trim() ? "Open" : undefined}
                    >
                      {n.message}
                    </button>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                      {DateTime.fromISO(n.createdAt).toRelative()}
                    </p>

                    {/* Quick actions */}
                    {(() => {
                      const url = String(n?.metadata?.url || "").trim();
                      const role = roleFromUrl(url);
                      const type = String(n?.type || "");
                      const apptId = String(n?.metadata?.appointmentId || "").trim();
                      const meetingLink = String(n?.metadata?.meetingLink || "").trim();
                      const isAppt =
                        type.startsWith("APPOINTMENT_") || (type === "REMINDER" && Boolean(apptId));

                      if (!isAppt) return null;

                      return (
                        <div className="pt-2 flex flex-wrap gap-2">
                          {meetingLink || apptId ? (
                            <button
                              type="button"
                              onClick={() => openJoinCall(n)}
                              className="h-8 px-3 rounded-xl bg-indigo-600 text-white text-[11px] font-black uppercase tracking-widest hover:bg-indigo-700 shadow-sm transition-colors"
                            >
                              {t("notificationJoinCall")}
                            </button>
                          ) : null}

                          {apptId ? (
                            <button
                              type="button"
                              onClick={() => addToCalendarFromNotification(n)}
                              className="h-8 px-3 rounded-xl bg-white border border-slate-200 text-slate-700 text-[11px] font-bold uppercase tracking-widest hover:bg-slate-50 transition-colors"
                            >
                              {t("notificationAddToCalendar")}
                            </button>
                          ) : null}

                          {role === "patient" && apptId ? (
                            <>
                              <button
                                type="button"
                                onClick={() => goPatientReschedule(n)}
                                className="h-8 px-3 rounded-xl bg-white border border-slate-200 text-slate-700 text-[11px] font-bold uppercase tracking-widest hover:bg-slate-50 transition-colors"
                              >
                                {t("notificationReschedule")}
                              </button>
                              <button
                                type="button"
                                onClick={() => doPatientCancel(n)}
                                className="h-8 px-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold uppercase tracking-widest hover:bg-rose-100 transition-colors"
                              >
                                {t("notificationCancel")}
                              </button>
                            </>
                          ) : null}

                          {role === "doctor" && apptId ? (
                            <>
                              <button
                                type="button"
                                onClick={() => { setIsOpen(false); navigate("/doctor/appointments"); }}
                                className="h-8 px-3 rounded-xl bg-white border border-slate-200 text-slate-700 text-[11px] font-bold uppercase tracking-widest hover:bg-slate-50 transition-colors"
                              >
                                {t("notificationOpenQueue")}
                              </button>
                              <button
                                type="button"
                                onClick={() => doDoctorStatus(n, "in_progress")}
                                className="h-8 px-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 text-[11px] font-bold uppercase tracking-widest hover:bg-amber-100 transition-colors"
                              >
                                {t("notificationInProgress")}
                              </button>
                              <button
                                type="button"
                                onClick={() => doDoctorStatus(n, "completed")}
                                className="h-8 px-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold uppercase tracking-widest hover:bg-emerald-100 transition-colors"
                              >
                                {t("notificationCompleted")}
                              </button>
                              <button
                                type="button"
                                onClick={() => doDoctorStatus(n, "no_show")}
                                className="h-8 px-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold uppercase tracking-widest hover:bg-rose-100 transition-colors"
                              >
                                {t("notificationNoShow")}
                              </button>
                            </>
                          ) : null}
                        </div>
                      );
                    })()}
                  </div>
                  <div className="flex flex-col gap-1 shrink-0 max-lg:opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(n.id)}
                        className="p-1.5 text-indigo-400 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg transition-colors"
                        title="Mark as read"
                      >
                        <CheckCheck className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(n.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                      title="Delete notification"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center py-16 px-8 text-center space-y-3">
                <div className="p-4 rounded-full bg-slate-50 border border-slate-100">
                  <Bell className="w-8 h-8 text-slate-300" />
                </div>
                <p className="text-xs font-black text-slate-400 uppercase tracking-widest">Protocol Signal Clear</p>
                <p className="text-xs text-slate-500 font-medium">No system notifications currently queued.</p>
              </div>
            )}
          </div>

          <div className="border-t border-slate-100 p-4 bg-slate-50/50">
            <button
              type="button"
              onClick={async () => { await clearNotifications("all"); await queryClient.invalidateQueries({ queryKey: ["notifications"] }); }}
              className="w-full py-3 text-xs font-black text-slate-500 hover:text-rose-600 transition-colors bg-white hover:bg-rose-50/50 rounded-xl border border-slate-200 shadow-sm uppercase tracking-wider"
            >
              {t("notificationPurgeAll")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
