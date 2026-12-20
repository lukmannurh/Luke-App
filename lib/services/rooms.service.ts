/**
 * Room Service — CRUD operations for giveaway rooms.
 *
 * All functions accept a Supabase client instance so they work with both
 * the anon client (user-scoped, RLS-enforced) and the admin client (cron/draw).
 * API routes create the client and pass it in — services do not create clients directly.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import type {
  Room,
  RoomDetail,
  RoomListItem,
  RoomsListResponse,
  RoomState,
} from "@/lib/types";
import { createRoomSchema, roomsQuerySchema } from "@/lib/utils/validation";
import {
  notFoundError,
  forbiddenError,
  validationError,
  internalError,
} from "@/lib/utils/errors";
import { logger } from "@/lib/utils/logger";
import { fetchPublicProfiles, profileOrUnknown } from "@/lib/public-profiles";
import { parseFingerprint } from "@/lib/utils/fingerprint";

type SupabaseDB = SupabaseClient<Database>;

/** 08…/62…/+62… -> 62…; empty/invalid -> null. */
export function normalizeWhatsapp(raw?: string | null): string | null {
  let n = String(raw ?? "").replace(/\D/g, "");
  if (n.startsWith("0")) n = "62" + n.slice(1);
  return /^62\d{8,14}$/.test(n) ? n : null;
}

// ──────────────────────────────────────────────
// createRoom
// ──────────────────────────────────────────────

export interface CreateRoomData {
  title: string;
  description: string;
  minNumber: number;
  maxNumber: number;
  deadline: string;
  totalWinners: number;
  prizePool?: number;
  claimExpiryMinutes?: number | null;
  hostWhatsapp?: string;
  deviceFingerprint: string;
}

/**
 * Creates a new giveaway room.
 * Validates input with Zod, inserts into DB, returns the created room.
 *
 * @throws AppError on validation failure or DB error
 */
export async function createRoom(
  supabase: SupabaseDB,
  userId: string,
  data: CreateRoomData
): Promise<Room> {
  // Validate with Zod
  const result = createRoomSchema.safeParse(data);
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const path = issue.path.join(".");
      if (!fields[path]) fields[path] = issue.message;
    }
    logger.warn("[createRoom] validation failed", { fields: Object.keys(fields) });
    throw validationError("Room data is invalid.", fields);
  }

  const { title, description, minNumber, maxNumber, deadline, totalWinners, prizePool, claimExpiryMinutes, hostWhatsapp, deviceFingerprint } =
    result.data;

  // Creating a room is FREE; the optional prize pool is deducted in the
  // same database transaction as the room insert (migration 014), so a
  // failure can never strand deducted credits or mint a free pool.
  const { data: room, error } = await supabase.rpc("create_room_tx", {
    p_host_id: userId,
    p_title: title,
    p_description: description,
    p_min_number: minNumber,
    p_max_number: maxNumber,
    p_deadline: deadline,
    p_total_winners: totalWinners,
    p_prize_pool: prizePool,
  });
  if (error || !room) {
    const msg = error?.message ?? "";
    if (msg.includes("ACTIVE_ROOM_EXISTS") || error?.code === "23505") {
      throw forbiddenError("You already have an active room. Wait for it to finish first.");
    }
    if (msg.includes("INSUFFICIENT_CREDITS")) {
      throw forbiddenError("Insufficient credits for that prize pool.");
    }
    if (msg.includes("RATE_LIMIT_ROOMS")) {
      throw forbiddenError("You've created too many rooms recently. Try again later.");
    }
    logger.error("[rooms.service] create_room_tx failed", error ?? undefined);
    throw internalError("Failed to create room. Please try again.");
  }
  const created = room as unknown as Room;
  // Record the host device (hash only) so join can block a participant on
  // the host's own device — the welcome-credit pooling workaround.
  const fp = parseFingerprint(deviceFingerprint);
  const { error: hashError } = await supabase
    .from("rooms")
    .update({
      claim_expiry_minutes: claimExpiryMinutes ?? null,
      host_whatsapp: normalizeWhatsapp(hostWhatsapp),
      host_device_hash: fp?.deviceHash ?? null,
      host_legacy_hash: fp?.legacyDeviceHash ?? null,
      host_model_hash: fp?.modelHash ?? null,
    } as never)
    .eq("id", created.id);
  if (hashError) {
    logger.error("[rooms.service] host_device_hash update failed", hashError, { roomId: created.id });
  }
  logger.info("[rooms.service] Room created", { roomId: created.id, userId });
  // Return the values just written, not the pre-update RPC row (which still
  // carries the column defaults, e.g. claim_expiry_minutes = 5).
  return {
    ...created,
    claim_expiry_minutes: claimExpiryMinutes ?? null,
    host_whatsapp: normalizeWhatsapp(hostWhatsapp),
  } as Room;
}

// ──────────────────────────────────────────────
// getRooms
// ──────────────────────────────────────────────

export interface GetRoomsOptions {
  state?: RoomState;
  page?: number;
  limit?: number;
}

/**
 * Returns a paginated, optionally filtered list of rooms with participant counts.
 */
export async function getRooms(
  supabase: SupabaseDB,
  options: GetRoomsOptions = {}
): Promise<RoomsListResponse> {
  const parsed = roomsQuerySchema.safeParse(options);
  const { state, page, limit } = parsed.success
    ? parsed.data
    : { state: undefined, page: 1, limit: 20 };

  const from = (page - 1) * limit;
  const to = from + limit - 1;

  // Column-limited view: no host_id, share_code only for the host.
  let query = supabase
    .from("public_rooms")
    .select(
      "id, title, description, min_number, max_number, deadline, total_winners, prize_pool, state, created_at, share_code, is_host, host_username, host_avatar_url, participant_count",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (state) {
    query = query.eq("state", state);
  }

  const { data, error, count } = await query;

  if (error) {
    logger.error("[rooms.service] getRooms DB error", error);
    throw internalError("Failed to load rooms.");
  }

  const rooms: RoomListItem[] = (data ?? []).map((row) => ({
    id: row.id,
    is_host: row.is_host,
    host: { id: "", username: row.host_username ?? "Unknown", avatar_url: row.host_avatar_url },
    title: row.title,
    description: row.description,
    min_number: row.min_number,
    max_number: row.max_number,
    deadline: row.deadline,
    total_winners: row.total_winners,
    state: row.state as RoomState,
    created_at: row.created_at,
    prize_pool: row.prize_pool ?? 0,
    share_code: row.share_code,
    participant_count: row.participant_count ?? 0,
  }));

  const total = count ?? 0;
  const totalPages = Math.ceil(total / limit);

  return {
    rooms,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
}

// ──────────────────────────────────────────────
// getRoomById
// ──────────────────────────────────────────────

/**
 * Fetches a single room with its host, participants, and winners.
 * Server-only: callers pass the admin client because host_id/share_code
 * are revoked from the user API (migration 020/021), then strip those
 * fields for non-hosts with sanitizeRoomForViewer before responding.
 *
 * @throws notFoundError if room doesn't exist
 */
export async function getRoomById(
  supabase: SupabaseDB,
  roomId: string
): Promise<RoomDetail> {
  const { data: room, error } = await supabase
    .from("rooms")
    .select(
      `
      *,
      participants(id, room_id, user_id, selected_number, joined_at),
      winners(id, room_id, user_id, selected_number, sequence, selected_at, claim_deadline)
    `
    )
    .eq("id", roomId)
    .single();

  if (error || !room) {
    if (error?.code === "PGRST116") throw notFoundError("Room");
    logger.error("[rooms.service] getRoomById DB error", error ?? undefined, { roomId });
    throw internalError("Failed to load room.");
  }

  const row = room;
  const profiles = await fetchPublicProfiles(supabase, [
    row.host_id,
    ...(row.participants ?? []).map((p) => p.user_id),
    ...(row.winners ?? []).map((w) => w.user_id),
  ]);

  return {
    id: row.id,
    host_id: row.host_id,
    host: profileOrUnknown(profiles, row.host_id),
    title: row.title,
    description: row.description,
    min_number: row.min_number,
    max_number: row.max_number,
    deadline: row.deadline,
    total_winners: row.total_winners,
    prize_pool: row.prize_pool ?? 0,
    share_code: (row as {share_code?: string}).share_code,
    state: row.state as RoomState,
    created_at: row.created_at,
    drawing_algorithm: row.drawing_algorithm ?? null,
    drawing_participant_count: row.drawing_participant_count ?? null,
    drawing_started_at: row.drawing_started_at ?? null,
    drawing_completed_at: row.drawing_completed_at ?? null,
    participants: (row.participants ?? []).map((p) => ({
      id: p.id,
      room_id: p.room_id,
      user_id: p.user_id,
      selected_number: p.selected_number,
      joined_at: p.joined_at,
      user: profileOrUnknown(profiles, p.user_id),
    })),
    winners: (row.winners ?? []).map((w) => ({
      id: w.id,
      room_id: w.room_id,
      user_id: w.user_id,
      selected_number: w.selected_number,
      sequence: w.sequence,
      selected_at: w.selected_at,
      claim_deadline: (w as { claim_deadline?: string | null }).claim_deadline ?? null,
      user: profileOrUnknown(profiles, w.user_id),
    })),
    participant_count: (row.participants ?? []).length,
  };
}

/** host_id and share_code are host-only signals. Everyone else gets the
 *  public room content without them, so an unshared link cannot be
 *  reconstructed from API responses or page payloads. */
export function sanitizeRoomForViewer(room: RoomDetail, viewerId: string): RoomDetail {
  if (viewerId === room.host_id) return room;
  return { ...room, host_id: "", share_code: undefined };
}

// ──────────────────────────────────────────────
// deleteRoom
// ──────────────────────────────────────────────

/**
 * Deletes a room. Only the host can delete, and only when the room is active.
 *
 * @throws notFoundError if room doesn't exist
 * @throws forbiddenError if user is not the host or room is not active
 */
export async function deleteRoom(
  supabase: SupabaseDB,
  roomId: string,
  userId: string
): Promise<void> {
  // First fetch to verify ownership and state
  const { data: room, error: fetchError } = await supabase
    .from("rooms")
    .select("id, host_id, state, prize_pool")
    .eq("id", roomId)
    .single();

  if (fetchError || !room) {
    if (fetchError?.code === "PGRST116") throw notFoundError("Room");
    throw internalError("Failed to find room.");
  }

  if (room.host_id !== userId) {
    throw forbiddenError("Only the room host can delete this room.");
  }
  // Only an active room can be deleted. Deleting a finished room would
  // erase winner history and refund an already-distributed prize pool.
  if (room.state !== "active") {
    throw forbiddenError("Only an active room can be deleted.");
  }

  // Atomic: the state condition re-checks at delete time, so a room that
  // started drawing in parallel cannot be deleted (and refunded) mid-draw.
  // MUST run with the admin client so the refund can update credits.
  const { data: deleted, error: deleteError } = await supabase
    .from("rooms")
    .delete()
    .eq("id", roomId)
    .eq("host_id", userId)
    .eq("state", "active")
    .select("id");

  if (deleteError) {
    logger.error("[rooms.service] deleteRoom DB error", deleteError, { roomId, userId });
    throw internalError("Failed to delete room.");
  }
  if (!deleted || deleted.length === 0) {
    throw forbiddenError("Only an active room can be deleted.");
  }

  // Refund any host-funded prize pool.
  const pool = room.prize_pool ?? 0;
  if (pool > 0) {
    await supabase.rpc("adjust_credits", {
      p_user_id: userId,
      p_amount: pool,
      p_description: "Refund: Room Deleted",
    });
  }

  logger.info("[rooms.service] Room deleted", { roomId, userId });
}
