import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Coins, Crown, Gift, Trophy, Clock } from "lucide-react";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { ShareRoomButton } from "@/components/rooms/ShareRoomButton";
import { PrizeClaim } from "@/components/rooms/PrizeClaim";
import { getRoomById, sanitizeRoomForViewer } from "@/lib/services/rooms.service";
import { WinnerDisplay } from "@/components/drawing/WinnerDisplay";
import { ParticipantList } from "@/components/participants/ParticipantList";
import { DeleteRoomButton } from "@/components/rooms/DeleteRoomButton";
import { RoomDetailClient } from "@/components/rooms/RoomDetailClient";
import { StateBadge } from "@/components/rooms/RoomCard";
import { LocalTime } from "@/components/shared/LocalTime";
import { Tr } from "@/components/i18n/Tr";
import { createHash } from "crypto";

interface PageProps {
  params: Promise<{ id: string }>;
}

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const room = await getRoomById(createAdminClient(), id).catch(() => null);
  if (!room) return { title: "Room not found: Luke App" };
  return {
    title: `${room.title}: Luke App`,
    description: room.description,
  };
}

/**
 * Room Detail Page — Lovable UI + existing backend logic preserved.
 * - active/drawing: RoomDetailClient (number picker, realtime, countdown)
 * - finished: WinnerDisplay + ParticipantList (static server-rendered)
 */
export default async function RoomDetailPage({ params }: PageProps) {
  const { id } = await params;
  const supabase = await createClient();

  const [fullRoom, authResult] = await Promise.all([
    getRoomById(createAdminClient(), id).catch(() => null),
    supabase.auth.getUser(),
  ]);

  if (!fullRoom) notFound();

  const currentUserId = authResult.data.user?.id ?? "";
  // Disqualified list with reasons, visible to everyone in the room.
  const adminForDisq = createAdminClient();
  const { data: disqRows } = await adminForDisq
    .from("room_disqualified" as never)
    .select("user_id,reason,created_at")
    .eq("room_id", id)
    .order("created_at") as { data: { user_id: string; reason: string }[] | null };
  const disqIds = (disqRows ?? []).map((d) => d.user_id);
  const { data: disqProfiles } = disqIds.length
    ? await adminForDisq.from("public_profiles").select("id,username").in("id", disqIds)
    : { data: [] as { id: string; username: string }[] };
  const disqName = new Map((disqProfiles ?? []).map((pr) => [pr.id, pr.username]));
  const disqualified = (disqRows ?? []).map((d) => ({ username: disqName.get(d.user_id) ?? "Unknown", reason: d.reason }));
  // Public draw proof: fingerprint of participants+numbers+winners.
  const proofSource = [
    fullRoom.id,
    ...fullRoom.participants.map((pt) => `${pt.user.username}:${pt.selected_number}`).sort(),
    ...fullRoom.winners.map((w) => `W${w.sequence}:${w.user.username}:${w.selected_number}`),
  ].join("|");
  const drawProof = createHash("sha256").update(proofSource).digest("hex").slice(0, 16).toUpperCase();
  // C3: keep every proof code. A replacement winner changes the code, so
  // record each new code with its winner snapshot; old announcements stay
  // verifiable against the history list. Self-healing on page load covers
  // redraws from the host button and the claim-timeout cron alike.
  const winnersSnapshot = fullRoom.winners
    .slice().sort((a, b) => a.sequence - b.sequence)
    .map((w) => `#${w.sequence} ${w.user.username} (${w.selected_number})`).join(", ");
  let drawProofHistory: { proof: string; winners: string; createdAt: string }[] = [];
  if (fullRoom.state === "finished") {
    const { data: histRows } = await adminForDisq
      .from("draw_proof_history" as never).select("proof,winners,created_at")
      .eq("room_id", id).order("created_at") as { data: { proof: string; winners: string; created_at: string }[] | null };
    drawProofHistory = (histRows ?? []).map((h) => ({ proof: h.proof, winners: h.winners, createdAt: h.created_at }));
    if (!drawProofHistory.some((h) => h.proof === drawProof)) {
      const nowIso = new Date().toISOString();
      // Idempotent: unique (room_id, proof) + ignoreDuplicates, so
      // concurrent page loads cannot add duplicate history rows.
      await adminForDisq.from("draw_proof_history" as never)
        .upsert({ room_id: id, proof: drawProof, winners: winnersSnapshot } as never,
          { onConflict: "room_id,proof", ignoreDuplicates: true });
      drawProofHistory = [...drawProofHistory, { proof: drawProof, winners: winnersSnapshot, createdAt: nowIso }];
    }
  }
  // WhatsApp confirmation goes to the number saved on THIS room;
  // legacy profile number only as fallback for older rooms.
  const { data: roomWa } = await adminForDisq
    .from("rooms").select("host_whatsapp,claim_expiry_minutes" as never).eq("id", id)
    .maybeSingle() as { data: { host_whatsapp: string | null; claim_expiry_minutes: number | null } | null };
  let hostWhatsapp = roomWa?.host_whatsapp ?? null;
  if (!hostWhatsapp) {
    const { data: hostRow } = await adminForDisq
      .from("users").select("whatsapp_number" as never).eq("id", fullRoom.host_id)
      .maybeSingle() as { data: { whatsapp_number: string | null } | null };
    hostWhatsapp = hostRow?.whatsapp_number ?? null;
  }
  const claimExpiryMinutes = roomWa ? roomWa.claim_expiry_minutes : 5;
  // Public claim status (names + status only, never numbers).
  const { data: claimRows } = await adminForDisq
    .from("prize_claims").select("winner_user_id,status").eq("room_id", id).neq("status", "cancelled");
  const claimIds = (claimRows ?? []).map((c) => c.winner_user_id);
  const { data: claimProfiles } = claimIds.length
    ? await adminForDisq.from("public_profiles").select("id,username").in("id", claimIds)
    : { data: [] as { id: string; username: string }[] };
  const claimName = new Map((claimProfiles ?? []).map((pr) => [pr.id, pr.username]));
  const publicClaims = (claimRows ?? []).map((c) => ({ username: claimName.get(c.winner_user_id) ?? "Unknown", status: c.status }));
  const isHost = currentUserId === fullRoom.host_id;
  const room = sanitizeRoomForViewer(fullRoom, currentUserId);
  // Host-only dupe signals. Exact device matches are blocked at join, so
  // these are review flags, never auto-blocks: shared Wi-Fi and identical
  // phone models are normal in a group. Host removes before the draw.
  let flags: Record<string, string[]> | undefined;
  if (isHost) {
    const admin = createAdminClient();
    const { data: rows } = await admin
      .from("participants")
      .select("id,user_id,device_hash,ip_hash,model_hash,joined_at")
      .eq("room_id", room.id);
    const list = (rows ?? []) as Array<Record<string, string | null>>;
    const count = (k: string) => { const m = new Map<string, number>(); list.forEach((r) => { if (r[k]) m.set(r[k]!, (m.get(r[k]!) ?? 0) + 1); }); return m; };
    const dc = count("device_hash"), ic = count("ip_hash"), mc = count("model_hash");
    const { data: profiles } = await admin
      .from("users")
      .select("id,username,created_at")
      .in("id", list.map((r) => r.user_id).filter(Boolean) as string[]);
    const byId = new Map((profiles ?? []).map((p) => [p.id, p]));
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    const names = list.map((r) => norm(byId.get(r.user_id ?? "")?.username ?? ""));
    const similarName = (i: number) => names.some((other, j) => {
      if (i === j || !names[i] || !other) return false;
      const a = names[i], b = other;
      if (a === b) return true;
      // One is a prefix of the other (budi / budi2) or edit distance 1.
      if (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a))) return true;
      if (Math.abs(a.length - b.length) > 1) return false;
      let diff = 0;
      for (let k = 0; k < Math.max(a.length, b.length); k++) if (a[k] !== b[k]) diff++;
      return diff <= 1;
    });
    flags = {};
    list.forEach((r, i) => {
      const f: string[] = [];
      if (r.device_hash && (dc.get(r.device_hash) ?? 0) > 1) f.push("flagSameDevice");
      // Similar hardware on a different exact device: possible second
      // browser on one phone, or just the same phone model. Flag only.
      if (r.model_hash && (mc.get(r.model_hash) ?? 0) > 1 && !(r.device_hash && (dc.get(r.device_hash) ?? 0) > 1)) f.push("flagSimilarDevice");
      if (r.ip_hash && (ic.get(r.ip_hash) ?? 0) > 1) f.push("flagSameNetwork");
      const created = byId.get(r.user_id ?? "")?.created_at;
      // Account created less than 24h before joining this room.
      if (created && r.joined_at && new Date(r.joined_at).getTime() - new Date(created).getTime() < 24 * 60 * 60 * 1000) f.push("flagNewAccount");
      if (similarName(i)) f.push("flagSimilarName");
      if (f.length) flags![r.id!] = f;
    });
  }
  const takenNumbers = room.participants.map((p) => p.selected_number);

  // Accent colour from room id
  const accentOptions = [
    "bg-lime text-lime-foreground",
    "bg-pink text-pink-foreground",
    "bg-sky text-sky-foreground",
    "bg-coin text-coin-foreground",
  ];
  const accentClass = accentOptions[room.id.charCodeAt(0) % accentOptions.length];

  return (
    <>
      {/* Back link */}
      <Link
        href="/rooms"
        className="inline-flex min-h-[44px] items-center gap-1 font-display text-sm text-muted-foreground"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" /> <Tr k="browseRooms" />
      </Link>

      {/* Room info card */}
      <div className="brutal mt-3 rounded-2xl bg-card p-5 text-card-foreground">
        <div className="flex items-start justify-between gap-2">
          <span
            className={`brutal flex h-12 w-12 items-center justify-center rounded-xl font-display text-xl ${accentClass}`}
          >
            <Gift className="h-6 w-6" strokeWidth={2.5} aria-hidden="true" />
          </span>
          <div className="flex items-center gap-2">
            <StateBadge state={room.state} />
            {isHost && (
              <span className="brutal-press-sm inline-flex items-center gap-1 rounded-full bg-coin px-2.5 py-0.5 text-xs font-bold text-coin-foreground">
                <Crown className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                <Tr k="hostBadge" />
              </span>
            )}
          </div>
        </div>

        <h1 className="mt-3 font-display text-2xl leading-tight tracking-tight">{room.title}</h1>
        <p className="mt-1 text-sm font-medium text-muted-foreground"><Tr k="by" /> {room.host.username}</p>
        <p className="mt-3 text-sm leading-relaxed">{room.description}</p>

        {/* Meta badges */}
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="brutal flex items-center gap-1.5 rounded-lg bg-coin px-2.5 py-1 font-display text-sm text-coin-foreground">
            <Coins className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
            {room.prize_pool > 0 ? <Tr k="prizePoolCredits" vars={{ credits: room.prize_pool }} /> : <Tr k="freeRoom" />}
          </span>
          {/* Participant count lives in RoomDetailClient (one live source);
              a server badge here went stale and disagreed with it. */}
          <MetaBadge
            icon={<Trophy className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />}
            text={<>{room.total_winners} <Tr k={room.total_winners === 1 ? "winner" : "winners"} /></>}
          />
          <MetaBadge
            icon={<Clock className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />}
            text={<LocalTime iso={room.deadline} format="deadline" />}
          />
        </div>

        {isHost && room.share_code && (
          <div className="mt-4"><ShareRoomButton shareCode={room.share_code} /></div>
        )}
        {/* Host delete action */}
        {isHost && room.state === "active" && (
          <div className="mt-4">
            <DeleteRoomButton roomId={room.id} roomTitle={room.title} />
          </div>
        )}
      </div>

      {/* State-based body */}
      {room.state === "finished" ? (
        <>
          {/* Winners */}
          <section className="mt-5">
            <h2 className="flex items-center gap-2 font-display text-lg">
              <Trophy className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
              <Tr k="winnersHeading" />
            </h2>
            <WinnerDisplay
              room={{
                id: room.id,
                title: room.title,
                host: room.host,
                drawingCompletedAt: room.drawing_completed_at,
                drawingParticipantCount: room.drawing_participant_count,
              }}
              winners={room.winners.map((w) => ({
                userId: w.user_id,
                username: w.user.username,
                avatarUrl: w.user.avatar_url,
                selectedNumber: w.selected_number,
                sequence: w.sequence,
              }))}
              currentUserId={currentUserId}
              isHost={isHost}
              disqualified={disqualified}
              drawProof={drawProof}
              drawProofHistory={drawProofHistory}
              publicClaims={publicClaims}
            />
          </section>

          <PrizeClaim roomId={room.id} roomTitle={room.title} isHost={isHost} hostWhatsapp={hostWhatsapp} claimExpiryMinutes={claimExpiryMinutes} isWinner={room.winners.some((w) => w.user_id === currentUserId)} winnerInfo={(() => { const w = room.winners.find((x) => x.user_id === currentUserId); return w ? { username: w.user.username, number: w.selected_number, claimDeadline: w.claim_deadline ?? null } : null; })()} />

          {/* All participants */}
          <section className="mt-6">
            <h2 className="font-display text-lg"><Tr k="participantsHeading" /></h2>
            <div className="mt-3">
              <ParticipantList
                participants={room.participants}
                currentUserId={currentUserId}
                flags={flags} roomId={room.id} isHost={isHost}
              />
            </div>
          </section>
        </>
      ) : (
        /* Active / Drawing: interactive Client Component (number picker, countdown, realtime) */
        <RoomDetailClient
          room={room}
          currentUserId={currentUserId}
          takenNumbers={takenNumbers}
          flags={flags}
        />
      )}
    </>
  );
}

function MetaBadge({ icon, text }: { icon: React.ReactNode; text: React.ReactNode }) {
  return (
    <span className="brutal-press-sm flex items-center gap-1 rounded-lg bg-card px-2.5 py-1 text-xs font-bold text-card-foreground">
      {icon}
      {text}
    </span>
  );
}
