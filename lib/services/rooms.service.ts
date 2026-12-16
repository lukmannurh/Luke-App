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

type SupabaseDB = SupabaseClient<Database>;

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

  const { title, description, minNumber, maxNumber, deadline, totalWinners, prizePool } =
    result.data;

  // Creating a room is FREE. Anti-spam: one active room per host
  // (also enforced by a partial unique index in migration 009).
  const { data: activeRoom } = await supabase
    .from("rooms")
    .select("id")
    .eq("host_id", userId)
    .eq("state", "active")
    .maybeSingle();
  if (activeRoom) {
    throw forbiddenError("You already have an active room. Wait for it to finish first.");
  }

  // Optional host-funded prize pool: deduct with optimistic lock so a
  // double-click / parallel request cannot double-spend.
  // MUST run with the admin client (migration 007 locks credits).
  if (prizePool > 0) {
    let deducted = false;
    for (let attempt = 0; attempt < 3 && !deducted; attempt++) {
      const { data: userRecord, error: userError } = await supabase
        .from("users")
        .select("credits")
        .eq("id", userId)
        .single();
      if (userError || !userRecord) {
        throw internalError("Failed to verify user profile.");
      }
      if (userRecord.credits < prizePool) {
        throw forbiddenError("Insufficient credits for that prize pool.");
      }
      const { data: updated, error: deductError } = await supabase
        .from("users")
        .update({ credits: userRecord.credits - prizePool })
        .eq("id", userId)
        .eq("credits", userRecord.credits)
        .select("id");
      if (deductError) {
        logger.error("[rooms.service] prize pool deduction failed", deductError);
        throw internalError("Failed to create room. Please try again.");
      }
      deducted = (updated?.length ?? 0) > 0;
    }
    if (!deducted) {
      throw forbiddenError("Balance changed while creating the room. Try again.");
    }
  }

  const refundPool = async () => {
    if (prizePool <= 0) return;
    await supabase.rpc("adjust_credits", {
      p_user_id: userId,
      p_amount: prizePool,
      p_description: "Refund: Room Creation Failed",
    });
  };

  // Insert room; refund the prize pool on failure.
  const { data: room, error } = await supabase
    .from("rooms")
    .insert({
      host_id: userId,
      title,
      description,
      min_number: minNumber,
      max_number: maxNumber,
      deadline,
      total_winners: totalWinners,
      prize_pool: prizePool,
      state: "active",
    })
    .select()
    .single();

  if (error || !room) {
    await refundPool();
    if (error?.code === "23505") {
      throw forbiddenError("You already have an active room. Wait for it to finish first.");
    }
    logger.error("[rooms.service] createRoom DB error", error ?? undefined);
    throw internalError("Failed to create room. Please try again.");
  }

  if (prizePool > 0) {
    const { error: txError } = await supabase
      .from("transactions")
      .insert({ user_id: userId, amount: -prizePool, description: "Prize Pool" });
    if (txError) {
      logger.error("[rooms.service] transaction log failed", txError, { roomId: room.id });
    }
  }

  logger.info("[rooms.service] Room created", {
    roomId: room.id,
    userId,
    title: room.title,
  });

  return room as Room;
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

  let query = supabase
    .from("rooms")
    .select(
      `
      id, host_id, title, description, min_number, max_number,
      deadline, total_winners, prize_pool, state, created_at,
      host:users!rooms_host_id_fkey(id, username, avatar_url),
      participants(count)
    `,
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
    host_id: row.host_id,
    host: {
      id: row.host?.id ?? row.host_id,
      username: row.host?.username ?? "Unknown",
      avatar_url: row.host?.avatar_url ?? null,
    },
    title: row.title,
    description: row.description,
    min_number: row.min_number,
    max_number: row.max_number,
    deadline: row.deadline,
    total_winners: row.total_winners,
    state: row.state as RoomState,
    created_at: row.created_at,
    prize_pool: row.prize_pool ?? 0,
    participant_count: row.participants?.[0]?.count ?? 0,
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
      host:users!rooms_host_id_fkey(id, username, avatar_url),
      participants(
        id, room_id, user_id, selected_number, joined_at,
        user:users(id, username, avatar_url)
      ),
      winners(
        id, room_id, user_id, selected_number, sequence, selected_at,
        user:users(id, username, avatar_url)
      )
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

  return {
    id: row.id,
    host_id: row.host_id,
    host: {
      id: row.host?.id ?? row.host_id,
      username: row.host?.username ?? "Unknown",
      avatar_url: row.host?.avatar_url ?? null,
    },
    title: row.title,
    description: row.description,
    min_number: row.min_number,
    max_number: row.max_number,
    deadline: row.deadline,
    total_winners: row.total_winners,
    prize_pool: row.prize_pool ?? 0,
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
      user: {
        id: p.user?.id ?? p.user_id,
        username: p.user?.username ?? "Unknown",
        avatar_url: p.user?.avatar_url ?? null,
      },
    })),
    winners: (row.winners ?? []).map((w) => ({
      id: w.id,
      room_id: w.room_id,
      user_id: w.user_id,
      selected_number: w.selected_number,
      sequence: w.sequence,
      selected_at: w.selected_at,
      user: {
        id: w.user?.id ?? w.user_id,
        username: w.user?.username ?? "Unknown",
        avatar_url: w.user?.avatar_url ?? null,
      },
    })),
    participant_count: (row.participants ?? []).length,
  };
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
