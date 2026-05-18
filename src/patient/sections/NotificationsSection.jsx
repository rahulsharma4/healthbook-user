import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { Loader } from "../../components/Loader.jsx";
import { Button } from "../../components/Button.jsx";
import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";
import {
  setMedicineReminderAction,
  snoozeMedicineReminder,
} from "../../services/patientApi.js";
import {
  fetchNotifications,
  clearNotifications,
  deleteNotification,
  markNotificationRead,
  markAllRead as markAllNotificationsRead,
} from "../../services/notificationApi.js";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";

function formatDateTime(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleString();
  } catch {
    return String(iso || "-");
  }
}

function NotificationRow({ n, onRead, onDelete, onReminderAction, onReminderSnooze }) {
  const reminderLogId = String(n?.metadata?.reminderLogId || "").trim();
  const isMedicine = String(n?.type || "") === "MEDICINE_REMINDER";
  const isCareReminder = String(n?.type || "") === "REMINDER" && String(n?.metadata?.vitalType || "").trim();
  const navigate = useNavigate();
  const openCareLog = () => {
    const url = String(n?.metadata?.url || "/patient/care-plans").trim() || "/patient/care-plans";
    navigate(url, {
      state: {
        subjectType: n?.metadata?.subjectType || "self",
        dependentId: n?.metadata?.dependentId || "",
        vitalType: n?.metadata?.vitalType || "",
      },
    });
  };
  return (
    <div
      className={[
        "flex items-start justify-between gap-4 rounded-2xl border bg-white p-4 shadow-sm",
        n.isRead ? "border-slate-200" : "border-indigo-200 bg-indigo-50/40",
      ].join(" ")}
    >
      <div>
        <div className="text-sm text-slate-900">{n.message}</div>
        <div className="mt-1 text-xs text-slate-500">{formatDateTime(n.createdAt)}</div>
      </div>
      <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center">
        {isCareReminder ? (
          <button
            type="button"
            className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            onClick={openCareLog}
          >
            Log now
          </button>
        ) : null}
        {isMedicine && reminderLogId ? (
          <>
            <button
              type="button"
              className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              onClick={() => onReminderSnooze(reminderLogId, 10)}
            >
              Snooze 10m
            </button>
            <button
              type="button"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              onClick={() => onReminderSnooze(reminderLogId, 30)}
            >
              Snooze 30m
            </button>
            <button
              type="button"
              className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              onClick={() => onReminderAction(reminderLogId, "taken")}
            >
              Taken
            </button>
            <button
              type="button"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              onClick={() => onReminderAction(reminderLogId, "skipped")}
            >
              Skipped
            </button>
          </>
        ) : null}
        {!n.isRead ? (
          <button
            type="button"
            className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            onClick={() => onRead(n)}
          >
            Mark read
          </button>
        ) : null}
        <button
          type="button"
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          onClick={() => onDelete(n)}
        >
          Delete
        </button>
      </div>
    </div>
  );
}

export function NotificationsSection() {
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState("");
  const [flash, setFlash] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);

  const notificationsQuery = useInfiniteQuery({
    queryKey: ["notifications", { limit: 10, unreadOnly }],
    initialPageParam: null,
    queryFn: async ({ pageParam }) =>
      fetchNotifications({ cursor: pageParam || undefined, limit: 10, unreadOnly }),
    getNextPageParam: (last) => (last?.hasMore && last?.nextCursor ? last.nextCursor : undefined),
  });

  const items = useMemo(
    () => (notificationsQuery.data?.pages ?? []).flatMap((p) => p?.items ?? []),
    [notificationsQuery.data?.pages],
  );
  const unreadCount = notificationsQuery.data?.pages?.[0]?.unreadCount ?? 0;

  const markReadMutation = useMutation({
    mutationFn: (id) => markNotificationRead(id),
    onMutate: (id) => {
      setBusyId(String(id));
      setFlash("");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (e) => {
      setFlash(parseApiError(e, "Failed to mark read"));
    },
    onSettled: () => {
      setBusyId("");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => deleteNotification(id),
    onMutate: (id) => {
      setBusyId(String(id));
      setFlash("");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (e) => {
      setFlash(parseApiError(e, "Failed to delete notification"));
    },
    onSettled: () => {
      setBusyId("");
    },
  });

  const clearMutation = useMutation({
    mutationFn: (scope) => clearNotifications({ scope }),
    onMutate: (scope) => {
      setBusyId(`clear-${scope}`);
      setFlash("");
    },
    onSuccess: (res, scope) => {
      const deleted = Number(res?.deletedCount ?? 0) || 0;
      setFlash(deleted > 0 ? `Cleared ${deleted} ${scope === "all" ? "" : "read "}notifications.` : "No notifications to clear.");
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (e) => {
      setFlash(parseApiError(e, "Failed to clear notifications"));
    },
    onSettled: () => {
      setBusyId("");
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => markAllNotificationsRead(),
    onMutate: () => {
      setBusyId("mark-all-read");
      setFlash("");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      setFlash("Marked all as read.");
    },
    onError: (e) => {
      setFlash(parseApiError(e, "Failed to mark all as read"));
    },
    onSettled: () => {
      setBusyId("");
    },
  });

  const reminderActionMutation = useMutation({
    mutationFn: ({ reminderLogId, action }) => setMedicineReminderAction(reminderLogId, action),
    onMutate: ({ reminderLogId }) => {
      setBusyId(`rem-${String(reminderLogId)}`);
      setFlash("");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      setFlash("Saved.");
    },
    onError: (e) => {
      setFlash(parseApiError(e, "Failed to save action"));
    },
    onSettled: () => setBusyId(""),
  });

  const reminderSnoozeMutation = useMutation({
    mutationFn: ({ reminderLogId, minutes }) => snoozeMedicineReminder(reminderLogId, minutes),
    onMutate: ({ reminderLogId }) => {
      setBusyId(`rem-${String(reminderLogId)}`);
      setFlash("");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      setFlash("Snoozed.");
    },
    onError: (e) => {
      setFlash(parseApiError(e, "Failed to snooze"));
    },
    onSettled: () => setBusyId(""),
  });

  const title = unreadCount > 0 ? `Notifications (${unreadCount})` : "Notifications";

  return (
    <PageContainer className="space-y-6 animate-fade-in">
      <SectionHeader
        eyebrow="Notifications"
        title={title}
        subtitle="System updates and appointment events."
      />

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <p className="mt-0.5 text-sm text-slate-500">System updates and appointment events.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant={unreadOnly ? "secondary" : "ghost"}
            disabled={notificationsQuery.isLoading}
            onClick={() => {
              setUnreadOnly((v) => !v);
              qc.removeQueries({ queryKey: ["notifications"] });
            }}
          >
            {unreadOnly ? "Unread only: On" : "Unread only"}
          </Button>
          <Button variant="ghost" disabled={notificationsQuery.isLoading} onClick={() => qc.invalidateQueries({ queryKey: ["notifications"] })}>
            Refresh
          </Button>
          <Button
            variant="ghost"
            disabled={busyId === "mark-all-read" || notificationsQuery.isLoading || unreadCount === 0}
            loading={busyId === "mark-all-read"}
            onClick={() => markAllReadMutation.mutate()}
          >
            Mark all read
          </Button>
          <Button
            variant="ghost"
            disabled={busyId === "clear-read" || notificationsQuery.isLoading}
            loading={busyId === "clear-read"}
            onClick={() => clearMutation.mutate("read")}
          >
            Clear read
          </Button>
          <Button
            variant="ghost"
            disabled={busyId === "clear-all" || notificationsQuery.isLoading}
            loading={busyId === "clear-all"}
            onClick={() => clearMutation.mutate("all")}
          >
            Clear all
          </Button>
        </div>
      </div>

      {notificationsQuery.isLoading && !notificationsQuery.data ? <Loader label="Loading notifications..." /> : null}
      {notificationsQuery.error ? (
        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {parseApiError(notificationsQuery.error, "Failed to load notifications")}
        </div>
      ) : null}
      {flash ? (
        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">{flash}</div>
      ) : null}

      {!notificationsQuery.error ? (
        <div className="mt-4 space-y-3">
          {items.map((n) => (
            <div key={n.id} className={busyId === String(n.id) ? "opacity-70 pointer-events-none" : ""}>
              <NotificationRow
                n={n}
                onRead={() => (n?.id ? markReadMutation.mutate(String(n.id)) : null)}
                onDelete={() => (n?.id ? deleteMutation.mutate(String(n.id)) : null)}
                onReminderAction={(reminderLogId, action) =>
                  reminderActionMutation.mutate({ reminderLogId, action })
                }
                onReminderSnooze={(reminderLogId, minutes) =>
                  reminderSnoozeMutation.mutate({ reminderLogId, minutes })
                }
              />
            </div>
          ))}
          {items.length === 0 && !notificationsQuery.isLoading ? <div className="text-sm text-slate-600">No notifications.</div> : null}
          {notificationsQuery.hasNextPage ? (
            <div className="flex justify-center pt-2">
              <Button
                type="button"
                variant="ghost"
                loading={notificationsQuery.isFetchingNextPage}
                onClick={() => notificationsQuery.fetchNextPage()}
              >
                Load older
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
      </div>
    </PageContainer>
  );
}
