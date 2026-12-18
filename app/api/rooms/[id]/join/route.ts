import { NextResponse, type NextRequest } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { joinRoom } from "@/lib/services/participants.service";
import { joinRoomSchema } from "@/lib/utils/validation";
import { joinRoomLimiter, joinIpLimiter } from "@/lib/utils/rate-limit";
import { parseFingerprint } from "@/lib/utils/fingerprint";
import {
  formatErrorResponse,
  unauthorizedError,
  validationError,
} from "@/lib/utils/errors";
import { logger } from "@/lib/utils/logger";
import { createHash } from "crypto";

interface RouteParams {
  params: Promise<{ id: string }>;
}


// ──────────────────────────────────────────────
// POST /api/rooms/[id]/join
// Joins a room and selects a number.
// Rate limited: 5 per minute per user.
// ──────────────────────────────────────────────
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { id: roomId } = await params;
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw unauthorizedError();

    // Rate limiting: 5 joins per minute per user
    const limitResult = joinRoomLimiter.check(`joinRoom:${user.id}`);
    if (!limitResult.allowed) {
      logger.warn("[POST /api/rooms/[id]/join] Rate limit hit", { userId: user.id, roomId });
      return NextResponse.json(
        { error: { code: "RATE_LIMIT_EXCEEDED", message: "You're selecting numbers too quickly. Please slow down." } },
        {
          status: 429,
          headers: {
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": String(limitResult.resetAt),
          },
        }
      );
    }

    // Parse + validate body
    const body = await request.json();
    const parsed = joinRoomSchema.safeParse(body);
    if (!parsed.success) {
      throw validationError("Invalid request.", {
        selectedNumber: parsed.error.issues[0]?.message ?? "Invalid number",
      });
    }

    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    // Per-IP join velocity: 120/hour keeps a 50-guest shared-WiFi event
    // comfortably inside the limit while stopping scripted mass-join.
    if (!joinIpLimiter.check(`joinIp:${ip}`).allowed) {
      return NextResponse.json(
        { error: { code: "RATE_LIMIT_EXCEEDED", message: "Too many joins from this network. Please try again later." } },
        { status: 429 }
      );
    }
    const hash = (v: string) => createHash("sha256").update("luke:" + v).digest("hex");
    // Admin client: direct participant inserts are revoked (migration 016)
    // so the device check cannot be bypassed via the user API.
    const participant = await joinRoom(
      createAdminClient() as never,
      roomId,
      user.id,
      parsed.data.selectedNumber,
      parseFingerprint(parsed.data.deviceFingerprint),
      hash(ip)
    );

    // Immediate participant count broadcast
    await broadcastCount(roomId);

    logger.info("[POST /api/rooms/[id]/join] User joined", {
      roomId,
      userId: user.id,
      selectedNumber: parsed.data.selectedNumber,
    });

    return NextResponse.json(participant, { status: 201 });
  } catch (err) {
    const { body, status } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

/**
 * Broadcasts participant count instantly to all clients.
 */
async function broadcastCount(roomId: string) {
  // Service role only: room broadcast channels are private and users
  // cannot send on them (migration 014), so forged events are impossible.
  const supabase = createAdminClient();
  try {
    const { count } = await supabase
      .from("participants")
      .select("*", { count: "exact", head: true })
      .eq("room_id", roomId);

    await supabase.realtime.setAuth(process.env.SUPABASE_SERVICE_ROLE_KEY);
    const channel = supabase.channel(`room:${roomId}`, { config: { private: true } });
    await channel.send({
      type: "broadcast",
      event: "participant_count_update",
      payload: { roomId, count: count ?? 0 },
    });
    await supabase.removeChannel(channel);
  } catch {
    // Non-fatal — participant is already saved in DB
  }
}
