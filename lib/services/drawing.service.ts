/**
 * Drawing Service — executes the giveaway drawing with full double-draw prevention.
 *
 * This service MUST be called with the Supabase admin/service-role client,
 * because it needs to:
 * - UPDATE rooms.state (no UPDATE RLS policy for authenticated role)
 * - INSERT winners (no INSERT RLS policy for authenticated role)
 *
 * Never call this from a client-facing context.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import type { DrawingResult } from "@/lib/types";
import { internalError } from "@/lib/utils/errors";
import { logger } from "@/lib/utils/logger";

type SupabaseDB = SupabaseClient<Database>;

/** Small async delay — used to pace winner broadcast events for animation timing */
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// ──────────────────────────────────────────────
// executeDrawing
// ──────────────────────────────────────────────

/**
 * Executes the full drawing sequence for a room.
 *
 * Flow:
 * 1. Atomically transition state: active → drawing (optimistic lock via WHERE state='active')
 *    - If another process already started the drawing, this returns null (noop)
 * 2. Fetch all participants
 * 3. Handle zero participants: set state='finished', return early
 * 4. Select winners using Fisher-Yates + crypto.randomInt
 * 5. Insert winners into DB
 * 6. Update room to state='finished' with drawing metadata
 * 7. Broadcast realtime events: drawing_start → winner_selected (×N) → drawing_complete
 *
 * @param supabase  - MUST be the admin/service-role client
 * @param roomId    - UUID of the room to draw
 * @returns DrawingResult on success, null if drawing was already in progress (noop)
 *
 * @throws notFoundError if room doesn't exist
 * @throws forbiddenError if room is not in 'active' state
 * @throws internalError on DB or broadcast failure
 */
export async function executeDrawing(
  supabase: SupabaseDB,
  roomId: string
): Promise<DrawingResult | null> {
  const drawingStartedAt = new Date().toISOString();
  // One database transaction (migration 014): claim, winner selection,
  // payout/refund and finish commit together or roll back together.
  // A repeat call returns the recorded result and pays nothing again.
  const { data, error } = await supabase.rpc("draw_room_tx", {
    p_room_id: roomId,
  });
  if (error) {
    if (error.message.includes("ROOM_NOT_FOUND")) return null;
    logger.error("[drawing.service] draw_room_tx failed", error, { roomId });
    throw internalError("Failed to run the drawing.");
  }
  if (!data || data.status !== "drawn") {
    logger.warn("[drawing.service] Drawing already done", { roomId });
    return null;
  }
  const winnerRecords: WinnerRecord[] = data.winners.map((w) => ({
    room_id: roomId,
    user_id: w.user_id,
    selected_number: w.selected_number,
    sequence: w.sequence,
    username: w.username || "Lucky Winner",
    avatar_url: w.avatar_url,
  }));
  const drawingCompletedAt = new Date().toISOString();
  await broadcastDrawingEvents(supabase, roomId, winnerRecords, data.participant_count);
  return {
    roomId,
    winners: winnerRecords.map((w) => ({
      userId: w.user_id,
      selectedNumber: w.selected_number,
      sequence: w.sequence,
    })),
    drawingStartedAt,
    drawingCompletedAt,
    participantCount: data.participant_count,
    algorithm: "pg_random",
  };
}

// ──────────────────────────────────────────────
// broadcastDrawingEvents (internal)
// ──────────────────────────────────────────────

interface WinnerRecord {
  room_id: string;
  user_id: string;
  selected_number: number;
  sequence: number;
  username?: string;
  avatar_url?: string | null;
}

async function broadcastDrawingEvents(
  supabase: SupabaseDB,
  roomId: string,
  winners: WinnerRecord[],
  participantCount: number
): Promise<void> {
  await supabase.realtime.setAuth(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const channel = supabase.channel(`room:${roomId}`, { config: { private: true } });

  try {
    await channel.send({
      type: "broadcast",
      event: "room_state_change",
      payload: { roomId, newState: "drawing", timestamp: new Date().toISOString() },
    });

    await channel.send({
      type: "broadcast",
      event: "drawing_start",
      payload: { roomId, participantCount },
    });

    for (const winner of winners) {
      await sleep(100); // pace between announcements for animation timing
      await channel.send({
        type: "broadcast",
        event: "winner_selected",
        payload: {
          roomId,
          sequence: winner.sequence,
          userId: winner.user_id,
          username: winner.username || "Unknown",
          avatarUrl: winner.avatar_url || null,
          selectedNumber: winner.selected_number,
        },
      });
    }

    await channel.send({
      type: "broadcast",
      event: "drawing_complete",
      payload: { roomId, totalWinners: winners.length },
    });

    await channel.send({
      type: "broadcast",
      event: "room_state_change",
      payload: { roomId, newState: "finished", timestamp: new Date().toISOString() },
    });
  } catch (err) {
    // Broadcast failures are non-fatal — DB is already updated.
    // Clients will fetch from DB on next page load.
    logger.warn("[drawing.service] Broadcast failed (non-fatal)", { roomId, error: String(err) });
  } finally {
    await supabase.removeChannel(channel);
  }
}

// ──────────────────────────────────────────────
// resolveExpiredRooms (Lazy Evaluation / Cron Fallback)
// ──────────────────────────────────────────────

/**
 * Sweeps the database for any 'active' rooms that have passed their deadline
 * and securely executes the drawing.
 * Used for Lazy Evaluation during high-traffic page renders to bypass Vercel cron limits.
 * 
 * @param supabaseAdmin - The admin/service-role client
 */
let lastSweepAt = 0;
export async function resolveExpiredRooms(supabaseAdmin: SupabaseDB): Promise<void> {
  // Page renders used to sweep on every load (extra US -> Singapore query).
  // Once per 30s per instance is enough; cron and the room page still
  // resolve a specific room exactly at its deadline.
  if (Date.now() - lastSweepAt < 30_000) return;
  lastSweepAt = Date.now();
  try {
    const { data: expiredRoomsRaw, error } = await supabaseAdmin
      .from("rooms")
      .select("id")
      .eq("state", "active")
      .lte("deadline", new Date().toISOString());

    if (error || !expiredRoomsRaw || expiredRoomsRaw.length === 0) {
      return;
    }

    const expiredRooms = expiredRoomsRaw ?? [];

    // Process each room without blocking others
    await Promise.allSettled(
      expiredRooms.map(async (room) => {
        try {
          await executeDrawing(supabaseAdmin, room.id);
        } catch (e) {
          logger.error("[drawing.service] Failed to resolve expired room", e, { roomId: room.id });
        }
      })
    );
  } catch (err) {
    logger.error("[drawing.service] resolveExpiredRooms failed", err);
  }
}
