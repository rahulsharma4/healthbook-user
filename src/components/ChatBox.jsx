import { useState, useEffect, useMemo, useRef } from "react";
import { Loader } from "./Loader.jsx";
import { Button } from "./Button.jsx";
import {
  fetchMessages,
  setTypingIndicator,
  getTypingIndicator,
  markConversationRead,
  uploadChatFile
} from "../services/messagingApi.js";
import { getApiErrorMessage as parseApiError } from "../utils/apiError.js";
import { useSocket } from "../realtime/SocketContext.jsx";

function MessageBubble({ m, isMe, searchTerm }) {
  const isMeeting = m.messageType === "meeting_link";
  const isMedia = m.messageType === "media";
  const time = new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const renderText = (text) => {
    if (!searchTerm || !text) return text;
    const parts = text.split(new RegExp(`(${searchTerm})`, 'gi'));
    return parts.map((part, i) => 
      part.toLowerCase() === searchTerm.toLowerCase() 
        ? <mark key={i} className="bg-yellow-300 text-slate-900 rounded-sm px-0.5">{part}</mark> 
        : part
    );
  };

  return (
    <div className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[85%] sm:max-w-[70%] px-4 py-3 rounded-2xl text-sm shadow-sm transition-all ${
        isMe 
          ? "bg-indigo-600 text-white rounded-tr-none" 
          : "bg-white text-slate-900 border border-slate-200 rounded-tl-none"
      }`}>
        {isMeeting ? (
          <div className="space-y-3">
             <div className="flex items-center gap-2">
                <div className={`p-1.5 rounded-full ${isMe ? 'bg-indigo-500' : 'bg-indigo-50'}`}>
                   <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                </div>
                <span className="font-bold">Consultation Link</span>
             </div>
             <p className="text-[11px] opacity-80">{renderText(m.text)}</p>
             <a 
              href={m.text} 
              target="_blank" 
              className={`block w-full py-2 text-center rounded-xl font-bold text-xs transition-all ${
                isMe ? 'bg-white text-indigo-600 hover:bg-slate-50' : 'bg-indigo-600 text-white hover:bg-indigo-700'
              }`}
             >
               Join Now
             </a>
          </div>
        ) : isMedia ? (
          <div className="space-y-2">
            {m.attachments?.map((at, i) => (
              <div key={i} className="group relative">
                {at.mimeType?.startsWith("image/") ? (
                  <img src={at.url} alt={at.originalName} className="rounded-xl max-h-60 w-full object-cover border border-slate-100" />
                ) : (
                  <div className={`p-3 rounded-xl border flex items-center gap-3 ${isMe ? 'bg-indigo-500 border-indigo-400' : 'bg-slate-50 border-slate-100'}`}>
                    <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold truncate">{renderText(at.originalName)}</div>
                      <div className="text-[9px] opacity-60 uppercase">{(at.sizeBytes / 1024).toFixed(0)} KB • {at.mimeType?.split('/')[1]}</div>
                    </div>
                  </div>
                )}
                <a 
                  href={at.url?.replace("/upload/", "/upload/fl_attachment/")} 
                  download={at.originalName}
                  target="_blank" 
                  rel="noreferrer"
                  className="absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity rounded-xl"
                  title={`Download ${at.originalName}`}
                >
                  <div className="bg-white/90 p-2 rounded-full shadow-lg">
                    <svg className="w-6 h-6 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                  </div>
                </a>
              </div>
            ))}
            {m.text && <p>{renderText(m.text)}</p>}
          </div>
        ) : (
          <div>{renderText(m.text)}</div>
        )}
        <div className={`mt-1.5 text-[9px] font-bold ${isMe ? "text-indigo-200" : "text-slate-400"}`}>
          {time}
        </div>
      </div>
    </div>
  );
}

export function ChatBox({ conversationId, otherUser, currentUserId }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [otherTyping, setOtherTyping] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [blocked, setBlocked] = useState({ on: false, reason: "" });
  const scrollRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const fileRef = useRef(null);
  const audioRef = useRef(null);
  const { socket, connected } = useSocket();

  useEffect(() => {
    audioRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2358/2358-preview.mp3");
    audioRef.current.volume = 0.5;
  }, []);

  const isVirtual = String(conversationId).startsWith("temp-");
  const canUseSocket = Boolean(socket && connected && !isVirtual);

  const sortedMessages = useMemo(() => {
    return (messages ?? []).slice().sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  }, [messages]);

  const loadMessages = async (isFirst = false) => {
    if (isVirtual) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetchMessages(conversationId, { limit: 100 });
      const sorted = (res.items ?? []).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      
      setMessages((prev) => {
        if (!isFirst && sorted.length > prev.length) {
          const latest = sorted[sorted.length - 1];
          if (String(latest.sender) !== String(currentUserId)) {
             audioRef.current?.play().catch(() => {});
          }
        }
        return sorted;
      });
      if (isFirst) {
        setTimeout(() => scrollToBottom(), 150);
        try {
          if (socket && connected) socket.emit("messageRead", { conversationId });
        } catch {}
        await markConversationRead(conversationId);
      }
    } catch (e) {
      setError(parseApiError(e, "Failed to load messages"));
    } finally {
      setLoading(false);
    }
  };

  const scrollToBottom = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  };

  useEffect(() => {
    if (isVirtual) { setMessages([]); setLoading(false); return; }
    setLoading(true);
    loadMessages(true);

    // Join socket room for real-time updates (preferred).
    if (socket && connected) {
      try {
        socket.emit("joinConversation", { conversationId });
      } catch {}
    }

    // Fallback polling only when disconnected (and not when tab is hidden).
    const msgInterval = window.setInterval(() => {
      if (socket && connected) return;
      if (typeof document !== "undefined" && document.hidden) return;
      void loadMessages();
    }, 5000);

    const typingInterval = window.setInterval(async () => {
      if (socket && connected) return;
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        const typing = await getTypingIndicator(conversationId);
        setOtherTyping(Boolean(typing));
      } catch {
        // ignore
      }
    }, 3000);

    return () => { clearInterval(msgInterval); clearInterval(typingInterval); };
  }, [conversationId, socket, connected]);

  // Socket listeners: new messages + typing indicator (no polling when connected).
  useEffect(() => {
    if (!socket || !connected || isVirtual) return;

    const onNewMessage = (payload) => {
      const cid = String(payload?.conversationId || payload?.message?.conversationId || "");
      if (String(cid) !== String(conversationId)) return;
      const msg = payload?.message;
      if (!msg) {
        void loadMessages();
        return;
      }
      setMessages((prev) => {
        const items = Array.isArray(prev) ? prev : [];
        if (items.some((m) => String(m?.id || m?._id) === String(msg?.id || msg?._id))) return items;
        // Play sound for incoming (not mine)
        if (String(msg?.sender) !== String(currentUserId)) {
          audioRef.current?.play().catch(() => {});
        }
        return [...items, msg];
      });
      window.setTimeout(scrollToBottom, 50);
    };

    const onTyping = (payload) => {
      const cid = String(payload?.conversationId || "");
      if (String(cid) !== String(conversationId)) return;
      setOtherTyping(Boolean(payload?.isTyping));
    };

    const onMessageRead = (payload) => {
      const cid = String(payload?.conversationId || "");
      if (String(cid) !== String(conversationId)) return;
      const readerId = String(payload?.userId || "");
      // If the other user read messages, update our outgoing "seen" flags by refetching.
      if (readerId && String(readerId) !== String(currentUserId)) {
        void loadMessages();
      }
    };

    const onDelivered = (payload) => {
      const cid = String(payload?.conversationId || "");
      if (String(cid) !== String(conversationId)) return;
      const deliveredBy = String(payload?.userId || "");
      if (!deliveredBy || deliveredBy === String(currentUserId)) return;
      // Refresh so sent messages reflect deliveredAt when available.
      void loadMessages();
    };

    socket.on("new_message", onNewMessage);
    socket.on("typing", onTyping);
    socket.on("message_read", onMessageRead);
    socket.on("message_delivered", onDelivered);
    return () => {
      socket.off("new_message", onNewMessage);
      socket.off("typing", onTyping);
      socket.off("message_read", onMessageRead);
      socket.off("message_delivered", onDelivered);
    };
  }, [socket, connected, conversationId, currentUserId, isVirtual]);


  const handleSend = async (e) => {
    if (e) e.preventDefault();
    if (blocked.on) return;
    if (!input.trim() || sending || uploading) return;

    setSending(true);
    try {
      const text = input.trim();
      const msg = await (async () => {
        if (socket && connected && !isVirtual) {
          return await new Promise((resolve, reject) => {
            socket.emit("sendMessage", { receiverId: otherUser.id, text, messageType: "text" }, (ack) => {
              if (ack?.ok && ack?.message) return resolve(ack.message);
              if (ack?.ok && ack?.message?.message) return resolve(ack.message.message);
              return reject(new Error(String(ack?.error || "Send failed")));
            });
          });
        }
        const { sendMessage } = await import("../services/messagingApi.js");
        return await sendMessage({ receiverId: otherUser.id, text, messageType: "text" });
      })();

      setMessages((prev) => {
        const items = Array.isArray(prev) ? prev : [];
        if (items.some((m) => String(m?.id || m?._id) === String(msg?.id || msg?._id))) return items;
        return [...items, msg];
      });
      setInput("");
      setTimeout(() => scrollToBottom(), 50);
      if (!isVirtual) {
        if (socket && connected) socket.emit("typing:stop", { conversationId });
        else await setTypingIndicator(conversationId, false);
      }
    } catch (e) {
      const status = e?.response?.status;
      if (status === 402) {
        setBlocked({ on: true, reason: parseApiError(e, "Messaging locked until payment is completed.") });
        return;
      }
      alert(parseApiError(e, "Failed to send message"));
    } finally {
      setSending(false);
    }
  };

  const handleVideoCall = async () => {
    if (blocked.on) return;
    if (!window.confirm(`Start a video call with ${otherUser.name}?`)) return;
    setSending(true);
    try {
      const link = `https://meet.jit.si/HealthBook-${Date.now()}#config.disableDeepLinking=true`;
      const msg = await (async () => {
        if (socket && connected && !isVirtual) {
          return await new Promise((resolve, reject) => {
            socket.emit("sendMessage", { receiverId: otherUser.id, text: link, messageType: "meeting_link" }, (ack) => {
              if (ack?.ok && ack?.message) return resolve(ack.message);
              return reject(new Error(String(ack?.error || "Send failed")));
            });
          });
        }
        const { sendMessage } = await import("../services/messagingApi.js");
        return await sendMessage({ receiverId: otherUser.id, text: link, messageType: "meeting_link" });
      })();
      setMessages((prev) => {
        const items = Array.isArray(prev) ? prev : [];
        if (items.some((m) => String(m?.id || m?._id) === String(msg?.id || msg?._id))) return items;
        return [...items, msg];
      });
      setTimeout(() => scrollToBottom(), 50);
      window.open(link, '_blank');
    } catch (e) {
      const status = e?.response?.status;
      if (status === 402) {
        setBlocked({ on: true, reason: parseApiError(e, "Messaging locked until payment is completed.") });
        return;
      }
      alert(parseApiError(e, "Failed to send call link"));
    } finally {
      setSending(false);
    }
  };

  const handleFileUpload = async (e) => {
    if (blocked.on) return;
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const upload = await uploadChatFile(file);
      const msg = await (async () => {
        const payload = {
          receiverId: otherUser.id,
          text: `Sent a file: ${file.name}`,
          messageType: "media",
          uploadedReportIds: [upload.uploadedReportId],
        };
        if (socket && connected && !isVirtual) {
          return await new Promise((resolve, reject) => {
            socket.emit("sendMessage", payload, (ack) => {
              if (ack?.ok && ack?.message) return resolve(ack.message);
              return reject(new Error(String(ack?.error || "Send failed")));
            });
          });
        }
        const { sendMessage } = await import("../services/messagingApi.js");
        return await sendMessage(payload);
      })();
      setMessages((prev) => {
        const items = Array.isArray(prev) ? prev : [];
        if (items.some((m) => String(m?.id || m?._id) === String(msg?.id || msg?._id))) return items;
        return [...items, msg];
      });
      setTimeout(() => scrollToBottom(), 50);
    } catch (e) {
      const status = e?.response?.status;
      if (status === 402) {
        setBlocked({ on: true, reason: parseApiError(e, "Messaging locked until payment is completed.") });
        return;
      }
      alert(parseApiError(e, "Upload failed"));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleInputChange = (e) => {
    setInput(e.target.value);
    if (!isVirtual) {
      if (socket && connected) socket.emit("typing:start", { conversationId });
      else void setTypingIndicator(conversationId, true);
    }
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      if (!isVirtual) {
        if (socket && connected) socket.emit("typing:stop", { conversationId });
        else void setTypingIndicator(conversationId, false);
      }
    }, 3000);
  };

  if (loading) return <div className="p-8 text-center"><Loader label="Loading chat..." /></div>;

  return (
    <div className="flex flex-col h-[600px] bg-slate-50 rounded-3xl border border-slate-200 shadow-2xl overflow-hidden">
      {blocked.on ? (
        <div className="px-6 py-4 border-b border-amber-200 bg-amber-50">
          <div className="text-xs font-black uppercase tracking-wider text-amber-800">Messaging locked</div>
          <div className="mt-1 text-sm text-amber-900 font-semibold">{blocked.reason || "Complete payment to message your doctor/patient."}</div>
          <div className="mt-3 flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              fullWidth={false}
              onClick={() => {
                // Navigate user to appointments to complete payment.
                window.location.href = String(window.location.pathname || "").startsWith("/doctor")
                  ? "/doctor/appointments"
                  : "/patient/appointments";
              }}
            >
              Go to appointments
            </Button>
            <Button variant="outline" size="sm" fullWidth={false} onClick={() => setBlocked({ on: false, reason: "" })}>
              Dismiss
            </Button>
          </div>
        </div>
      ) : null}
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-200 bg-white">
        <div className="flex items-center justify-between h-10">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600 flex items-center justify-center text-white text-sm font-bold shadow-lg shadow-indigo-100">
              {otherUser?.name?.charAt(0) || "U"}
            </div>
            {!showSearch && (
              <div>
                <div className="text-sm font-bold text-slate-900">{otherUser?.name || "User"}</div>
                <div className="flex items-center gap-2">
                   <span className={`w-1.5 h-1.5 rounded-full ${otherTyping ? 'bg-indigo-500 animate-pulse' : 'bg-slate-300'}`}></span>
                   <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">{otherTyping ? 'Typing...' : otherUser?.role || ""}</span>
                </div>
              </div>
            )}
          </div>
          
          <div className="flex items-center gap-2">
             {showSearch && (
               <div className="flex items-center bg-slate-100 rounded-xl px-3 py-1.5 border border-slate-200 w-48 sm:w-64 transition-all">
                  <svg className="w-4 h-4 text-slate-400 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                  <input 
                    type="text" 
                    value={searchTerm} 
                    onChange={e => setSearchTerm(e.target.value)}
                    placeholder="Search messages..."
                    autoFocus
                    className="bg-transparent text-xs outline-none w-full"
                  />
                  <button onClick={() => { setShowSearch(false); setSearchTerm(""); }} className="text-slate-400 hover:text-slate-600 ml-2">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
                  </button>
               </div>
             )}
             {!showSearch && (
               <>
                 <Button
                   variant="ghost"
                   size="md"
                   iconOnly
                   fullWidth={false}
                   onClick={() => setShowSearch(true)}
                   title="Search messages"
                   leftIcon={(
                     <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                   )}
                 >
                   Search
                 </Button>
                 <Button
                   variant="ghost"
                   size="md"
                   iconOnly
                   fullWidth={false}
                   onClick={handleVideoCall}
                   title="Video consultation"
                   leftIcon={(
                     <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                   )}
                 >
                   Video
                 </Button>
                 <Button
                   variant="ghost"
                   size="md"
                   iconOnly
                   fullWidth={false}
                   onClick={() => fileRef.current?.click()}
                   title="Attach file"
                   leftIcon={(
                     <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" /></svg>
                   )}
                 >
                   Attach
                 </Button>
               </>
             )}
          </div>
        </div>
      </div>

      <input type="file" ref={fileRef} onChange={handleFileUpload} className="hidden" />

      {/* Messages Area */}
      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-6 space-y-6 scroll-smooth"
      >
        {sortedMessages.map((m) => (
          <MessageBubble 
            key={m.id} 
            m={m} 
            isMe={String(m.sender) === String(currentUserId)} 
            searchTerm={searchTerm} 
          />
        ))}
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-slate-400 space-y-3">
             <div className="p-4 rounded-full bg-white border border-slate-100"><svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg></div>
             <p className="text-sm font-medium">Say hello to {otherUser?.name}!</p>
          </div>
        )}
        {uploading && (
          <div className="flex justify-end">
            <div className="bg-emerald-50 text-emerald-700 px-4 py-2 rounded-2xl text-xs font-bold flex items-center gap-2 border border-emerald-100">
               <span className="w-3 h-3 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin"></span>
               Uploading file...
            </div>
          </div>
        )}
      </div>

      {/* Footer / Input */}
      <form onSubmit={handleSend} className="p-4 border-t border-slate-200 bg-white">
        <div className="flex gap-3 bg-slate-100 p-1.5 rounded-2xl border border-slate-200/50">
          <input
            type="text"
            value={input}
            onChange={handleInputChange}
            placeholder="Type your message..."
            className="flex-1 bg-transparent px-4 py-2 text-sm focus:outline-none"
          />
          <Button
            type="submit"
            fullWidth={false}
            size="md"
            loading={sending}
            loadingText=""
            disabled={!input.trim() || sending || uploading}
            className="px-5 shrink-0"
          >
            Send
          </Button>
        </div>
      </form>
    </div>
  );
}
