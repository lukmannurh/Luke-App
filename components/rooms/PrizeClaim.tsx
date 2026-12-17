"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

type Claim = { id: string; winner_user_id: string; ewallet_type: string; ewallet_number: string; owner_name: string; name_flag?: string | null; status: string };

export function PrizeClaim({ roomId, isWinner, isHost }: { roomId: string; isWinner: boolean; isHost: boolean }) {
  const router = useRouter();
  const [claims, setClaims] = useState<Claim[]>([]);
  const [type, setType] = useState("DANA"); const [number, setNumber] = useState(""); const [owner, setOwner] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () => fetch(`/api/rooms/${roomId}/claim`).then((r) => r.json()).then((d) => setClaims(d.claims ?? [])).catch(() => {});
  useEffect(() => { load(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const mine = claims.find((c) => c.status !== "cancelled");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const r = await fetch(`/api/rooms/${roomId}/claim`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ewalletType: type, ewalletNumber: number, ownerName: owner }) });
    const d = await r.json(); setBusy(false);
    if (!r.ok) { toast.error(d.error?.message ?? "Claim failed."); return; }
    toast.success("Claim sent to the host."); load();
  }
  async function mark(claimId: string, status: string) {
    await fetch(`/api/rooms/${roomId}/claim`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ claimId, status }) });
    load(); router.refresh();
  }
  if (!isWinner && !isHost) return null;
  return (
    <section className="neo-card mt-6 p-5">
      <h2 className="font-display text-lg">E-wallet prize</h2>
      {isWinner && !mine && (
        <form onSubmit={submit} className="mt-3 flex flex-col gap-3">
          <p className="text-sm font-medium">You won. Enter the e-wallet that should receive the prize. One number and one owner name can only win once per 30 days.</p>
          <select value={type} onChange={(e) => setType(e.target.value)} className="brutal min-h-[48px] rounded-xl bg-card px-3 text-base" aria-label="E-wallet type">
            {["DANA", "OVO", "GoPay", "ShopeePay"].map((t) => <option key={t}>{t}</option>)}
          </select>
          <input value={number} onChange={(e) => setNumber(e.target.value)} placeholder="08xxxxxxxxxx" inputMode="tel" required className="brutal min-h-[48px] rounded-xl bg-card px-3 text-base" aria-label="E-wallet number" />
          <input value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Account owner name" required className="brutal min-h-[48px] rounded-xl bg-card px-3 text-base" aria-label="Owner name" />
          <button disabled={busy} className="brutal-press min-h-[48px] rounded-xl bg-lime px-4 font-bold text-lime-foreground disabled:opacity-50">Claim prize</button>
        </form>
      )}
      {claims.length > 0 && (
        <ul className="mt-3 space-y-2">
          {claims.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 text-sm font-medium">
              <span>{c.ewallet_type} {isHost ? c.ewallet_number : c.ewallet_number.replace(/(\d{4})\d+(\d{3})/, "$1••••$2")} · {c.owner_name} · <b>{c.status}</b>{isHost && c.name_flag ? <> · <b className="text-red-600">⚠ similar owner name to a recent winner: {c.name_flag.replace("similar_name:", "")}</b></> : null}</span>
              {isHost && c.status === "claimed" && (<>
                <button className="brutal-press-sm rounded-lg bg-lime px-2 py-1 font-bold text-lime-foreground" onClick={() => mark(c.id, "sent")}>Mark sent</button>
                <button className="brutal-press-sm rounded-lg bg-pink px-2 py-1 font-bold" onClick={() => mark(c.id, "cancelled")}>Cancel</button>
              </>)}
            </li>
          ))}
        </ul>
      )}
      {isWinner && mine && <p className="mt-2 text-sm">Status: <b>{mine.status}</b>{mine.status === "claimed" ? " — waiting for the host to send." : ""}</p>}
    </section>
  );
}
