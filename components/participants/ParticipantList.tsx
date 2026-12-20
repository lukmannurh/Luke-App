"use client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import Image from "next/image";
import { Users } from "lucide-react";
import type { ParticipantWithUser } from "@/lib/types";
import { useTranslation } from "@/components/i18n/LanguageContext";
import type { DictionaryKey } from "@/lib/i18n/dictionaries";

interface ParticipantListProps {
  participants: ParticipantWithUser[];
  currentUserId?: string;
  /** Host-only: participant id -> warning labels (shared device/IP). */
  flags?: Record<string, string[]>;
  roomId?: string;
  isHost?: boolean;
  /** Optional max to show before collapsing — defaults to showing all */
  maxVisible?: number;
}

/**
 * ParticipantList — Server Component.
 * Renders the list of participants with avatar, username, and selected number.
 * Highlights the current user if they're in the list.
 */
export function ParticipantList({
  participants,
  currentUserId,
  maxVisible,
  flags,
  roomId,
  isHost,
}: ParticipantListProps) {
  const router = useRouter();
  const { t } = useTranslation();
  async function kick(pid: string) {
    const r = await fetch(`/api/rooms/${roomId}/participants/${pid}`, { method: "DELETE" });
    if (!r.ok) { toast.error(t("participantRemoveFailed")); return; }
    toast.success(t("participantRemoved")); router.refresh();
  }
  const visible = maxVisible ? participants.slice(0, maxVisible) : participants;
  const hidden = participants.length - visible.length;

  if (participants.length === 0) {
    return (
      <div
        className="neo-card p-6 text-center"
        style={{ background: "var(--color-muted)" }}
      >
        <Users
          className="mx-auto mb-2 h-8 w-8"
          strokeWidth={2.5}
          aria-hidden="true"
          style={{ color: "var(--color-muted-foreground)" }}
        />
        <p className="font-bold text-sm">{t("noParticipantsYet")}</p>
        <p className="mt-1 text-sm" style={{ color: "var(--color-muted-foreground)" }}>
          {t("beFirstToPick")}
        </p>
      </div>
    );
  }

  return (
    <div>
      {isHost && (
        <button type="button" onClick={() => {
          const rows = [["username", "number", "joined_at"], ...participants.map((x) => [x.user.username, String(x.selected_number), x.joined_at])];
          const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
          const a = document.createElement("a");
          a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
          a.download = "luke-app-peserta.csv"; a.click();
        }} className="brutal-press-sm mb-3 min-h-[44px] rounded-lg bg-card px-3 font-bold">
          {t("exportCsv")}
        </button>
      )}
      <p
        className="text-sm font-bold mb-3"
        style={{ color: "var(--color-muted-foreground)" }}
        aria-live="polite"
      >
        {participants.length} {participants.length !== 1 ? t("participantsCount") : t("participantCount")}
      </p>

      <ul className="space-y-2" aria-label={t("participantList")}>
        {visible.map((p) => {
          const isCurrentUser = p.user_id === currentUserId;
          return (
            <li
              key={p.id}
              className={`neo-card flex items-center gap-3 px-3 py-2.5 ${isCurrentUser ? "text-zinc-900 dark:text-zinc-900" : ""}`}
              style={{
                background: isCurrentUser ? "#eff6ff" : undefined,
                boxShadow: isCurrentUser
                  ? "var(--shadow-neo-primary)"
                  : "var(--shadow-neo)",
              }}
              aria-label={`${p.user.username}, number ${p.selected_number}${isCurrentUser ? ", you" : ""}`}
            >
              {/* Avatar */}
              <span className="relative flex-shrink-0 w-9 h-9 border-2 border-[var(--color-border)] overflow-hidden">
                {p.user.avatar_url ? (
                  <Image
                    src={p.user.avatar_url}
                    alt=""
                    fill
                    sizes="36px"
                    className="object-cover"
                  />
                ) : (
                  <span
                    className="flex items-center justify-center w-full h-full text-sm font-black"
                    style={{ background: "var(--color-accent)" }}
                    aria-hidden="true"
                  >
                    {p.user.username.charAt(0).toUpperCase()}
                  </span>
                )}
              </span>

              {/* Username */}
              <span className="flex-1 font-bold text-sm truncate">
                {p.user.username}
                {isCurrentUser && (
                  <span
                    className="ml-1 text-xs font-medium"
                    style={{ color: "var(--color-primary)" }}
                  >
                    ({t("you")})
                  </span>
                )}
              </span>

              {flags?.[p.id]?.map((f) => (
                <span key={f} className="neo-badge text-xs font-bold" style={{ background: "#fecaca" }} title={t("hostFlagHint")}>{t(f as DictionaryKey)}</span>
              ))}
              {isHost && roomId && (
                <button type="button" onClick={() => kick(p.id)} className="brutal-press-sm rounded-lg bg-pink px-2 py-1 text-xs font-bold" aria-label={`${t("removeParticipant")} ${p.user.username}`}>{t("removeParticipant")}</button>
              )}
              {/* Selected number badge */}
              <span
                className="neo-badge neo-badge-muted tabular-nums text-xs flex-shrink-0"
                aria-label={`Picked number ${p.selected_number}`}
              >
                #{p.selected_number}
              </span>
            </li>
          );
        })}
      </ul>

      {/* Hidden count */}
      {hidden > 0 && (
        <p
          className="mt-2 text-sm text-center font-medium"
          style={{ color: "var(--color-muted-foreground)" }}
        >
          + {hidden} more participant{hidden !== 1 ? "s" : ""}
        </p>
      )}
    </div>
  );
}
