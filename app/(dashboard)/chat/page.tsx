"use client";

import { useEffect, useState, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { Send, Reply, X, SmilePlus, ArrowDown, Globe } from "lucide-react";
import { toast } from "sonner";
import { LocalTime } from "@/components/shared/LocalTime";
import { useTranslation } from "@/components/i18n/LanguageContext";

type ChatMessage = {
  id: string;
  user_id: string;
  message: string;
  created_at: string;
  parent_id?: string | null;
  reactions?: Record<string, string> | null;
  users?: {
    username: string;
    avatar_url?: string;
  } | null;
};

const EMOJIS = ["👍", "🔥", "❤️", "😂"];

function LinkifiedText({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return (
    <>
      {parts.map((part, i) =>
        /^https?:\/\//.test(part) ? (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 dark:text-blue-400 underline font-semibold break-all"
          >
            {part}
          </a>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}

export default function GlobalChatPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [activePopoverMsgId, setActivePopoverMsgId] = useState<string | null>(null);
  const [showScrollArrow, setShowScrollArrow] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const longPressTimer = useRef<NodeJS.Timeout | null>(null);
  const supabase = createClient();
  const { t } = useTranslation();

  const pressStart = useRef<{ x: number; y: number } | null>(null);
  const handlePointerDown = (msgId: string, e: React.PointerEvent) => {
    pressStart.current = { x: e.clientX, y: e.clientY };
    if (longPressTimer.current) clearTimeout(longPressTimer.current);
    longPressTimer.current = setTimeout(() => {
      setActivePopoverMsgId(msgId);
    }, 400);
  };
  const handlePointerMove = (e: React.PointerEvent) => {
    if (!pressStart.current) return;
    if (Math.abs(e.clientX - pressStart.current.x) > 10 ||
        Math.abs(e.clientY - pressStart.current.y) > 10) {
      handlePointerUpOrLeave();
    }
  };

  const handlePointerUpOrLeave = () => {
    if (longPressTimer.current) clearTimeout(longPressTimer.current);
  };

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    nearBottomRef.current = scrollHeight - scrollTop - clientHeight < 120;
    setShowScrollArrow(scrollHeight - scrollTop - clientHeight > 300);
  };

  const scrollToBottom = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  };

  useEffect(() => {
    async function loadData() {
      const { data: { session } } = await supabase.auth.getSession();
      setCurrentUserId(session?.user?.id ?? null);

      const { data, error } = await supabase
        .from("global_chat")
        .select(`
          id, user_id, message, created_at, parent_id, reactions,
          users:user_id(username, avatar_url)
        `)
        .order("created_at", { ascending: false })
        .limit(100);

      if (!error && data) {
        const formatted = data.map((msg) => ({
          ...msg,
          users: Array.isArray(msg.users) ? msg.users[0] : msg.users
        }));
        setMessages((formatted as ChatMessage[]).reverse());
      } else if (error) {
        console.error("fetchMessages error:", error);
      }
      setIsLoading(false);
    }
    loadData();

    const channel = supabase
      .channel("global-chat-channel")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "global_chat" },
        async (payload) => {
          if (payload.eventType === "INSERT") {
            const { data: userData } = await supabase
              .from("users")
              .select("username, avatar_url")
              .eq("id", payload.new.user_id)
              .single();

            const newMsg = {
              ...payload.new,
              users: userData || { username: "Unknown" }
            } as ChatMessage;

            setMessages((prev) => {
              if (prev.find((m) => m.id === newMsg.id)) return prev;
              return [...prev, newMsg];
            });
          } else if (payload.eventType === "UPDATE") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === payload.new.id
                  ? { ...m, reactions: payload.new.reactions }
                  : m
              )
            );
          } else if (payload.eventType === "DELETE") {
            setMessages((prev) => prev.filter((m) => m.id !== payload.old.id));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  const nearBottomRef = useRef(true);
  useEffect(() => {
    const el = scrollRef.current;
    if (el && nearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!newMessage.trim() || !currentUserId) return;

    const msgText = newMessage.trim();
    const parentId = replyingTo?.id || null;
    
    setNewMessage(""); 
    setReplyingTo(null);

    const { error } = await supabase
      .from("global_chat")
      .insert({ 
        user_id: currentUserId, 
        message: msgText,
        parent_id: parentId
      });

    if (error) {
      toast.error("Failed to send message.");
      setNewMessage(msgText); // revert
    }
  }

  async function toggleReaction(msgId: string, currentReactions: Record<string, string> | null, emoji: string) {
    if (!currentUserId) return;
    setActivePopoverMsgId(null);
    const newReactions = { ...(currentReactions || {}) };
    if (newReactions[currentUserId] === emoji) {
      delete newReactions[currentUserId];
    } else {
      newReactions[currentUserId] = emoji;
    }

    setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, reactions: newReactions } : m)));
    // Atomic RPC merge: whole-JSONB read-modify-write loses concurrent reactions.
    const removing = (currentReactions || {})[currentUserId] === emoji;
    const { data, error } = await supabase.rpc("set_chat_reaction", {
      p_message_id: msgId,
      p_emoji: removing ? null : emoji,
    });
    if (!error && data) {
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, reactions: data as Record<string, string> } : m)));
    }
    if (error) {
      toast.error("Reaction failed. It may need the latest database migration.");
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, reactions: currentReactions } : m)));
    }
  }

  function handleCopy(text: string) {
    navigator.clipboard.writeText(text);
    toast.success(t("chatCopied"));
    setActivePopoverMsgId(null);
  }

  return (
    <div className="flex flex-col w-full h-[calc(100dvh-11.5rem-env(safe-area-inset-bottom,0px))] min-h-[320px] relative bg-background -mx-2 px-2 sm:-mx-4 sm:px-4">
      {/* Header */}
      <div className="brutal shrink-0 bg-card p-3 sm:p-4 border-b-[3px] border-border z-10 sticky top-0 -mx-2 px-2 sm:-mx-4 sm:px-4">
        <h1 className="flex items-center gap-2 font-display font-black text-xl sm:text-2xl leading-tight">
          <Globe className="h-6 w-6 shrink-0" strokeWidth={2.5} aria-hidden="true" />
          {t("chatTitle")}
        </h1>
        <p className="text-xs font-bold text-muted-foreground mt-0.5 sm:mt-1">
          {t("chatSubtitle")}
        </p>
      </div>

      {/* Messages */}
      <div 
        ref={scrollRef} 
        onScroll={handleScroll}
        className="flex-1 min-h-0 overflow-y-auto py-4 space-y-5 pb-4 scroll-smooth -mx-2 px-2 sm:-mx-4 sm:px-4"
      >
        {isLoading ? (
          <div className="text-center font-bold text-muted-foreground mt-10 animate-pulse">{t("chatLoading")}</div>
        ) : messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center font-bold text-muted-foreground px-6">{t("chatEmpty")}</div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.user_id === currentUserId;
            
            // Render Avatar Logic
            const avatarContent = msg.users?.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element -- user avatar on Supabase Storage; lazy + fixed box
              <img src={msg.users.avatar_url} alt="" loading="lazy" className="w-full h-full object-cover" />
            ) : (
              <span>{msg.users?.username.charAt(0).toUpperCase() || "?"}</span>
            );

            // Group reactions
            const groupedReactions = Object.values(msg.reactions || {}).reduce((acc, emoji) => {
              acc[emoji] = (acc[emoji] || 0) + 1;
              return acc;
            }, {} as Record<string, number>);

            // Find parent message if reply
            const parentMsg = msg.parent_id ? messages.find((m) => m.id === msg.parent_id) : null;

            return (
              <div key={msg.id} className={`flex w-full gap-2 ${isMe ? "justify-end" : "justify-start"}`}>
                {!isMe && (
                  <div className="w-8 h-8 mt-4 rounded-full border border-black shadow-[1px_1px_0px_0px_rgba(0,0,0,1)] bg-zinc-200 flex items-center justify-center font-black text-xs shrink-0 overflow-hidden">
                    {avatarContent}
                  </div>
                )}
                
                <div className={`flex flex-col w-full max-w-[85%] sm:max-w-[70%] ${isMe ? "items-end" : "items-start"}`}>
                  {!isMe && (
                    <span className="text-xs font-bold text-muted-foreground mb-1 ml-1">
                      {msg.users?.username || "Unknown"}
                    </span>
                  )}
                  
                  {parentMsg && (
                    <div className="text-[10px] bg-black/5 dark:bg-white/10 px-2 py-1 rounded-md mb-1 w-full truncate border-l-2 border-black/20 font-medium">
                      {t("chatReplyingTo")} <span className="font-bold">{parentMsg.users?.username}</span>: {parentMsg.message}
                    </div>
                  )}

                  <div className="relative group flex items-center gap-2">
                    {isMe && (
                      <div className="opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                        <button onClick={() => setReplyingTo(msg)} className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-zinc-200 dark:hover:bg-zinc-800" aria-label="Reply">
                          <Reply className="w-5 h-5 text-muted-foreground" />
                        </button>
                      </div>
                    )}
                    <div
                      onPointerDown={(e) => handlePointerDown(msg.id, e)}
                      onPointerMove={handlePointerMove}
                      onPointerCancel={handlePointerUpOrLeave}
                      onPointerUp={handlePointerUpOrLeave}
                      onPointerLeave={handlePointerUpOrLeave}
                      onContextMenu={(e) => {
                        // Prevent native context menu on long press on mobile
                        if (window.matchMedia("(max-width: 768px)").matches) {
                          e.preventDefault();
                        }
                      }}
                      className={`brutal px-3 py-2 text-sm font-medium relative select-none ${
                        isMe ? "bg-lime text-lime-foreground rounded-2xl rounded-tr-sm" : "bg-white text-zinc-900 rounded-2xl rounded-tl-sm dark:text-zinc-900"
                      }`}
                      style={{ wordBreak: "break-word" }}
                    >
                      <LinkifiedText text={msg.message} />
                      
                      {/* Reactions Popover Button attached to bubble */}
                      {currentUserId && (
                        <button 
                          onClick={() => setActivePopoverMsgId(activePopoverMsgId === msg.id ? null : msg.id)}
                          aria-label="React to message"
                          className={`absolute -bottom-3 ${isMe ? "-left-3" : "-right-3"} min-w-[44px] min-h-[44px] bg-white border border-black rounded-full flex items-center justify-center shadow-[1px_1px_0px_0px_rgba(0,0,0,1)] opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity z-10`}
                        >
                          <SmilePlus className="w-4 h-4 text-zinc-700" />
                        </button>
                      )}

                      {/* Unified Popover Menu */}
                      {activePopoverMsgId === msg.id && (
                        <div className={`absolute -bottom-24 ${isMe ? "right-0 origin-top-right mx-2" : "left-0 origin-top-left mx-2"} bg-white border-2 border-black rounded-lg shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] p-2 flex flex-col gap-2 z-50 w-40 animate-in fade-in zoom-in duration-200`}>
                          <div className="flex justify-between px-1">
                            {EMOJIS.map((emoji) => (
                              <button
                                key={emoji}
                                onClick={(e) => { e.stopPropagation(); toggleReaction(msg.id, msg.reactions || null, emoji); }}
                                aria-label={`React with ${emoji}`}
                                className="hover:bg-zinc-200 rounded min-w-[44px] min-h-[44px] text-lg transition-transform hover:scale-125"
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                          <div className="h-[2px] w-full bg-border" />
                          <button
                            onClick={(e) => { e.stopPropagation(); setReplyingTo(msg); setActivePopoverMsgId(null); }}
                            className="flex min-h-[44px] items-center gap-2 text-sm font-bold text-left px-2 py-1.5 hover:bg-zinc-100 rounded-md transition-colors"
                          >
                            {t("chatReply")}
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); handleCopy(msg.message); }}
                            className="flex min-h-[44px] items-center gap-2 text-sm font-bold text-left px-2 py-1.5 hover:bg-zinc-100 rounded-md transition-colors"
                          >
                            {t("chatCopy")}
                          </button>
                        </div>
                      )}
                    </div>
                    {!isMe && (
                      <div className="opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                        <button onClick={() => setReplyingTo(msg)} className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-zinc-200 dark:hover:bg-zinc-800" aria-label="Reply">
                          <Reply className="w-5 h-5 text-muted-foreground" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[11px] font-bold text-muted-foreground">
                      <LocalTime iso={msg.created_at} format="timestamp" />
                    </span>
                  </div>
                  
                  {Object.keys(groupedReactions).length > 0 && (
                    <div className={`flex gap-1 mt-1 flex-wrap ${isMe ? "justify-end" : "justify-start"}`}>
                      {Object.entries(groupedReactions).map(([emoji, count]) => (
                        <button 
                          key={emoji} 
                          onClick={() => toggleReaction(msg.id, msg.reactions || null, emoji)}
                          className={`bg-zinc-100 text-zinc-900 border border-black rounded-md px-1.5 py-0.5 text-xs inline-flex items-center gap-1 shadow-[1px_1px_0px_0px_rgba(0,0,0,1)] hover:bg-zinc-200 ${
                            msg.reactions?.[currentUserId!] === emoji ? "bg-zinc-300" : ""
                          }`}
                        >
                          {emoji} <span className="font-bold">{count}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Floating Scroll to Bottom Arrow */}
      {showScrollArrow && (
        <button
          onClick={scrollToBottom}
          className="absolute bottom-24 right-4 z-30 brutal flex w-12 h-12 items-center justify-center rounded-full bg-white border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] text-black hover:bg-zinc-100"
          aria-label="Scroll to bottom"
        >
          <ArrowDown className="h-6 w-6" />
        </button>
      )}

      {/* Input */}
      <div className="sticky bottom-0 left-0 right-0 bg-background border-t-[3px] border-border z-20 -mx-2 px-2 sm:-mx-4 sm:px-4 pb-safe">
        <div className="mb-3 px-3 pt-2">
          {replyingTo && (
            <div className="flex items-center justify-between bg-muted border-b border-border p-2 text-xs font-semibold text-foreground">
              <span>{t("chatReplyingTo")} {replyingTo.users?.username}</span>
              <button onClick={() => setReplyingTo(null)} aria-label="Cancel reply" className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-zinc-200 rounded-full">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          <form onSubmit={handleSend} className="flex gap-2 p-2">
            <input
              type="text"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder={currentUserId ? t("chatPlaceholder") : t("chatSignInPrompt")}
              disabled={!currentUserId}
              aria-label={t("chatPlaceholder")}
              className="brutal flex-1 min-w-0 min-h-[48px] rounded-xl px-3 py-2 text-base font-medium focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50"
              maxLength={500}
            />
            <button
              type="submit"
              disabled={!currentUserId || !newMessage.trim()}
              className="brutal-press flex items-center justify-center rounded-xl bg-primary text-primary-foreground w-12 h-12 flex-shrink-0 disabled:opacity-50 disabled:pointer-events-none"
              aria-label="Send message"
            >
              <Send className="w-5 h-5" strokeWidth={2.5} />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
