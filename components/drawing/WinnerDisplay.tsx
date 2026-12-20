"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";

const DrawingAnimation = dynamic(
  () => import("@/components/drawing/DrawingAnimation").then((m) => m.DrawingAnimation),
  { ssr: false }
);
import { useTranslation } from "@/components/i18n/LanguageContext";
import { LocalTime } from "@/components/shared/LocalTime";
import { Trophy, Users } from "lucide-react";
import { DrawVideoButton } from "@/components/drawing/DrawVideoButton";

interface WinnerEntry {
  userId: string;
  username: string;
  avatarUrl: string | null;
  selectedNumber: number;
  sequence: number;
}

interface WinnerDisplayProps {
  room: {
    id: string;
    title: string;
    host: { username: string };
    drawingCompletedAt: string | null;
    drawingParticipantCount: number | null;
  };
  winners: WinnerEntry[];
  /** Current authenticated user's ID — used to highlight their win */
  currentUserId?: string;
  isHost?: boolean;
  disqualified?: { username: string; reason: string }[];
  drawProof?: string;
  drawProofHistory?: { proof: string; winners: string; createdAt: string }[];
  publicClaims?: { username: string; status: string }[];
}

/**
 * WinnerDisplay — Server Component.
 * Static display of winners in sequence order. No realtime needed.
 */
export function WinnerDisplay({ room, winners, currentUserId, isHost, disqualified, drawProof, drawProofHistory, publicClaims }: WinnerDisplayProps) {
  const { t } = useTranslation();
  const sortedWinners = [...winners].sort((a, b) => a.sequence - b.sequence);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [redrawError, setRedrawError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const alerted = useRef(false);
  const iWon = winners.some((w) => w.userId === currentUserId);
  useEffect(() => {
    fetch("/api/push/notify-winners", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ roomId: room.id }) }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!iWon || alerted.current) return;
    alerted.current = true;
    try {
      const ctx = new AudioContext();
      [880, 1174, 1568].forEach((f, i) => {
        const o = ctx.createOscillator(); const g = ctx.createGain();
        o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.15, ctx.currentTime + i * 0.18);
        o.start(ctx.currentTime + i * 0.18); o.stop(ctx.currentTime + i * 0.18 + 0.16);
      });
    } catch { /* sound optional */ }
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification("Luke App", { body: t("youWonAlert") });
    }
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  }, [iWon, t]);
  async function copyAnnouncement() {
    const lines = [
      `${t("announceResult")}: ${room.title}`,
      ...sortedWinners.map((w) => `#${w.sequence} ${w.username} - ${t("announceNumber")} ${w.selectedNumber}`),
      ...(disqualified ?? []).map((d) => `${t("announceDisqualified")}: ${d.username} (${d.reason === "claim_timeout" ? t("reasonClaimTimeout") : t("reasonHost")})`),
      ...(publicClaims ?? []).map((c) => `${t("announceClaim")} ${c.username}: ${c.status === "sent" ? t("claimStatusSent") : c.status === "pending_detail" ? t("claimStatusPendingDetail") : t("claimStatusClaimed")}`),
      drawProof ? `${t("drawProof")}: ${drawProof}` : "",
      t("announceFooter"),
    ].filter(Boolean);
    await navigator.clipboard.writeText(lines.join("\n"));
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  }
  // Inline confirmation, never window.confirm/alert: native dialogs block
  // the main thread and freeze the page in embedded/automated browsers
  // (Light audit round 2, 20 Dec 2026).
  async function disqualify(userId: string) {
    setBusyId(userId); setRedrawError(null);
    try {
      const res = await fetch(`/api/rooms/${room.id}/redraw`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cancelledUserId: userId }),
      });
      if (res.ok) { window.location.reload(); return; }
      setRedrawError((await res.json().catch(() => ({})))?.error?.message ?? "Redraw failed.");
    } catch { setRedrawError("Redraw failed."); }
    setBusyId(null); setConfirmId(null);
  }
  const [replaying, setReplaying] = useState(0);

  return (
    <section aria-label={t("drawCompleteHeading")}>
      {/* Header */}
      <div className="neo-card p-6 mb-4" style={{ background: "var(--color-accent)" }}>
        <div className="text-center">
          <span className="brutal mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-coin text-coin-foreground">
            <Trophy className="h-7 w-7" strokeWidth={2.5} aria-hidden="true" />
          </span>
          <h2 className="text-2xl font-black" style={{ fontFamily: "var(--font-display)" }}>
            {t("drawCompleteHeading")}
          </h2>
          <p className="text-sm font-medium mt-1" style={{ color: "var(--color-accent-foreground)" }}>
            {(room.drawingParticipantCount ?? 0)} {t((room.drawingParticipantCount ?? 0) === 1 ? "participantCount" : "participantsCount")} · {winners.length}{" "}
            {t(winners.length === 1 ? "winner" : "winners")}
            {room.drawingCompletedAt && (
              <> · <LocalTime iso={room.drawingCompletedAt} format="timestamp" /></>
            )}
          </p>
        </div>
      </div>

      {winners.length > 0 && (
        <div className="mb-4">
          <button
            type="button"
            onClick={() => setReplaying((n) => n + 1)}
            className="brutal-press min-h-[48px] w-full rounded-xl bg-primary px-4 font-bold text-primary-foreground"
          >
            {t("replayDraw")}
          </button>
          {isHost && (
            <button type="button" onClick={copyAnnouncement}
              className="brutal-press mt-3 min-h-[48px] w-full rounded-xl bg-card px-4 font-bold text-card-foreground">
              {copied ? t("copied") : t("copyAnnouncement")}
            </button>
          )}
          <p className="mt-2 text-center text-xs font-medium text-muted-foreground">{t("replayNote")}</p>
          {"Notification" in (typeof window !== "undefined" ? window : {}) && typeof Notification !== "undefined" && Notification.permission === "default" && (
            <button type="button" onClick={async () => {
              const perm = await Notification.requestPermission();
              if (perm !== "granted" || !("serviceWorker" in navigator)) return;
              const reg = await navigator.serviceWorker.ready;
              const key = "BEqJovhJXfej-UzZ2-8maejPXI75SRN2EuCMVPxxrOs32UfQilemv7jyHz6TxwoRuqB3Jqx-fLZLE0hxiRBXLKk";
              const raw = atob(key.replace(/-/g, "+").replace(/_/g, "/"));
              const appKey = Uint8Array.from(raw, (c) => c.charCodeAt(0));
              const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey });
              await fetch("/api/push/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub) });
            }}
              className="brutal-press mt-3 min-h-[48px] w-full rounded-xl bg-card px-4 font-bold text-card-foreground">
              {t("enableWinnerAlert")}
            </button>
          )}
          <div className="mt-3">
            <DrawVideoButton roomTitle={room.title} winners={sortedWinners} participantCount={room.drawingParticipantCount ?? winners.length} />
          </div>
          {replaying > 0 && (
            <div className="mt-4">
              <DrawingAnimation
                key={replaying}
                roomId={room.id}
                totalWinners={winners.length}
                participantCount={room.drawingParticipantCount ?? winners.length}
              />
              <p className="mt-2 text-center text-xs font-medium text-muted-foreground">{t("replayNote")}</p>
            </div>
          )}
        </div>
      )}

      {/* Winner list */}
      {sortedWinners.length === 0 ? (
        <div className="neo-card p-8 text-center">
          <span className="brutal mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-card text-card-foreground">
            <Users className="h-6 w-6" strokeWidth={2.5} aria-hidden="true" />
          </span>
          <p className="font-bold mt-3">{(room.drawingParticipantCount ?? 0) > 0 ? t("noWinnersLeft") : t("noParticipantsNoWinners")}</p>
        </div>
      ) : (
        <ol className="space-y-3" aria-label={t("winnersList")}>
          {sortedWinners.map((winner) => {
            const isCurrentUser = winner.userId === currentUserId;
            return (
              <li
                key={winner.sequence}
                className="neo-card p-4 flex items-center gap-4"
                style={{
                  background: isCurrentUser ? "#eff6ff" : undefined,
                  color: isCurrentUser ? "#111827" : undefined,
                  boxShadow: isCurrentUser
                    ? "var(--shadow-neo-primary)"
                    : "var(--shadow-neo)",
                }}
              >
                {/* Sequence badge */}
                <span
                  className="neo-badge neo-badge-primary flex-shrink-0 text-lg min-w-[2.5rem] justify-center"
                  aria-label={`${t("winner")} ${t("number")} ${winner.sequence}`}
                >
                  #{winner.sequence}
                </span>

                {/* Avatar */}
                <span className="relative flex-shrink-0 w-10 h-10 border-2 border-[var(--color-border)] overflow-hidden">
                  {winner.avatarUrl ? (
                    <Image
                      src={winner.avatarUrl}
                      alt=""
                      fill
                      sizes="40px"
                      className="object-cover"
                    />
                  ) : (
                    <span
                      className="flex items-center justify-center w-full h-full text-sm font-black"
                      style={{ background: "var(--color-accent)" }}
                    >
                      {winner.username.charAt(0).toUpperCase()}
                    </span>
                  )}
                </span>

                {/* Name + number */}
                <div className="flex-1 min-w-0">
                  <p className="flex items-center gap-2 font-black" style={{ fontFamily: "var(--font-display)" }}>
                    <span className="truncate">{winner.username}</span>
                    {isCurrentUser && (
                      <span className="brutal-press-sm inline-flex shrink-0 items-center gap-1 rounded-full bg-coin px-2 py-0.5 text-xs font-bold text-coin-foreground">
                        <Trophy className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                        <span className="capitalize">{t("you")}</span>
                      </span>
                    )}
                  </p>
                  <p className="text-sm" style={{ color: isCurrentUser ? "#374151" : "var(--color-muted-foreground)" }}>
                    {t("winningNumber")} <strong>{winner.selectedNumber}</strong>
                  </p>
                  {isHost && confirmId !== winner.userId && (
                    <button type="button" disabled={busyId === winner.userId} onClick={() => { setRedrawError(null); setConfirmId(winner.userId); }}
                      className="brutal-press-sm mt-2 min-h-[40px] rounded-lg bg-pink px-3 text-sm font-bold disabled:opacity-60">
                      {t("disqualify")}
                    </button>
                  )}
                  {isHost && confirmId === winner.userId && (
                    <span className="mt-2 block rounded-lg border-2 border-[var(--color-border)] bg-card p-3">
                      <span className="block text-sm font-bold">{t("disqualifyConfirm")}</span>
                      <span className="mt-2 flex gap-2">
                        <button type="button" disabled={busyId === winner.userId} onClick={() => disqualify(winner.userId)}
                          className="brutal-press-sm min-h-[40px] rounded-lg bg-pink px-3 text-sm font-bold disabled:opacity-60">
                          {t("disqualify")}
                        </button>
                        <button type="button" disabled={busyId === winner.userId} onClick={() => setConfirmId(null)}
                          className="brutal-press-sm min-h-[40px] rounded-lg bg-card px-3 text-sm font-bold disabled:opacity-60">
                          {t("cancel")}
                        </button>
                      </span>
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {redrawError && (
        <p role="alert" className="neo-card mt-4 p-4 text-sm font-bold">{redrawError}</p>
      )}
      {publicClaims && publicClaims.length > 0 && (
        <div className="neo-card mt-4 p-4">
          <h3 className="font-display text-base">{t("claimStatusPublic")}</h3>
          <ul className="mt-2 space-y-1 text-sm font-medium">
            {publicClaims.map((c, i) => (
              <li key={i}>{c.username} — <b>{c.status === "sent" ? t("claimStatusSent") : c.status === "pending_detail" ? t("claimStatusPendingDetail") : t("claimStatusClaimed")}</b></li>
            ))}
          </ul>
        </div>
      )}
      {drawProof && (
        <div className="neo-card mt-4 p-4">
          <h3 className="font-display text-base">{t("drawProof")}: <span className="font-mono">{drawProof}</span></h3>
          <p className="mt-1 text-sm font-medium text-muted-foreground">{t("drawProofDesc")}</p>
          {drawProofHistory && drawProofHistory.length > 1 && (
            <div className="mt-3">
              <h4 className="text-sm font-bold">{t("drawProofHistory")}</h4>
              <ul className="mt-1 space-y-1 text-sm font-medium">
                {drawProofHistory.map((h, i) => (
                  <li key={i}><span className="font-mono">{h.proof}</span>{h.winners ? <> — {h.winners}</> : null} · <LocalTime iso={h.createdAt} format="timestamp" /></li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      {disqualified && disqualified.length > 0 && (
        <div className="neo-card mt-4 p-4">
          <h3 className="font-display text-base">{t("disqualifiedHeading")}</h3>
          <ul className="mt-2 space-y-1 text-sm font-medium">
            {disqualified.map((d, i) => (
              <li key={i}>
                <span className="line-through">{d.username}</span> — {d.reason === "claim_timeout" ? t("reasonClaimTimeout") : t("reasonHost")}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
