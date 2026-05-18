import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Loader } from "../../components/Loader.jsx";
import { ChatBox } from "../../components/ChatBox.jsx";
import { fetchConversations } from "../../services/messagingApi.js";
import { searchPatientsForDoctor } from "../../services/doctorApi.js";
import { useAuth } from "../../context/useAuth.js";
import { TextInput } from "../../components/TextInput.jsx";
import { getApiErrorMessage as parseApiError } from "../../utils/apiError.js";
import { Card, CardHeader, CardBody } from "../../components/Card.jsx";
import { EmptyState } from "../../components/EmptyState.jsx";
import { MessageSquare, Plus } from "lucide-react";
import { Button } from "../../components/Button.jsx";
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
      const items = await searchPatientsForDoctor({ search: q, limit: 5 });
      setSearchResults(items);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const startNewChat = (pat) => {
    const patId = String(pat.userId || pat._id || "");
    const existing = conversations.find(c => String(c.otherUser?.id) === patId);
    if (existing) {
      handleSelectConvo(existing);
    } else {
      const tempObj = {
        id: `temp-${patId}`,
        otherUser: { id: patId, name: pat.name || pat.user?.name || "Patient", role: "patient" },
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
            id: `temp-${initialUser.userId}`, // Dummy ID to trigger ChatBox
            otherUser: { id: initialUser.userId, name: initialUser.name, role: initialUser.role || "patient" },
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
        title="Patient Chats"
        subtitle="Start a new chat or continue existing conversations."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-1 space-y-3">
          <Card>
            <CardHeader
              title="Conversations"
              subtitle="Select a patient to view messages"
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
                  placeholder="Search patient..."
                  value={query}
                  onChange={(e) => handleSearch(e.target.value)}
                />
                {searching && <Loader label="Searching..." size="sm" />}
                <div className="space-y-1">
                  {searchResults.map(p => (
                    <button 
                      key={p.userId || p._id}
                      onClick={() => startNewChat(p)}
                      className="w-full text-left p-3 rounded-xl hover:bg-slate-50 border border-slate-200 transition-all duration-200"
                    >
                      <div className="text-xs font-semibold text-slate-900">{p.name || p.user?.name}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">{p.email || "Patient"}</div>
                    </button>
                  ))}
                </div>
              </CardBody>
            )}

            
            <CardBody className="pt-4">
              {loading ? <Loader label="Loading chats..." /> : null}
              {error ? <div className="text-sm text-rose-600">{error}</div> : null}

              <div className="space-y-1">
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
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-700 text-xs font-semibold text-white">
                      {c.otherUser?.name?.charAt(0) || "?"}
                    </div>
                    <div className="flex-1 text-left min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {c.otherUser?.name || "Patient"}
                      </div>
                      <div className="text-[10px] text-slate-500 font-medium">Patient</div>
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
                    title="No conversations yet"
                    description="Start a new chat by searching for a patient."
                    action={(
                      <Button variant="primary" size="md" fullWidth={false} onClick={() => setShowSearch(true)}>
                        Start a conversation
                      </Button>
                    )}
                  />
                )}
              </div>
            </CardBody>
          </Card>
        </div>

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
                  title="Select a conversation"
                  description="Choose a patient from the list, or start a new chat."
                  action={!showSearch ? (
                    <Button variant="primary" size="md" fullWidth={false} onClick={() => setShowSearch(true)}>
                      Find patient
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
