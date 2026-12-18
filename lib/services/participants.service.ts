/**
 * Participant Service — joining rooms and number selection.
 *
 * The primary race condition defense is the database-level UNIQUE constraint
 * on (room_id, selected_number). This service lets the DB handle atomicity —
 * no application-level locking required.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import type { Participant, ParticipantWithUser } from "@/lib/types";
import {
  notFoundError,
  forbiddenError,
  conflictError,
  validationError,
  internalError,
  isUniqueConstraintError,
} from "@/lib/utils/errors";
import { logger } from "@/lib/utils/logger";
import type { FingerprintHashes } from "@/lib/utils/fingerprint";

type SupabaseDB = SupabaseClient<Database>;

// ──────────────────────────────────────────────
// joinRoom
// ──────────────────────────────────────────────

/**
 * Joins a room and selects a number for the current user.
 *
 * Validation order (fail-fast, cheapest checks first):
 * 1. Fetch room — verify it exists and is active with a future deadline
 * 2. Validate selectedNumber is within the room's range
 * 3. INSERT into participants — UNIQUE constraints handle race conditions atomically
 *    - UNIQUE(room_id, selected_number) → 409 "Number already taken"
 *    - UNIQUE(room_id, user_id)         → 409 "Already joined this room"
 *
 * @throws notFoundError if room doesn't exist
 * @throws forbiddenError if room is not active or deadline has passed
 * @throws validationError if number is out of range
 * @throws conflictError if number is taken or user already joined
 */
export async function joinRoom(
  supabase: SupabaseDB,
  roomId: string,
  userId: string,
  selectedNumber: number,
  fp?: FingerprintHashes | null,
  ipHash?: string
): Promise<Participant> {
  // Step 1: Fetch the room
  const { data: room, error: roomError } = await supabase
    .from("rooms")
    .select("id, host_id, state, deadline, min_number, max_number, host_device_hash, host_legacy_hash")
    .eq("id", roomId)
    .single();

  if (roomError || !room) {
    if (roomError?.code === "PGRST116") throw notFoundError("Room");
    logger.error("[participants.service] joinRoom fetch room error", roomError ?? undefined, { roomId });
    throw internalError("Failed to load room.");
  }

  if (room.host_id === userId) {
    throw forbiddenError("The host cannot join their own giveaway.");
  }

  // Pooling block: a participant on the host's own device is the alt-account
  // workaround (alt hosts a pool room, main account wins it alone).
  const hostHashes = room as { host_device_hash?: string | null; host_legacy_hash?: string | null };
  // Exact or legacy match: a room hosted before fingerprint v2 stores
  // only the legacy hash, and the same phone must still be blocked.
  if (fp && [hostHashes.host_device_hash, hostHashes.host_legacy_hash]
      .some((h) => h && (h === fp.deviceHash || h === fp.legacyDeviceHash))) {
    throw forbiddenError(
      "This device hosted the room, so it cannot also join it. One device, one side of the draw."
    );
  }

  // Step 2: Validate room state (server-side, not relying solely on RLS)
  if (room.state !== "active") {
    throw forbiddenError(
      room.state === "drawing"
        ? "The drawing is already in progress. Number selection is closed."
        : "This room's drawing has finished. You can no longer join."
    );
  }

  if (new Date(room.deadline) <= new Date()) {
    throw forbiddenError(
      "The deadline for this room has passed. Number selection is closed."
    );
  }

  // Step 3: Validate number range
  if (
    !Number.isInteger(selectedNumber) ||
    selectedNumber < room.min_number ||
    selectedNumber > room.max_number
  ) {
    throw validationError(
      `Please select a number between ${room.min_number} and ${room.max_number}.`,
      { selectedNumber: `Must be between ${room.min_number} and ${room.max_number}` }
    );
  }

  // Step 3b: Claimed username required (clean 403, not an RLS 500).
  const { data: profile } = await supabase
    .from("users")
    .select("username")
    .eq("id", userId)
    .maybeSingle();
  if (!profile?.username || /guest|anonymous/i.test(profile.username)) {
    throw forbiddenError("Claim a username before joining a giveaway.");
  }

  // Step 3c: Same-device check across fingerprint versions. Rows joined
  // before v2 carry only the legacy hash in device_hash; new rows carry
  // exact + legacy. Unique indexes below close the race for new rows.
  if (fp) {
    const { data: sameDevice } = await supabase
      .from("participants")
      .select("id")
      .eq("room_id", roomId)
      .or(`device_hash.eq.${fp.deviceHash},device_hash.eq.${fp.legacyDeviceHash},legacy_hash.eq.${fp.legacyDeviceHash}`)
      .limit(1);
    if (sameDevice && sameDevice.length > 0) {
      throw conflictError(
        "This device already has a participant in this room. One device, one entry."
      );
    }
  }

  // Step 4: Insert — let UNIQUE constraints atomically reject duplicates
  const { data: participant, error: insertError } = await supabase
    .from("participants")
    .insert({
      room_id: roomId,
      user_id: userId,
      selected_number: selectedNumber,
      device_hash: fp?.deviceHash ?? null,
      legacy_hash: fp?.legacyDeviceHash ?? null,
      model_hash: fp?.modelHash ?? null,
      ip_hash: ipHash ?? null,
    } as never)
    .select()
    .single();

  if (insertError) {
    if (isUniqueConstraintError(insertError)) {
      // Determine which constraint was violated
      const detail = insertError.details ?? "";
      if (detail.includes("device_hash") || detail.includes("legacy_hash") || insertError.message?.includes("participants_room_device_key") || insertError.message?.includes("participants_room_legacy_key")) {
        throw conflictError(
          "This device already has a participant in this room. One device, one entry."
        );
      }
      if (detail.includes("selected_number") || detail.includes("room_id, selected_number")) {
        throw conflictError(
          `Number ${selectedNumber} has just been taken by someone else. Please choose a different number.`
        );
      }
      // Default: user already joined
      throw conflictError("You have already joined this room with a different number.");
    }
    logger.error("[participants.service] joinRoom insert error", insertError, {
      roomId,
      userId,
      selectedNumber,
    });
    throw internalError("Failed to join room. Please try again.");
  }

  logger.info("[participants.service] User joined room", {
    roomId,
    userId,
    selectedNumber,
  });

  return participant as Participant;
}

// ──────────────────────────────────────────────
// getParticipants
// ──────────────────────────────────────────────

/**
 * Returns all participants in a room, with their user info.
 */
export async function getParticipants(
  supabase: SupabaseDB,
  roomId: string
): Promise<ParticipantWithUser[]> {
  const { data, error } = await supabase
    .from("participants")
    .select(
      `
      id, room_id, user_id, selected_number, joined_at,
      user:users(id, username, avatar_url)
    `
    )
    .eq("room_id", roomId)
    .order("joined_at", { ascending: true });

  if (error) {
    logger.error("[participants.service] getParticipants error", error, { roomId });
    throw internalError("Failed to load participants.");
  }

  return (data ?? []).map((p) => ({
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
  }));
}

// ──────────────────────────────────────────────
// getAvailableNumbers
// ──────────────────────────────────────────────

/**
 * Returns the list of numbers NOT yet selected in a room.
 * Calculated from the room's min/max range minus taken numbers.
 *
 * Used by the NumberGrid/NumberDropdown to show availability.
 * Only called for rooms with range ≤ 500 (larger ranges use NumberInput).
 */
export async function getAvailableNumbers(
  supabase: SupabaseDB,
  roomId: string,
  minNumber: number,
  maxNumber: number
): Promise<{
  takenNumbers: number[];
  availableNumbers: number[];
  total: number;
  taken: number;
  available: number;
}> {
  const { data, error } = await supabase
    .from("participants")
    .select("selected_number")
    .eq("room_id", roomId);

  if (error) {
    logger.error("[participants.service] getAvailableNumbers error", error, { roomId });
    throw internalError("Failed to load number availability.");
  }

  const takenNumbers = (data ?? []).map((p) => p.selected_number);
  const takenSet = new Set(takenNumbers);

  const total = maxNumber - minNumber + 1;

  // Only compute full list for manageable ranges (≤ 500)
  const availableNumbers: number[] = [];
  if (total <= 500) {
    for (let n = minNumber; n <= maxNumber; n++) {
      if (!takenSet.has(n)) availableNumbers.push(n);
    }
  }

  return {
    takenNumbers,
    availableNumbers,
    total,
    taken: takenNumbers.length,
    available: total - takenNumbers.length,
  };
}

// ──────────────────────────────────────────────
// isNumberAvailable
// ──────────────────────────────────────────────

/**
 * Checks if a specific number is still available in a room.
 * Used by NumberInput (> 500 range) before confirming a selection.
 */
export async function isNumberAvailable(
  supabase: SupabaseDB,
  roomId: string,
  number: number
): Promise<boolean> {
  const { data, error } = await supabase
    .from("participants")
    .select("id")
    .eq("room_id", roomId)
    .eq("selected_number", number)
    .maybeSingle();

  if (error) {
    logger.error("[participants.service] isNumberAvailable error", error, { roomId, number });
    throw internalError("Failed to check number availability.");
  }

  return data === null; // null means no row found → number is available
}
