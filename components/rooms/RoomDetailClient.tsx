"use client";

import { useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { toast } from "sonner";
import { Check, Clock, Dices, Users } from "lucide-react";
import { NumberSelector } from "@/components/participants/NumberSelector";
import { deviceFingerprint } from "@/lib/device-fingerprint";
import { ParticipantList } from "@/components/participants/ParticipantList";
import { CountdownTimer } from "@/components/drawing/CountdownTimer";
import { ForceDrawButton } from "@/components/drawing/ForceDrawButton";
import { ConnectionStatus } from "@/components/shared/ConnectionStatus";
import { useRoomRealtime } from "@/lib/hooks/useRoomRealtime";
import { useMultiTabSync } from "@/lib/hooks/useMultiTabSync";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { RoomDetail, RoomState } from "@/lib/types";
import { useTranslation } from "@/components/i18n/LanguageContext";
import { JOINED_ROOM_EVENT } from "@/components/pwa/PushPrompt";

// Lazy-load the heavy DrawingAnimation component (SSR disabled)
const DrawingAnimation = dynamic(
  () => import("@/components/drawing/DrawingAnimation").then((m) => m.DrawingAnimation),
  {
    ssr: false,
    loading: () => <DrawLoading />,
  }
);

function DrawLoading() {
  const { t } = useTranslation();
  return (
    <div className="neo-card p-8 text-center" aria-busy="true" aria-label={t("loadingDrawAnimation")}>
      <Dices className="mx-auto mb-4 h-10 w-10 animate-pulse" strokeWidth={2.5} aria-hidden="true" />
      <p className="font-bold" style={{ fontFamily: "var(--font-display)" }}>{t("loadingDraw")}</p>
    </div>
  );
}

interface RoomDetailClientProps {
  room: RoomDetail;
  currentUserId: string;
  takenNumbers: number[];
  flags?: Record<string, string[]>;
}

interface TabSyncMessage {
  type: "state_change" | "participant_count";
  newState?: RoomState;
  count?: number;
}

/**
 * RoomDetailClient — Client Component.
 * Handles:
 * - Join room / number selection
 * - Realtime state transitions (active → drawing → finished)
 * - Multi-tab sync via BroadcastChannel
 * - Drawing animation trigger
 * - Force draw button (host only — available anytime)
 * - Auto-draw on countdown expiry (client-side fallback)
 */
export function RoomDetailClient({
  room,
  currentUserId,
  takenNumbers: initialTakenNumbers,
  flags,
}: RoomDetailClientProps) {
  const router = useRouter();
  const { t } = useTranslation();

  // Strict local view state
  const [currentView, setCurrentView] = useState<RoomState>(room.state);
  
  const [takenNumbers, setTakenNumbers] = useState<number[]>(initialTakenNumbers);
  // One source of truth for the count: the participant list itself, kept
  // in sync by refetch. The header, the list and the draw dialog all read
  // participants.length, so they can never disagree on one screen.
  const [participants, setParticipants] = useState(room.participants);
  const participantCount = participants.length;
  const isHost = currentUserId === room.host_id;
  const [myNumber, setMyNumber] = useState<number | null>(
    room.participants.find((p) => p.user_id === currentUserId)?.selected_number ?? null
  );
  const [pendingNumber, setPendingNumber] = useState<number | null>(null);
  const [isJoining, setIsJoining] = useState(false);

  // Guard against double auto-trigger
  const autoDrawTriggeredRef = useRef(false);

  const refetchParticipants = useCallback(() => {
    fetch(`/api/rooms/${room.id}/participants`)
      .then((r) => r.json())
      .then((data) => {
        if (data.takenNumbers) setTakenNumbers(data.takenNumbers);
        if (Array.isArray(data.participants)) setParticipants(data.participants);
      })
      .catch(() => {}); // Non-fatal
  }, [room.id]);

  // Multi-tab sync — relay state changes to other open tabs
  const { broadcast } = useMultiTabSync<TabSyncMessage>({
    channel: `room-sync-${room.id}`,
    onMessage: useCallback((msg: TabSyncMessage) => {
      if (msg.type === "state_change" && msg.newState) {
        if (msg.newState === "drawing") {
          setCurrentView("drawing");
        } else if (msg.newState === "finished") {
          setCurrentView((prev) => prev === "drawing" ? "drawing" : "finished");
        } else {
          setCurrentView(msg.newState);
        }
      }
      if (msg.type === "participant_count") {
        refetchParticipants();
      }
    }, [refetchParticipants]),
  });

  // Realtime subscriptions
  useRoomRealtime({
    roomId: room.id,
    onStateChange: useCallback(
      (payload: { roomId: string; newState: RoomState; timestamp: string }) => {
        if (payload.newState === "drawing") {
          setCurrentView("drawing");
        } else if (payload.newState === "finished") {
          setCurrentView((prev) => {
            // Do not immediately set to 'finished' if we are currently enjoying the drawing animation
            if (prev === "drawing") return "drawing";
            // Otherwise transition directly to finished and refresh
            router.refresh();
            return "finished";
          });
        } else {
          setCurrentView(payload.newState);
        }
        broadcast({ type: "state_change", newState: payload.newState });
      },
      [broadcast, router]
    ),
    onParticipantCountUpdate: useCallback(
      (payload: { roomId: string; count: number }) => {
        broadcast({ type: "participant_count", count: payload.count });
        refetchParticipants();
      },
      [broadcast, refetchParticipants]
    ),
    onParticipantJoined: useCallback(() => {
      refetchParticipants();
    }, [refetchParticipants]),
    onDrawingStart: useCallback(() => {
      setCurrentView("drawing");
    }, []),
    onDrawingComplete: useCallback(() => {
      setCurrentView((prev) => {
        if (prev === "drawing") return "drawing"; // Animation will finish it
        router.refresh();
        return "finished";
      });
    }, [router]),
  });

  // ── Auto-draw when countdown expires ──────────────────────────
  const handleCountdownExpire = useCallback(async () => {
    // Only the host triggers auto-draw (to avoid N clients all calling)
    if (currentUserId !== room.host_id) return;
    if (autoDrawTriggeredRef.current) return;
    autoDrawTriggeredRef.current = true;

    try {
      const res = await fetch(`/api/rooms/${room.id}/force-draw`, {
        method: "POST",
      });
      if (res.ok) {
        toast.info("Deadline reached. The draw has started.");
        setCurrentView("drawing");
      } else {
        const data = await res.json().catch(() => null);
        toast.error(data?.error?.message ?? "Draw could not start. Please try again.");
        autoDrawTriggeredRef.current = false;
      }
    } catch {
      // Cron job or another tab may handle it — non-fatal
      autoDrawTriggeredRef.current = false;
    }
  }, [room.id, room.host_id, currentUserId]);

  // ── Join room handler ──────────────────────────────────────────
  async function handleNumberSelect(selectedNumber: number) {
    if (isJoining || myNumber !== null) return;
    setIsJoining(true);

    try {
      const res = await fetch(`/api/rooms/${room.id}/join`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ selectedNumber, deviceFingerprint: await deviceFingerprint() }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (res.status === 409) {
          // Number just got taken — remove it from available
          setTakenNumbers((prev) => [...prev, selectedNumber]);
          toast.error(data.error?.message ?? "That number was just taken. Choose another.");
        } else {
          toast.error(data.error?.message ?? "Failed to join room.");
        }
      } else {
        // 1. Optimistic local state update
        setMyNumber(selectedNumber);
        setTakenNumbers((prev) => [...prev, selectedNumber]);
        refetchParticipants();
        toast.success(`Number ${selectedNumber} locked in. Good luck.`);
        // Second-chance notification offer for users who chose Later
        // on the first-visit prompt (PushPrompt decides visibility).
        window.dispatchEvent(
          new CustomEvent(JOINED_ROOM_EVENT, { detail: { roomId: room.id } })
        );

        // 2. Refresh Server Components (ParticipantList will update)
        router.refresh();
      }
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setIsJoining(false);
    }
  }

  // ── Render by state ────────────────────────────────────────────

  if (currentView === "finished") {
    return (
      <div className="space-y-4">
        <div className="neo-badge neo-badge-finished inline-flex items-center gap-1.5">
          <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
          {t("drawComplete")}
        </div>
        <p className="text-sm" style={{ color: "var(--color-muted-foreground)" }}>
          {t("refreshingResults")}
        </p>
      </div>
    );
  }

  if (currentView === "drawing") {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <span className="neo-badge neo-badge-drawing inline-flex items-center gap-1.5">
            <span className="h-2 w-2 shrink-0 animate-pulse rounded-full border border-current bg-rose-500" aria-hidden="true" />
            {t("drawInProgress")}
          </span>
          <ConnectionStatus roomId={room.id} />
        </div>
        <DrawingAnimation
          roomId={room.id}
          totalWinners={room.total_winners}
          participantCount={participantCount}
          onComplete={() => {
            setCurrentView("finished");
            router.refresh();
          }}
        />
      </div>
    );
  }

  // Active state
  return (
    <div className="space-y-6">
      {/* Connection + participants header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <span
          className="flex items-center gap-1.5 text-sm font-bold"
          style={{ color: "var(--color-muted-foreground)" }}
          aria-live="polite"
        >
          <Users className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
          {participantCount} {participantCount !== 1 ? t("participantsJoined") : t("participantJoined")}
        </span>
        <ConnectionStatus roomId={room.id} />
      </div>

      {/* Countdown */}
      <div
        className="neo-card p-4 flex items-center gap-3"
        style={{ background: "var(--color-muted)" }}
      >
        <span className="flex items-center gap-1.5 text-sm font-bold">
          <Clock className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
          {t("closesIn")}
        </span>
        <span className="text-xs font-medium">{t("autoDrawNote")}</span>
        <CountdownTimer
          deadline={room.deadline}
          variant="full"
          onExpire={handleCountdownExpire}
        />
      </div>

      {/* Host: Draw Now button — always visible for host */}
      <ForceDrawButton room={room} currentUserId={currentUserId} participantCount={participantCount} />

      {/* Number selection */}
      {isHost ? (
        <div className="neo-card p-5 text-center">
          <h2 className="font-black text-lg mb-2" style={{ fontFamily: "var(--font-display)" }}>
            {t("youAreHost")}
          </h2>
          <p className="text-sm font-medium" style={{ color: "var(--color-muted-foreground)" }}>
            {t("hostCannotJoin")}
          </p>
        </div>
      ) : myNumber !== null ? (
        /* Already joined */
        <div
          className="neo-card p-5 text-center text-zinc-900 dark:text-zinc-900"
          style={{ background: "#eff6ff", boxShadow: "var(--shadow-neo-primary)" }}
        >
          <div className="text-4xl font-black mb-1" style={{ fontFamily: "var(--font-display)" }}>
            {myNumber}
          </div>
          <p className="flex items-center justify-center gap-1.5 font-bold text-sm" style={{ color: "var(--color-primary)" }}>
            <Check className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            {t("yourNumberLocked")}
          </p>
          <p className="text-xs mt-1" style={{ color: "var(--color-muted-foreground)" }}>
            {t("drawAfterDeadline")}
          </p>
        </div>
      ) : (
        /* Not yet joined */
        <div className="neo-card p-5">
          <h2
            className="font-black text-lg mb-4"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {t("pickYourNumber")}
          </h2>
          <div className={isJoining ? "opacity-50 pointer-events-none" : ""}>
            <NumberSelector
              roomId={room.id}
              minNumber={room.min_number}
              maxNumber={room.max_number}
              takenNumbers={takenNumbers}
              selectedNumber={myNumber}
              onSelect={setPendingNumber}
            />
          </div>
          {isJoining && (
            <div className="flex items-center gap-2 mt-3" aria-live="polite">
              <span
                className="inline-block w-4 h-4 border-2 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin"
                aria-hidden="true"
              />
              <span className="text-sm font-medium">{t("lockingNumber")}</span>
            </div>
          )}

          {/* Confirmation Dialog */}
          <AlertDialog open={pendingNumber !== null} onOpenChange={(open) => !open && setPendingNumber(null)}>
            <AlertDialogContent className="neo-card p-6 rounded-none">
              <AlertDialogHeader>
                <AlertDialogTitle className="font-display font-black text-xl">
                  {t("confirmNumber")}
                </AlertDialogTitle>
                <AlertDialogDescription className="text-sm font-medium" style={{ color: "var(--color-muted-foreground)" }}>
                  {t("lockInNumberDesc").replace("{n}", String(pendingNumber))}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter className="mt-6 gap-3">
                <AlertDialogCancel className="neo-btn neo-btn-outline w-full sm:w-auto m-0">
                  {t("cancel")}
                </AlertDialogCancel>
                <AlertDialogAction
                  onClick={(e) => {
                    e.preventDefault();
                    if (pendingNumber !== null) {
                      handleNumberSelect(pendingNumber);
                      setPendingNumber(null);
                    }
                  }}
                  className="neo-btn neo-btn-primary w-full sm:w-auto m-0"
                >
                  {t("lockNumber")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}

      {/* Participant list */}
      <section aria-label={t("participants")}>
        <h2
          className="font-black text-base mb-3"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {t("participants")}
        </h2>
        <ParticipantList
          participants={participants}
          currentUserId={currentUserId}
          maxVisible={20}
          flags={flags} roomId={room.id} isHost={currentUserId === room.host_id}
        />
      </section>
    </div>
  );
}
