import { NextResponse, type NextRequest } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getRoomById, deleteRoom, sanitizeRoomForViewer } from "@/lib/services/rooms.service";
import { formatErrorResponse, unauthorizedError } from "@/lib/utils/errors";
import { logger } from "@/lib/utils/logger";

interface RouteParams {
  params: Promise<{ id: string }>;
}

// ──────────────────────────────────────────────
// GET /api/rooms/[id]
// Returns full room detail with host, participants, and winners.
// ──────────────────────────────────────────────
export async function GET(_request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw unauthorizedError();

    const room = sanitizeRoomForViewer(await getRoomById(createAdminClient(), id), user.id);
    return NextResponse.json(room, { status: 200 });
  } catch (err) {
    const { body, status } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}

// ──────────────────────────────────────────────
// DELETE /api/rooms/[id]
// Deletes an active room. Only the host can do this.
// ──────────────────────────────────────────────
export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw unauthorizedError();

    // Admin client: refund updates credits, locked to service_role (007).
    // Host ownership is still verified inside deleteRoom.
    await deleteRoom(createAdminClient(), id, user.id);

    logger.info("[DELETE /api/rooms/[id]] Room deleted", { roomId: id, userId: user.id });
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    const { body, status } = formatErrorResponse(err);
    return NextResponse.json(body, { status });
  }
}
