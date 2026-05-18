import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Loader } from "../../components/Loader.jsx";
import { ChatBox } from "../../components/ChatBox.jsx";
import { fetchConversations } from "../../services/messagingApi.js";
import { searchDoctors } from "../../services/patientApi.js";
import { useAuth } from "../../context/useAuth.js";
import { TextInput } from "../../components/TextInput.jsx";
import { Button } from "../../components/Button.jsx";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";
import { Card, CardHeader, CardBody } from "../../components/Card.jsx";
import { EmptyState } from "../../components/EmptyState.jsx";
import { MessageSquare, Plus } from "lucide-react";
import { PageContainer } from "../../components/PageContainer.jsx";
import { SectionHeader } from "../../components/SectionHeader.jsx";

export function MessagingSection({ initialUser, onClearInitial }) {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedConvo, setSelectedConvo] = useState(null);

  const handleSelectConvo = (c) => {
    setSelectedConvo(c);
    setSearchParams({ c: c.id }, { replace: true });
  };

  const [showSearch, setShowSearch] = useState(false);
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);


  const handleSearch = async (val) => {
    setQuery(val);
    const q = val.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const items = await searchDoctors({ search: q, limit: 5 });
      setSearchResults(items);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const startNewChat = (doc) => {
    const docId = String(doc.userId || doc._id || "");
    const existing = conversations.find(c => String(c.otherUser?.id) === docId);
    if (existing) {
      handleSelectConvo(existing);
    } else {
      const tempObj = {
        id: `temp-${docId}`,
        otherUser: { id: docId, name: doc.name || doc.user?.name || "Doctor", role: "doctor" },
        isVirtual: true
      };
      setSelectedConvo(tempObj);
      setSearchParams({ c: tempObj.id }, { replace: true });
    }
    setShowSearch(false);
    setQuery("");
    setSearchResults([]);
  };

  const loadConversations = async () => {
    try {
      const items = await fetchConversations();
      setConversations(items);
      
      const cParam = searchParams.get("c");
      if (cParam) {
        const existing = items.find(c => String(c.id) === String(cParam));
        if (existing) setSelectedConvo(existing);
      } else if (initialUser && initialUser.userId) {
        const existing = items.find(c => String(c.otherUser?.id) === String(initialUser.userId));
        if (existing) {
          handleSelectConvo(existing);
        } else {
          const tempObj = {
            id: `temp-${initialUser.userId}`,
            otherUser: { id: initialUser.userId, name: initialUser.name, role: initialUser.role || "doctor" },
            isVirtual: true
          };
          setSelectedConvo(tempObj);
          setSearchParams({ c: tempObj.id }, { replace: true });
        }
        if (onClearInitial) onClearInitial();
      }
    } catch (e) {
      setError(parseApiError(e, "Failed to load conversations"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConversations();
  }, [initialUser, searchParams.get("c")]);

  return (
    <PageContainer className="space-y-5 animate-fade-in">
      <SectionHeader
        eyebrow="Messaging"
        title="Doctor Chats"
        subtitle="Ask questions, share updates, and keep your doctor informed."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-1 space-y-4">
        <Card>
          <CardHeader
            title="Your Conversations"
            subtitle="Pick a doctor to chat"
            actions={(
              <Button
                variant={showSearch ? "secondary" : "primary"}
                size="sm"
                fullWidth={false}
                onClick={() => setShowSearch(!showSearch)}
                leftIcon={!showSearch ? <Plus className="h-4 w-4" /> : null}
              >
                {showSearch ? "Cancel" : "New Chat"}
              </Button>
            )}
          />

          {showSearch && (
            <CardBody className="pt-4 pb-0 space-y-2">
              <TextInput 
                label={null}
                placeholder="Search doctors to chat..."
                value={query}
                onChange={(e) => handleSearch(e.target.value)}
              />
              {searching && <Loader label="Searching..." size="sm" />}
              <div className="space-y-1">
                {searchResults.map(d => (
                  <button 
                    key={d.userId || d._id}
                    onClick={() => startNewChat(d)}
                    className="w-full text-left p-3 rounded-xl hover:bg-slate-50 border border-slate-200 transition-all duration-200"
                  >
                    <div className="text-xs font-semibold text-slate-900">{d.name || d.user?.name}</div>
                    <div className="text-[10px] text-slate-500">{d.specialization || "Doctor"}</div>
                  </button>
                ))}
              </div>
            </CardBody>
          )}

          
          <CardBody className="pt-4">
            {loading ? <Loader label="Loading chats..." /> : null}
            {error ? <div className="text-sm text-rose-600">{error}</div> : null}
            
            <div className="space-y-2">
              {conversations.map((c) => (
                <button
                  key={c.id}
                  onClick={() => handleSelectConvo(c)}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl transition-all duration-200 border ${
                    selectedConvo?.id === c.id 
                      ? "border-indigo-200 bg-indigo-50 shadow-sm" 
                      : "border-transparent hover:bg-slate-50"
                  }`}
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-indigo-600 to-indigo-700 font-bold text-white">
                    {c.otherUser?.name?.charAt(0) || "?"}
                  </div>
                  <div className="flex-1 text-left min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {c.otherUser?.name || "Unknown"}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {c.lastMessage?.text || "No messages yet"}
                    </div>
                  </div>
                  {c.unreadCount > 0 && (
                    <div className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-indigo-600 text-white text-[10px] flex items-center justify-center font-extrabold">
                      {c.unreadCount > 99 ? "99+" : c.unreadCount}
                    </div>
                  )}
                </button>
              ))}
              {!loading && conversations.length === 0 && !showSearch && (
                <EmptyState
                  icon={MessageSquare}
                  title="No active conversations"
                  description="Start your first chat by searching for a doctor."
                  action={(
                    <Button variant="primary" size="md" fullWidth={false} onClick={() => setShowSearch(true)}>
                      Start your first chat
                    </Button>
                  )}
                />
              )}
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Main Chat Area */}
      <div className="lg:col-span-2">
        {selectedConvo ? (
          <ChatBox 
            conversationId={selectedConvo.id} 
            otherUser={selectedConvo.otherUser} 
            currentUserId={user?.id} 
          />
        ) : (
          <Card className="min-h-[520px] flex items-center justify-center">
            <CardBody className="w-full">
              <EmptyState
                icon={MessageSquare}
                title="No conversation selected"
                description="Select an existing chat or start a new one to begin messaging."
                action={!showSearch ? (
                  <Button variant="primary" size="md" fullWidth={false} onClick={() => setShowSearch(true)}>
                    New conversation
                  </Button>
                ) : null}
              />
            </CardBody>
          </Card>
        )}
      </div>
      </div>
    </PageContainer>
  );
}
