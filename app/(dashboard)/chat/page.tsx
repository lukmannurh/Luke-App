"use client";

import { useEffect, useMemo, useState, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { cacheGet, cacheSet } from "@/lib/client-cache";
import { fetchPublicProfiles, profileOrUnknown } from "@/lib/public-profiles";
import { Send, X, ArrowDown, Globe, Reply, Copy, Trash2 } from "lucide-react";
import { toast } from "sonner";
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
            className="text-blue-700 dark:text-sky-300 underline break-all"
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

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function dayLabel(iso: string, lang: string) {
  const d = new Date(iso);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return lang === "id" ? "Hari ini" : "Today";
  if (sameDay(d, yesterday)) return lang === "id" ? "Kemarin" : "Yesterday";
  return d.toLocaleDateString(lang === "id" ? "id-ID" : "en-US", {
    day: "numeric",
    month: "short",
    year: d.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}

function timeLabel(iso: string, lang: string) {
  return new Date(iso).toLocaleTimeString(lang === "id" ? "id-ID" : "en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: lang !== "id",
  });
}

export default function GlobalChatPage() {
  const [messages, setMessages] = useState<ChatMessage[]>(() => cacheGet<ChatMessage[]>("chat-messages") ?? []);
  const [newMessage, setNewMessage] = useState("");
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(() => !cacheGet("chat-messages"));
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [activePopoverMsgId, setActivePopoverMsgId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [myUsername, setMyUsername] = useState<string | null>(null);
  const [showScrollArrow, setShowScrollArrow] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const longPressTimer = useRef<NodeJS.Timeout | null>(null);
  const supabase = useMemo(() => createClient(), []);
  const { t, language } = useTranslation();

  const pressStart = useRef<{ x: number; y: number } | null>(null);
  const longPressedRef = useRef(false);
  const handlePointerDown = (msgId: string, e: React.PointerEvent) => {
    pressStart.current = { x: e.clientX, y: e.clientY };
    if (longPressTimer.current) clearTimeout(longPressTimer.current);
    longPressedRef.current = false;
    longPressTimer.current = setTimeout(() => {
      longPressedRef.current = true;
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

  const nearBottomRef = useRef(true);
  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    nearBottomRef.current = scrollHeight - scrollTop - clientHeight < 120;
    setShowScrollArrow(scrollHeight - scrollTop - clientHeight > 300);
    setActivePopoverMsgId(null);
  };

  const scrollToBottom = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
    }
  };

  // Close the action bar on outside tap or Escape.
  useEffect(() => {
    if (!activePopoverMsgId) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest("[data-chat-actions]")) setActivePopoverMsgId(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActivePopoverMsgId(null);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [activePopoverMsgId]);

  useEffect(() => {
    async function loadData() {
      const { data: { session } } = await supabase.auth.getSession();
      setCurrentUserId(session?.user?.id ?? null);
      if (session?.user?.id) {
        const mineProfile = await fetchPublicProfiles(supabase, [session.user.id]);
        setMyUsername(mineProfile.get(session.user.id)?.username ?? null);
      }

      const { data, error } = await supabase
        .from("global_chat")
        .select("id, user_id, message, created_at, parent_id, reactions")
        .order("created_at", { ascending: false })
        .limit(100);

      if (!error && data) {
        const profiles = await fetchPublicProfiles(supabase, data.map((m) => m.user_id));
        const formatted = data.map((msg) => ({
          ...msg,
          users: profileOrUnknown(profiles, msg.user_id),
        }));
        const ordered = (formatted as ChatMessage[]).reverse();
        cacheSet("chat-messages", ordered);
        setMessages(ordered);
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
            const profiles = await fetchPublicProfiles(supabase, [payload.new.user_id]);
            const userData = profileOrUnknown(profiles, payload.new.user_id);

            const newMsg = {
              ...payload.new,
              users: userData
            } as unknown as ChatMessage;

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

  useEffect(() => {
    const el = scrollRef.current;
    if (el && nearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  async function handleSend(e?: React.FormEvent) {
    e?.preventDefault();
    if (!newMessage.trim() || !currentUserId) return;

    const msgText = newMessage.trim();
    const parentId = replyingTo?.id || null;
    nearBottomRef.current = true;

    setNewMessage("");
    setReplyingTo(null);
    if (inputRef.current) inputRef.current.style.height = "auto";

    // Optimistic: show instantly, swap in the real row, roll back on error.
    const tempId = `temp-${Date.now()}`;
    const mine = [...messages].reverse().find((m) => m.user_id === currentUserId);
    const myUsers = mine?.users ?? (myUsername ? { username: myUsername } : null);
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        user_id: currentUserId,
        message: msgText,
        created_at: new Date().toISOString(),
        parent_id: parentId,
        reactions: null,
        users: myUsers,
      },
    ]);

    const { data: inserted, error } = await supabase
      .from("global_chat")
      .insert({
        user_id: currentUserId,
        message: msgText,
        parent_id: parentId
      })
      .select("id, user_id, message, created_at, parent_id, reactions")
      .single();

    if (error || !inserted) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      toast.error(t("chatSendFailed"));
      setNewMessage(msgText);
    } else {
      setMessages((prev) => {
        const withoutTemp = prev.filter((m) => m.id !== tempId);
        if (withoutTemp.find((m) => m.id === inserted.id)) return withoutTemp;
        return [...withoutTemp, { ...(inserted as ChatMessage), users: mine?.users ?? null }];
      });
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
      toast.error(t("chatReactionFailed"));
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, reactions: currentReactions } : m)));
    }
  }

  async function handleDelete(msgId: string) {
    setConfirmDeleteId(null);
    setActivePopoverMsgId(null);
    const removed = messages.find((m) => m.id === msgId);
    setMessages((prev) => prev.filter((m) => m.id !== msgId));
    const { error } = await supabase
      .from("global_chat")
      .delete()
      .eq("id", msgId)
      .eq("user_id", currentUserId ?? "");
    if (error) {
      toast.error(t("chatDeleteFailed"));
      if (removed) setMessages((prev) => [...prev, removed].sort((a, b) => a.created_at.localeCompare(b.created_at)));
    } else {
      toast.success(t("chatDeleted"));
      cacheSet("chat-messages", messages.filter((m) => m.id !== msgId));
    }
  }

  function handleCopy(text: string) {
    navigator.clipboard.writeText(text);
    toast.success(t("chatCopied"));
    setActivePopoverMsgId(null);
  }

  return (
    <div className="relative left-1/2 flex h-[calc(100dvh-13rem-env(safe-area-inset-bottom,0px))] min-h-[320px] w-screen max-w-3xl -translate-x-1/2 flex-col bg-[#ece5dd] dark:bg-[#0b141a]">
      {/* One-line chat header, solid, never overlaps messages */}
      <div className="z-10 flex shrink-0 items-center gap-2 border-b border-black/10 bg-card px-3 py-2 dark:border-white/10 sm:px-4">
        <Globe className="h-5 w-5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
        <h1 className="truncate text-[15px] font-bold leading-tight">{t("chatTitle")}</h1>
        <span className="truncate text-xs text-muted-foreground">{t("chatSubtitle")}</span>
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto px-2 py-3 sm:px-4"
      >
        {isLoading ? (
          <div className="mt-10 text-center text-sm font-semibold text-muted-foreground animate-pulse">{t("chatLoading")}</div>
        ) : messages.length === 0 ? (
          <div className="flex h-full items-center justify-center px-6 text-center text-sm font-semibold text-muted-foreground">{t("chatEmpty")}</div>
        ) : (
          messages.map((msg, idx) => {
            const isMe = msg.user_id === currentUserId;
            const prev = messages[idx - 1];
            const msgDate = new Date(msg.created_at);
            const showDay = !prev || !sameDay(new Date(prev.created_at), msgDate);
            const grouped =
              !!prev &&
              prev.user_id === msg.user_id &&
              !showDay &&
              msgDate.getTime() - new Date(prev.created_at).getTime() < 5 * 60 * 1000;

            const groupedReactions = Object.values(msg.reactions || {}).reduce((acc, emoji) => {
              acc[emoji] = (acc[emoji] || 0) + 1;
              return acc;
            }, {} as Record<string, number>);
            const hasReactions = Object.keys(groupedReactions).length > 0;

            const parentMsg = msg.parent_id ? messages.find((m) => m.id === msg.parent_id) : null;

            return (
              <div key={msg.id}>
                {showDay && (
                  <div className="my-3 flex justify-center">
                    <span className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-600 shadow-sm dark:bg-[#182229] dark:text-zinc-300">
                      {dayLabel(msg.created_at, language)}
                    </span>
                  </div>
                )}
                <div className={`flex w-full gap-1.5 ${isMe ? "justify-end" : "justify-start"} ${grouped ? "mt-0.5" : "mt-2.5"} ${hasReactions ? "mb-3" : ""}`}>
                  {!isMe &&
                    (grouped ? (
                      <div className="w-7 shrink-0" aria-hidden="true" />
                    ) : (
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-zinc-300 text-[11px] font-bold text-zinc-700 dark:bg-zinc-700 dark:text-zinc-100">
                        {msg.users?.avatar_url ? (
                          // eslint-disable-next-line @next/next/no-img-element -- user avatar on Supabase Storage; lazy + fixed box
                          <img src={msg.users.avatar_url} alt="" loading="lazy" className="h-full w-full object-cover" />
                        ) : (
                          <span>{msg.users?.username.charAt(0).toUpperCase() || "?"}</span>
                        )}
                      </div>
                    ))}

                  <div className={`relative max-w-[82%] sm:max-w-[65%] ${isMe ? "" : ""}`}>
                    <div
                      tabIndex={0}
                      aria-label={t("chatMessageActions")}
                      onClick={() => { if (!longPressedRef.current) setActivePopoverMsgId(activePopoverMsgId === msg.id ? null : msg.id); longPressedRef.current = false; }}
                      onKeyDown={(e) => { if (e.key === "Enter") setActivePopoverMsgId(activePopoverMsgId === msg.id ? null : msg.id); }}
                      onPointerDown={(e) => handlePointerDown(msg.id, e)}
                      onPointerMove={handlePointerMove}
                      onPointerCancel={handlePointerUpOrLeave}
                      onPointerUp={handlePointerUpOrLeave}
                      onPointerLeave={handlePointerUpOrLeave}
                      onContextMenu={(e) => { if (window.matchMedia("(max-width: 768px)").matches) e.preventDefault(); }}
                      className={`rounded-xl px-2.5 py-1.5 ${hasReactions ? "pb-5" : ""} text-[15px] leading-snug shadow-sm ${
                        isMe
                          ? "rounded-tr-sm bg-[#d9fdd3] text-zinc-900 dark:bg-[#005c4b] dark:text-white"
                          : "rounded-tl-sm bg-white text-zinc-900 dark:bg-[#202c33] dark:text-zinc-50"
                      }`}
                      style={{ wordBreak: "break-word" }}
                    >
                      {!isMe && !grouped && (
                        <div className="mb-0.5 text-xs font-bold text-teal-700 dark:text-teal-300">
                          {msg.users?.username || t("unknownUser")}
                        </div>
                      )}
                      {parentMsg && (
                        <div className={`mb-1 rounded-md border-l-4 px-2 py-1 text-xs ${isMe ? "border-teal-600 bg-black/5 dark:bg-black/20" : "border-teal-600 bg-zinc-100 dark:bg-black/25"}`}>
                          <div className="font-bold text-teal-700 dark:text-teal-300">{parentMsg.users?.username || (parentMsg.user_id === currentUserId ? myUsername ?? t("you") : t("unknownUser"))}</div>
                          <div className="truncate opacity-80">{parentMsg.message}</div>
                        </div>
                      )}
                      <span className="whitespace-pre-wrap">
                        <LinkifiedText text={msg.message} />
                      </span>
                      <span className={`float-right ml-2 mt-2 text-[10px] leading-none ${isMe ? "text-zinc-500 dark:text-zinc-300" : "text-zinc-500 dark:text-zinc-300"}`}>
                        {timeLabel(msg.created_at, language)}
                      </span>
                    </div>

                    {hasReactions && (
                      <div className="absolute -bottom-3 left-1 flex gap-1">
                        {Object.entries(groupedReactions).map(([emoji, count]) => (
                          <button
                            key={emoji}
                            onClick={() => toggleReaction(msg.id, msg.reactions || null, emoji)}
                            aria-label={t("chatReactionBadge").replace("{emoji}", emoji)}
                            className={`inline-flex min-h-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs shadow dark:bg-[#202c33] dark:text-zinc-100 ${
                              msg.reactions?.[currentUserId!] === emoji
                                ? "bg-teal-100 ring-1 ring-teal-600 dark:bg-teal-900"
                                : "bg-white"
                            }`}
                          >
                            {emoji}
                            {count > 1 && <span className="font-semibold">{count}</span>}
                          </button>
                        ))}
                      </div>
                    )}

                    {activePopoverMsgId === msg.id && currentUserId && (
                      <div
                        data-chat-actions
                        role="toolbar"
                        aria-label={t("chatMessageActions")}
                        className={`absolute -top-12 z-30 flex items-center rounded-full bg-white p-0.5 shadow-lg ring-1 ring-black/10 dark:bg-[#233138] dark:ring-white/10 ${isMe ? "right-0" : "left-0"}`}
                      >
                        {EMOJIS.map((emoji) => (
                          <button
                            key={emoji}
                            onClick={() => toggleReaction(msg.id, msg.reactions || null, emoji)}
                            aria-label={t("chatReactWith").replace("{emoji}", emoji)}
                            className="flex h-11 w-11 items-center justify-center rounded-full text-xl hover:bg-zinc-100 dark:hover:bg-white/10"
                          >
                            {emoji}
                          </button>
                        ))}
                        <button
                          onClick={() => { setReplyingTo(msg); setActivePopoverMsgId(null); inputRef.current?.focus(); }}
                          aria-label={t("chatReply")}
                          title={t("chatReply")}
                          className="flex h-11 w-11 items-center justify-center rounded-full text-zinc-700 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10"
                        >
                          <Reply className="h-5 w-5" aria-hidden="true" />
                        </button>
                        <button
                          onClick={() => handleCopy(msg.message)}
                          aria-label={t("chatCopy")}
                          title={t("chatCopy")}
                          className="flex h-11 w-11 items-center justify-center rounded-full text-zinc-700 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/10"
                        >
                          <Copy className="h-5 w-5" aria-hidden="true" />
                        </button>
                        {isMe && (
                          <button
                            onClick={() => { setConfirmDeleteId(msg.id); setActivePopoverMsgId(null); }}
                            aria-label={t("chatDelete")}
                            title={t("chatDelete")}
                            className="flex h-11 w-11 items-center justify-center rounded-full text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-white/10"
                          >
                            <Trash2 className="h-5 w-5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    )}
                    {confirmDeleteId === msg.id && (
                      <div className="mt-1 flex items-center justify-end gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold shadow dark:bg-[#202c33] dark:text-zinc-50">
                        <span>{t("chatDeleteConfirm")}</span>
                        <button onClick={() => handleDelete(msg.id)} className="min-h-[44px] rounded-md px-2 text-red-600 dark:text-red-400">{t("chatDelete")}</button>
                        <button onClick={() => setConfirmDeleteId(null)} className="min-h-[44px] rounded-md px-2">{t("cancel")}</button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {showScrollArrow && (
        <button
          onClick={scrollToBottom}
          className="absolute bottom-20 right-3 z-30 flex h-11 w-11 items-center justify-center rounded-full bg-white text-zinc-700 shadow-md ring-1 ring-black/10 dark:bg-[#202c33] dark:text-zinc-100"
          aria-label={t("scrollToBottom")}
        >
          <ArrowDown className="h-5 w-5" />
        </button>
      )}

      {/* Composer */}
      <div className="z-20 shrink-0 bg-[#ece5dd] px-2 pb-2 pt-1 dark:bg-[#0b141a] sm:px-3">
        {replyingTo && (
          <div className="mb-1 flex items-center justify-between rounded-lg border-l-4 border-teal-600 bg-white px-2.5 py-1.5 text-xs dark:bg-[#202c33]">
            <span className="min-w-0 truncate">
              <span className="font-bold text-teal-700 dark:text-teal-300">{t("chatReplyingTo")} {replyingTo.users?.username || (replyingTo.user_id === currentUserId ? myUsername ?? t("you") : t("unknownUser"))}</span>
              <span className="block truncate opacity-75">{replyingTo.message}</span>
            </span>
            <button onClick={() => setReplyingTo(null)} aria-label={t("cancelReply")} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-zinc-100 dark:hover:bg-white/10">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        <form onSubmit={handleSend} className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            rows={1}
            value={newMessage}
            onChange={(e) => {
              setNewMessage(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = Math.min(e.target.scrollHeight, 120) + "px";
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder={currentUserId ? t("chatPlaceholder") : t("chatSignInPrompt")}
            disabled={!currentUserId}
            aria-label={t("chatPlaceholder")}
            className="max-h-[120px] min-h-[44px] min-w-0 flex-1 resize-none rounded-3xl bg-white px-4 py-2.5 text-base text-zinc-900 shadow-sm outline-none placeholder:text-zinc-400 focus:ring-2 focus:ring-teal-600 disabled:opacity-50 dark:bg-[#202c33] dark:text-zinc-50 dark:placeholder:text-zinc-400"
            maxLength={500}
          />
          <button
            type="submit"
            disabled={!currentUserId || !newMessage.trim()}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-white shadow-sm disabled:opacity-40"
            aria-label={t("sendMessage")}
          >
            <Send className="h-5 w-5" strokeWidth={2.5} />
          </button>
        </form>
      </div>
    </div>
  );
}
