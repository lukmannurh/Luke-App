"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useTranslation } from "@/components/i18n/LanguageContext";
import Link from "next/link";

type Claim = { id: string; winner_user_id: string; username?: string; ewallet_type: string | null; ewallet_number: string | null; owner_name: string | null; name_flag?: string | null; status: string; verify_code?: string | null };

export function PrizeClaim({ roomId, roomTitle, isWinner, isHost, hostWhatsapp, winnerInfo }: { roomId: string; roomTitle?: string; isWinner: boolean; isHost: boolean; hostWhatsapp?: string | null; winnerInfo?: { username: string; number: number; claimDeadline?: string | null } | null }) {
  const router = useRouter();
  const { t } = useTranslation();
  const statusLabel = (st: string) => st === "pending_detail" ? t("claimStatusPendingDetail") : st === "claimed" ? t("claimStatusClaimed") : st === "sent" ? t("claimStatusSent") : st === "cancelled" ? t("claimStatusCancelled") : st;
  const [claims, setClaims] = useState<Claim[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNowMs(Date.now()), 1000); return () => clearInterval(id); }, []);
  const deadlineMs = winnerInfo?.claimDeadline ? new Date(winnerInfo.claimDeadline).getTime() : null;
  const remainSec = deadlineMs ? Math.max(0, Math.floor((deadlineMs - nowMs) / 1000)) : null;
  const [type, setType] = useState("DANA"); const [number, setNumber] = useState(""); const [owner, setOwner] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () => fetch(`/api/rooms/${roomId}/claim`).then((r) => r.json()).then((d) => setClaims(d.claims ?? [])).catch(() => {});
  useEffect(() => { load(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const mine = claims.find((c) => c.status !== "cancelled");
  async function press() {
    setBusy(true);
    const r = await fetch(`/api/rooms/${roomId}/claim`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ press: true }) });
    const d = await r.json(); setBusy(false);
    if (!r.ok) { toast.dismiss("claim-toast"); toast.error(d.error?.message ?? t("claimFailedToast"), { id: "claim-toast" }); return; }
    toast.dismiss("claim-toast"); toast.success(t("claimPressedNote"), { id: "claim-toast" }); load(); router.refresh();
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const r = await fetch(`/api/rooms/${roomId}/claim`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ewalletType: type, ewalletNumber: number, ownerName: owner }) });
    const d = await r.json(); setBusy(false);
    if (!r.ok) { toast.dismiss("claim-toast"); toast.error(d.error?.message ?? t("claimFailedToast"), { id: "claim-toast" }); return; }
    toast.dismiss("claim-toast"); toast.success(t("claimSentToast"), { id: "claim-toast" }); load();
  }
  async function mark(claimId: string, status: string) {
    await fetch(`/api/rooms/${roomId}/claim`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ claimId, status }) });
    load(); router.refresh();
  }
  if (!isWinner && !isHost) return null;
  const pending = claims.filter((c) => c.status === "claimed" || c.status === "pending_detail").length;
  return (
    <section className="neo-card mt-6 p-5" aria-label={t("hostClaimsHeading")}>
      {isHost && (
        <div className="mb-3">
          <h3 className="flex flex-wrap items-center gap-2 font-display text-lg">
            {t("hostClaimsHeading")}
            {pending > 0 && (
              <span className="inline-flex min-h-[24px] items-center rounded-full bg-[#FF4500] px-2 text-xs font-black text-white">
                {t("hostClaimsPending").replace("{count}", String(pending))}
              </span>
            )}
          </h3>
          {claims.length === 0 && <p className="mt-1 text-sm font-medium text-muted-foreground">{t("hostClaimsEmpty")}</p>}
          {!hostWhatsapp && (
            <p className="mt-2 text-sm font-bold">
              {t("hostNoWhatsapp")}{" "}
              <Link href="/profile" className="underline">{t("hostSetWhatsapp")}</Link>
            </p>
          )}
        </div>
      )}
      {isWinner && !mine && (
        <div className="mt-3 flex flex-col gap-3">
          <p className="text-sm font-medium">{t("claimWonDesc")} {t("claimDeadlineNote")}
          {remainSec !== null && (
            <span className="mt-2 block text-lg font-black text-red-600">
              {String(Math.floor(remainSec / 60)).padStart(2, "0")}:{String(remainSec % 60).padStart(2, "0")}
            </span>
          )}</p>
          <button type="button" disabled={busy} onClick={press} className="brutal-press min-h-[56px] rounded-xl bg-lime px-4 text-lg font-black text-lime-foreground disabled:opacity-50">{t("claimPrizeBtn")}</button>
        </div>
      )}
      {isWinner && mine?.status === "pending_detail" && (
        <form onSubmit={submit} className="mt-3 flex flex-col gap-3">
          <p className="text-sm font-bold">{t("claimPressedNote")} {t("claimNoEdit")}</p>
          <select value={type} onChange={(e) => setType(e.target.value)} className="brutal min-h-[48px] rounded-xl bg-card px-3 text-base" aria-label="E-wallet type">
            {["DANA", "OVO", "GoPay", "ShopeePay", "LinkAja", "Sakuku", "DOKU"].map((x) => <option key={x} value={x}>{x}</option>)}
            <option value="Bank">{t("claimTypeBank")}</option>
            <option value="Pulsa">{t("claimTypePulsa")}</option>
            <option value="Lainnya">{t("claimTypeOther")}</option>
          </select>
          <input value={number} onChange={(e) => setNumber(e.target.value)} placeholder={t("claimDetailPlaceholder")} inputMode={type === "Lainnya" ? "text" : "tel"} required className="brutal min-h-[48px] rounded-xl bg-card px-3 text-base" aria-label="E-wallet number" />
          <input value={owner} onChange={(e) => setOwner(e.target.value)} placeholder={t("claimOwnerPlaceholder")} required className="brutal min-h-[48px] rounded-xl bg-card px-3 text-base" aria-label="Owner name" />
          <button disabled={busy} className="brutal-press min-h-[48px] rounded-xl bg-lime px-4 font-bold text-lime-foreground disabled:opacity-50">{t("claimDetailBtn")}</button>
        </form>
      )}
      {claims.length > 0 && (
        <ul className="mt-3 space-y-2">
          {claims.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 text-sm font-medium">
              <span>{c.username ? <><b>{c.username}</b> · </> : null}{c.ewallet_number ? <>{c.ewallet_type} {isHost ? c.ewallet_number : c.ewallet_number.replace(/(\d{4})\d+(\d{3})/, "$1••••$2")} · {c.owner_name} · </> : <>{t("claimNoDetailYet")} · </>}<b>{statusLabel(c.status)}</b>{isHost && c.verify_code ? <> · <b>{c.verify_code}</b></> : null}{isHost && c.name_flag ? <> · <b className="text-red-600">⚠ {t("claimSimilarName")}: {c.name_flag.replace("similar_name:", "")}</b></> : null}</span>
              {isHost && c.status === "claimed" && (
                <button className="brutal-press-sm rounded-lg bg-lime px-2 py-1 font-bold text-lime-foreground" onClick={() => mark(c.id, "sent")}>{t("claimMarkSent")}</button>
              )}
              {isHost && (c.status === "claimed" || c.status === "pending_detail") && (
                <button className="brutal-press-sm rounded-lg bg-pink px-2 py-1 font-bold" onClick={() => mark(c.id, "cancelled")}>{t("cancel")}</button>
              )}
            </li>
          ))}
        </ul>
      )}
      {isWinner && mine && <p className="mt-2 text-sm">Status: <b>{statusLabel(mine.status)}</b>{mine.status === "claimed" ? ` — ${t("claimWaitingHost")}.` : ""}</p>}
      {isWinner && mine && mine.status === "claimed" && !hostWhatsapp && (
        <p className="mt-3 text-sm font-medium">{t("claimWaNoHostNumber")}</p>
      )}
      {isWinner && mine && mine.status === "claimed" && hostWhatsapp && (
        <>
        <p className="mt-3 text-sm font-bold">{t("claimWaNext")}</p>
        <a
          href={`https://wa.me/${hostWhatsapp}?text=${encodeURIComponent(
            `Halo, saya pemenang giveaway Luke App.\n\nRoom: ${roomTitle ?? "-"}\nUsername: ${winnerInfo?.username ?? "-"}\nNomor menang: ${winnerInfo?.number ?? "-"}\nNomor E-wallet/Rekening: ${mine.ewallet_type} ${mine.ewallet_number}\nNama E-wallet/Rekening: ${mine.owner_name}\nKode verifikasi: ${mine.verify_code ?? "-"}\n\nMohon dikonfirmasi, terima kasih.\n(Format dibuat otomatis dari web Luke App, jangan diubah manual.)`
          )}`}
          target="_blank" rel="noopener noreferrer"
          className="brutal-press mt-3 flex min-h-[48px] items-center justify-center rounded-xl bg-lime px-4 font-bold text-lime-foreground"
        >
          {t("claimWaConfirm")}
        </a>
        </>
      )}
    </section>
  );
}
