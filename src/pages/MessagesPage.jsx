import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";


import { Loader } from "../components/Loader.jsx";
import { Button } from "../components/Button.jsx";
import { TextInput } from "../components/TextInput.jsx";
import { AttachmentPreviewModal } from "../components/AttachmentPreviewModal.jsx";
import { EmptyState } from "../components/EmptyState.jsx";
import { Skeleton } from "../components/Skeleton.jsx";
import { useAuth } from "../context/useAuth.js";
import { useSocket } from "../realtime/SocketContext.jsx";
import * as messagingApi from "../services/messagingApi.js";
import { uploadReportFile, validateClientFile } from "../services/uploadApi.js";
import { getApiErrorMessage as parseApiError } from "../utils/apiError.js";
import { AlertCircle, Loader2 } from "lucide-react";

function formatTime(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleString();
  } catch {
    return String(iso || "");
  }
}

function startOfLocalDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function formatDayLabel(iso) {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const today = startOfLocalDay(new Date());
    const that = startOfLocalDay(d);
    const diffDays = Math.round((today.getTime() - that.getTime()) / (24 * 60 * 60 * 1000));
    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Yesterday";
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

export default function MessagesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const qc = useQueryClient();
  const { socket, connected } = useSocket();

  const activeConversationId = searchParams.get("c") || "";
  const [msgError, setMsgError] = useState("");

  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [fileState, setFileState] = useState({ uploading: false, error: "", ok: "" });
  const [previewAtt, setPreviewAtt] = useState(null);
  const [typingLocal, setTypingLocal] = useState(false);

  const conversationsQuery = useQuery({
    queryKey: ["conversations", user?.role],
    queryFn: () => messagingApi.fetchConversations(),
    enabled: Boolean(user?.role),
  });
  const conversations = conversationsQuery.data ?? [];
  const [inboxQuery, setInboxQuery] = useState("");

  const messagesContainerRef = useRef(null);
  const preserveScrollRef = useRef(null); // { prevScrollHeight, prevScrollTop }
  const topSentinelRef = useRef(null);

  const messagesQuery = useInfiniteQuery({
    queryKey: ["messages", activeConversationId],
    enabled: Boolean(activeConversationId),
    initialPageParam: null,
    queryFn: async ({ pageParam }) => {
      const res = await messagingApi.fetchMessages(activeConversationId, { cursor: pageParam || undefined, limit: 30 });
      return {
        limit: res.limit ?? 30,
        hasMore: Boolean(res.hasMore),
        nextCursor: res.nextCursor ?? null,
        // API returns newest-first; reverse so each page becomes oldest-first
        items: [...(res.items ?? [])].reverse(),
      };
    },
    getNextPageParam: (lastPage) => {
      return lastPage?.hasMore && lastPage?.nextCursor ? lastPage.nextCursor : undefined;
    },
    // Real-time via Socket.IO; fallback polling when disconnected.
    refetchInterval: () =>
      connected ? false : typeof document !== "undefined" && document.hidden ? false : 5000,
    refetchIntervalInBackground: false,
  });

  const messages = useMemo(() => {
    const pages = messagesQuery.data?.pages ?? [];
    // pages: [newest page1 (reversed), older page2 (reversed), ...]
    // For UI oldest->newest we need older pages first.
    return pages.slice().reverse().flatMap((p) => p.items ?? []);
  }, [messagesQuery.data]);

  const typingQuery = useQuery({
    queryKey: ["typing", activeConversationId],
    queryFn: () => messagingApi.getTypingIndicator(activeConversationId),
    enabled: Boolean(activeConversationId),
    refetchInterval: connected ? false : 2000,
    staleTime: 0,
  });
  const otherTyping = Boolean(typingQuery.data);

  const typingMutation = useMutation({
    mutationFn: (nextIsTyping) => {
      if (socket && connected) {
        socket.emit(nextIsTyping ? "typing:start" : "typing:stop", { conversationId: activeConversationId });
        return Promise.resolve({ success: true });
      }
      return messagingApi.setTypingIndicator(activeConversationId, nextIsTyping);
    },
  });

  const markReadMutation = useMutation({
    mutationFn: (conversationId) => {
      if (socket && connected) socket.emit("messageRead", { conversationId });
      return messagingApi.markConversationRead(conversationId);
    },
    onMutate: (conversationId) => {
      // Optimistically clear unread badge in the inbox list for this conversation.
      qc.setQueryData(["conversations", user?.role], (prev) => {
        const items = Array.isArray(prev) ? prev : [];
        return items.map((c) => (String(c?.id) === String(conversationId) ? { ...c, unreadCount: 0 } : c));
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["conversations", user?.role] });
    },
  });

  useEffect(() => {
    if (!activeConversationId) return;
    // stop typing when switching conversations
    setTypingLocal(false);
    // mark conversation as read (batch)
    markReadMutation.mutate(activeConversationId);
    // join socket room for this conversation
    if (socket && connected) socket.emit("joinConversation", { conversationId: activeConversationId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConversationId]);

  // Socket listeners: new messages, read receipts, typing
  useEffect(() => {
    if (!socket) return;

    const onNewMessage = (payload) => {
      const cid = String(payload?.conversationId || payload?.message?.conversationId || "");
      if (!cid) return;
      qc.invalidateQueries({ queryKey: ["messages", cid] });
      qc.invalidateQueries({ queryKey: ["conversations", user?.role] });
    };

    const onMessageRead = (payload) => {
      const cid = String(payload?.conversationId || "");
      if (!cid) return;
      qc.invalidateQueries({ queryKey: ["messages", cid] });
      qc.invalidateQueries({ queryKey: ["conversations", user?.role] });
    };

    const onTyping = (payload) => {
      const cid = String(payload?.conversationId || "");
      if (!cid) return;
      // store typing state in query cache; the UI already reads typingQuery.data
      qc.setQueryData(["typing", cid], Boolean(payload?.isTyping));
    };

    socket.on("new_message", onNewMessage);
    socket.on("message_read", onMessageRead);
    socket.on("typing", onTyping);

    return () => {
      socket.off("new_message", onNewMessage);
      socket.off("message_read", onMessageRead);
      socket.off("typing", onTyping);
    };
  }, [socket, qc, user?.role]);

  // When user returns to the tab / window, pull latest read receipts immediately.
  useEffect(() => {
    if (!activeConversationId) return;

    const refetchMessages = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      void qc.invalidateQueries({ queryKey: ["messages", activeConversationId] });
    };

    window.addEventListener("focus", refetchMessages);
    document.addEventListener("visibilitychange", refetchMessages);
    return () => {
      window.removeEventListener("focus", refetchMessages);
      document.removeEventListener("visibilitychange", refetchMessages);
    };
  }, [activeConversationId, qc]);

  useEffect(() => {
    if (!activeConversationId) return;
    const next = Boolean(text && text.trim().length > 0);
    if (next === typingLocal) return;
    setTypingLocal(next);

    const t = window.setTimeout(() => {
      typingMutation.mutate(next);
    }, 250);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, activeConversationId]);

  useEffect(() => {
    if (activeConversationId) return;
    if (conversations.length) {
      setSearchParams({ c: String(conversations[0].id) }, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversations.length]);

  const active = useMemo(() => conversations.find((c) => String(c.id) === String(activeConversationId)) || null, [conversations, activeConversationId]);
  const otherName = active?.otherUser?.name || "Chat";
  const otherId = active?.otherUser?.id || "";
  const otherRole = active?.otherUser?.role || "";

  const otherInitials = useMemo(() => {
    const parts = String(otherName || "").trim().split(/\s+/).filter(Boolean);
    const a = parts[0]?.[0] || "";
    const b = parts.length > 1 ? (parts[1]?.[0] || "") : (parts[0]?.[1] || "");
    return (a + b).toUpperCase() || "U";
  }, [otherName]);

  const openOtherProfile = () => {
    if (!otherId) return;
    const myRole = String(user?.role || "");
    if (myRole === "doctor") return navigate(`/doctor/patient/${encodeURIComponent(otherId)}`);
    if (myRole === "patient") return navigate(`/patient/doctors/${encodeURIComponent(otherId)}`);
  };

  const filteredConversations = useMemo(() => {
    const q = String(inboxQuery || "").trim().toLowerCase();
    if (!q) return conversations;
    return (conversations || []).filter((c) => {
      const name = String(c?.otherUser?.name || "").toLowerCase();
      const last = String(c?.lastMessage?.text || "").toLowerCase();
      return name.includes(q) || last.includes(q);
    });
  }, [conversations, inboxQuery]);

  const onPickConversation = (id) => {
    setSearchParams({ c: String(id) }, { replace: true });
  };

  const uploadAttachment = async () => {
    if (!file) return [];
    const clientErr = validateClientFile(file);
    if (clientErr) {
      setFileState({ uploading: false, error: clientErr, ok: "" });
      return [];
    }
    setFileState({ uploading: true, error: "", ok: "" });
    try {
      const res = await uploadReportFile(file);
      setFileState({ uploading: false, error: "", ok: "Attachment uploaded" });
      setFile(null);
      return res?.uploadedReportId ? [String(res.uploadedReportId)] : [];
    } catch (e) {
      setFileState({ uploading: false, error: parseApiError(e, "Upload failed"), ok: "" });
      return [];
    }
  };

  const sendMutation = useMutation({
    mutationFn: async () => {
      const uploadedReportIds = await uploadAttachment();
      if (socket && connected) {
        return new Promise((resolve, reject) => {
          socket.emit(
            "sendMessage",
            { receiverId: otherId, text: text.trim(), uploadedReportIds, messageType: "text" },
            (ack) => {
              if (ack?.ok) return resolve(ack?.message ?? ack);
              reject(new Error(String(ack?.error || "Send failed")));
            },
          );
        });
      }
      return messagingApi.sendMessage({ receiverId: otherId, text: text.trim(), uploadedReportIds, messageType: "text" });
    },
    onMutate: () => {
      setMsgError("");
    },
    onSuccess: () => {
      setText("");
      setTypingLocal(false);
      // eslint-disable-next-line no-void
      void typingMutation.mutate(false);
      qc.invalidateQueries({ queryKey: ["messages", activeConversationId] });
      qc.invalidateQueries({ queryKey: ["conversations", user?.role] });
    },
    onError: (err) => {
      setMsgError(parseApiError(err, "Send failed"));
    },
  });

  const submit = (e) => {
    e.preventDefault();
    if (!otherId) return;
    if (!text.trim() && !file) return;
    sendMutation.mutate();
  };

  const onScrollMessages = () => {
    const el = messagesContainerRef.current;
    if (!el) return;
    if (messagesQuery.isFetchingNextPage || !messagesQuery.hasNextPage) return;
    if (el.scrollTop <= 80) {
      preserveScrollRef.current = { prevScrollHeight: el.scrollHeight, prevScrollTop: el.scrollTop };
      messagesQuery.fetchNextPage();
    }
  };

  // IntersectionObserver based infinite scroll (more reliable than scrollTop threshold).
  useEffect(() => {
    const root = messagesContainerRef.current;
    const sentinel = topSentinelRef.current;
    if (!root || !sentinel) return;
    if (!messagesQuery.hasNextPage) return;

    const obs = new IntersectionObserver(
      (entries) => {
        const e = entries[0];
        if (!e?.isIntersecting) return;
        if (messagesQuery.isFetchingNextPage || !messagesQuery.hasNextPage) return;
        preserveScrollRef.current = { prevScrollHeight: root.scrollHeight, prevScrollTop: root.scrollTop };
        messagesQuery.fetchNextPage();
      },
      { root, rootMargin: "120px 0px 0px 0px", threshold: 0.01 },
    );

    obs.observe(sentinel);
    return () => obs.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConversationId, messagesQuery.hasNextPage, messagesQuery.isFetchingNextPage]);

  // Preserve viewport when older messages are prepended.
  useEffect(() => {
    const el = messagesContainerRef.current;
    const snap = preserveScrollRef.current;
    if (!el || !snap) return;
    const nextScrollHeight = el.scrollHeight;
    const delta = nextScrollHeight - snap.prevScrollHeight;
    el.scrollTop = snap.prevScrollTop + delta;
    preserveScrollRef.current = null;
  }, [messagesQuery.data?.pages?.length]);

  // On first load of a conversation, scroll to bottom.
  useEffect(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    // if we have at least one page and we're not fetching next-page, snap to bottom
    if (messagesQuery.data?.pages?.length && !messagesQuery.isFetchingNextPage) {
      el.scrollTop = el.scrollHeight;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConversationId, messagesQuery.data?.pages?.[0]?.items?.length]);

  const threadRows = useMemo(() => {
    /** @type {Array<{type:"day", key:string, label:string} | {type:"msg", key:string, msg:any}>} */
    const out = [];
    let lastDay = "";
    for (const m of messages) {
      const dayLabel = m?.createdAt ? formatDayLabel(m.createdAt) : "";
      const dayKey = dayLabel || "—";
      if (dayKey && dayKey !== lastDay) {
        out.push({ type: "day", key: `day:${dayKey}`, label: dayKey });
        lastDay = dayKey;
      }
      out.push({ type: "msg", key: `msg:${String(m?.id ?? Math.random())}`, msg: m });
    }
    return out;
  }, [messages]);

  const lastOutgoing = useMemo(() => {
    const mineId = String(user?.id || "");
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (String(m?.sender || "") === mineId) return m;
    }
    return null;
  }, [messages, user?.id]);

  const inboxRefreshing = conversationsQuery.isFetching && !conversationsQuery.isLoading;

  return (
    <>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-1">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-slate-900">Inbox</div>
              <div className="mt-1 text-xs text-slate-500">Patient ↔ Doctor secure chat</div>
            </div>
            <Button
              variant="ghost"
              fullWidth={false}
              onClick={() => void conversationsQuery.refetch()}
              disabled={conversationsQuery.isLoading}
              leftIcon={inboxRefreshing ? <Loader2 className="h-4 w-4 animate-spin text-indigo-600" aria-hidden /> : null}
            >
              Refresh
            </Button>
          </div>

          <div className="mt-3">
            <TextInput
              label={null}
              placeholder="Search chats…"
              value={inboxQuery}
              onChange={(e) => setInboxQuery(e.target.value)}
            />
          </div>

          {conversationsQuery.isLoading ? (
            <div className="mt-3 space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="rounded-2xl border border-slate-200 bg-white px-3 py-3">
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-10 w-10 rounded-2xl" />
                    <div className="min-w-0 flex-1">
                      <Skeleton className="h-3 w-40" />
                      <Skeleton className="mt-2 h-3 w-56" />
                    </div>
                    <Skeleton className="h-6 w-10 rounded-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : null}
          {conversationsQuery.error ? (
            <div className="mt-3">
              <EmptyState
                variant="error"
                icon={AlertCircle}
                title="Couldn't load inbox"
                description={parseApiError(conversationsQuery.error, "Failed to load conversations")}
                action={<Button onClick={() => void conversationsQuery.refetch()}>Retry</Button>}
              />
            </div>
          ) : null}

          {!conversationsQuery.isLoading && !conversationsQuery.error ? (
            <div className="mt-3 space-y-2">
              {filteredConversations.map((c) => {
                const activeRow = String(c.id) === String(activeConversationId);
                const lastText = c.lastMessage?.text ? String(c.lastMessage.text) : "";
                const unread = Number(c.unreadCount ?? 0) || 0;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onPickConversation(c.id)}
                    className={[
                      "w-full rounded-2xl border px-3 py-3 text-left transition-[transform,colors,box-shadow]",
                      activeRow ? "border-indigo-200 bg-indigo-50/40 shadow-sm" : "border-slate-200 bg-white hover:bg-slate-50 active:scale-[0.99] active:bg-slate-100",
                    ].join(" ")}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 truncate text-sm font-semibold text-slate-900">{c.otherUser?.name || "User"}</div>
                      {!activeRow && unread > 0 ? (
                        <span className="shrink-0 rounded-full bg-indigo-600 px-2 py-0.5 text-[11px] font-bold text-white">
                          {unread > 99 ? "99+" : String(unread)}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1 truncate text-xs text-slate-600">{lastText || "—"}</div>
                    <div className="mt-1 text-[11px] text-slate-500">{c.lastMessageAt ? formatTime(c.lastMessageAt) : ""}</div>
                  </button>
                );
              })}
              {conversations.length === 0 ? (
                <EmptyState title="No conversations yet" description="Start a chat from a patient/doctor profile page." />
              ) : null}
              {conversations.length > 0 && filteredConversations.length === 0 ? (
                <EmptyState title="No matches" description="Try a different name or message keyword." />
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-11 w-11 shrink-0 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-center text-sm font-black text-slate-700">
                {otherInitials}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="truncate text-sm font-semibold text-slate-900">{otherName}</div>
                  {otherRole ? (
                    <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-slate-600">
                      {otherRole}
                    </span>
                  ) : null}
                  {active && otherTyping ? (
                    <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-indigo-700">
                      Typing…
                    </span>
                  ) : null}
                </div>
                <div className="mt-0.5 truncate text-[11px] text-slate-500">
                  {active ? `Conversation: ${active.id}` : "Select a conversation"}
                </div>
              </div>
            </div>

            {active ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  fullWidth={false}
                  disabled={!otherId}
                  onClick={openOtherProfile}
                >
                  Open profile
                </Button>
                <Button
                  variant="ghost"
                  fullWidth={false}
                  onClick={() => {
                    qc.invalidateQueries({ queryKey: ["messages", activeConversationId] });
                    qc.invalidateQueries({ queryKey: ["conversations", user?.role] });
                  }}
                >
                  Refresh
                </Button>
                <Button
                  variant="ghost"
                  fullWidth={false}
                  onClick={() => {
                    const el = messagesContainerRef.current;
                    if (el) el.scrollTop = el.scrollHeight;
                  }}
                >
                  Latest
                </Button>
              </div>
            ) : null}
          </div>

          {messagesQuery.isLoading ? <div className="mt-4"><Loader label="Loading messages..." /></div> : null}
          {messagesQuery.error ? (
            <div className="mt-3">
              <EmptyState
                variant="error"
                icon={AlertCircle}
                title="Couldn't load messages"
                description={parseApiError(messagesQuery.error, "Failed to load messages")}
                action={<Button onClick={() => void messagesQuery.refetch()}>Retry</Button>}
              />
            </div>
          ) : null}
          {msgError ? (
            <div className="mt-3 rounded-xl border border-hb-danger-border bg-hb-danger-subtle px-3 py-2 text-sm font-medium text-hb-danger">{msgError}</div>
          ) : null}

          {!messagesQuery.isLoading && active ? (
            <div
              ref={messagesContainerRef}
              onScroll={onScrollMessages}
              className="mt-4 max-h-[55vh] overflow-auto rounded-3xl border border-slate-200 bg-slate-50/60 p-3"
            >
              <div ref={topSentinelRef} />
              {messagesQuery.isFetchingNextPage ? (
                <div className="pb-2">
                  <Loader label="Loading older messages..." />
                </div>
              ) : null}
              {threadRows.map((row) => {
                if (row.type === "day") {
                  return (
                    <div key={row.key} className="flex items-center justify-center py-2">
                      <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-600">
                        {row.label}
                      </span>
                    </div>
                  );
                }

                const m = row.msg;
                const mine = String(m.sender) === String(user?.id);
                const isLastOutgoing = mine && String(m?.id || "") === String(lastOutgoing?.id || "");
                const seen = mine && Boolean(m.isRead) && isLastOutgoing;
                return (
                  <div key={row.key} className={mine ? "flex justify-end py-1" : "flex justify-start py-1"}>
                    <div
                      className={[
                        "max-w-[85%] rounded-3xl border px-4 py-3 shadow-sm",
                        mine
                          ? "border-indigo-200 bg-gradient-to-b from-indigo-50 to-white"
                          : "border-slate-200 bg-white",
                      ].join(" ")}
                    >
                      {m.text ? (
                        <div className={["whitespace-pre-wrap text-sm", mine ? "text-slate-900" : "text-slate-900"].join(" ")}>
                          {m.text}
                        </div>
                      ) : null}
                      {Array.isArray(m.attachments) && m.attachments.length ? (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {m.attachments.map((a) => (
                            <button
                              key={String(a.publicId || a.url)}
                              type="button"
                              onClick={() => setPreviewAtt(a)}
                              className={[
                                "max-w-full truncate rounded-full border px-3 py-1 text-left text-[11px] font-bold transition-colors",
                                mine
                                  ? "border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-50"
                                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100",
                              ].join(" ")}
                            >
                              {a.originalName || a.mimeType || "Attachment"}
                            </button>
                          ))}
                        </div>
                      ) : null}
                      <div className="mt-2 flex items-center justify-between gap-3 text-[11px] text-slate-500">
                        <span className="font-medium">{m.createdAt ? formatTime(m.createdAt) : ""}</span>
                        {mine ? (
                          <span className={seen ? "font-semibold text-hb-success" : ""}>
                            {seen ? `Seen${m.readAt ? ` • ${formatTime(m.readAt)}` : ""}` : "Sent"}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
              {messages.length === 0 ? (
                <div className="py-8">
                  <EmptyState title="No messages yet" description="Send the first message to start the conversation." />
                </div>
              ) : null}
            </div>
          ) : null}

          {!active && !messagesQuery.isLoading ? (
            <div className="mt-6">
              <EmptyState title="Select a conversation" description="Pick a chat from the inbox to start messaging." />
            </div>
          ) : null}

          <AttachmentPreviewModal open={Boolean(previewAtt)} attachment={previewAtt} onClose={() => setPreviewAtt(null)} />

          {active ? (
            <form onSubmit={submit} className="mt-4 space-y-3">
              {fileState.error ? (
                <div className="rounded-xl border border-hb-danger-border bg-hb-danger-subtle px-3 py-2 text-sm font-medium text-hb-danger">{fileState.error}</div>
              ) : null}
              {fileState.ok ? (
                <div className="rounded-xl border border-hb-success-border bg-hb-success-subtle px-3 py-2 text-sm font-medium text-hb-success">{fileState.ok}</div>
              ) : null}
              <div className="rounded-3xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="flex items-start gap-3">
                  <textarea
                    rows={2}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    disabled={sendMutation.isPending || fileState.uploading}
                    className="min-h-[44px] w-full resize-none rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
                    placeholder="Type a message…"
                  />
                  <div className="shrink-0">
                    <Button
                      type="submit"
                      fullWidth={false}
                      loading={sendMutation.isPending || fileState.uploading}
                      disabled={(!text.trim() && !file) || sendMutation.isPending || fileState.uploading}
                    >
                      Send
                    </Button>
                  </div>
                </div>

                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <label className="block text-left">
                    <span className="mb-1 block text-xs font-bold uppercase tracking-widest text-slate-500">Attachment</span>
                    <input
                      type="file"
                      onChange={(e) => setFile(e.target.files?.[0] || null)}
                      className="w-full rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm"
                      disabled={sendMutation.isPending || fileState.uploading}
                    />
                  </label>
                  {file ? (
                    <div className="flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-slate-900">{file.name}</div>
                          <div className="mt-1 text-[11px] text-slate-600">
                            {(file.size / (1024 * 1024)).toFixed(2)} MB • {file.type || "file"}
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          fullWidth={false}
                          disabled={fileState.uploading || sendMutation.isPending}
                          onClick={() => {
                            setFile(null);
                            setFileState({ uploading: false, error: "", ok: "" });
                          }}
                        >
                          Remove
                        </Button>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                        <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 font-semibold">
                          Sent as secure report attachment
                        </span>
                        <button
                          type="button"
                          className="rounded-full border border-slate-200 bg-white px-2.5 py-1 font-semibold hover:bg-slate-50"
                          onClick={() => {
                            if (!file) return;
                            const url = URL.createObjectURL(file);
                            setPreviewAtt({ url, mimeType: file.type, originalName: file.name, sizeBytes: file.size });
                            window.setTimeout(() => URL.revokeObjectURL(url), 2000);
                          }}
                        >
                          Preview
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </form>
          ) : null}
        </div>
      </div>
    </>
  );
}

