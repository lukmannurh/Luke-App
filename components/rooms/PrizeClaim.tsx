"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useTranslation } from "@/components/i18n/LanguageContext";

type Claim = {
  id: string; winner_user_id: string; username?: string;
  ewallet_type: string | null; ewallet_number: string | null; owner_name: string | null;
  bank_name?: string | null; transfer_fee?: number | null; operator?: string | null; note?: string | null;
  name_flag?: string | null; status: string; verify_code?: string | null;
  winning_number?: number | null; sequence?: number | null;
};

const EWALLETS = ["DANA", "OVO", "GoPay", "ShopeePay", "LinkAja", "Sakuku", "DOKU"];
const BANKS = ["BCA", "BRI", "BNI", "Mandiri", "BSI", "CIMB Niaga", "Danamon", "Permata", "BTN", "Jago", "SeaBank", "blu BCA"];
const OPERATORS = ["Telkomsel", "Indosat", "XL", "Tri", "Smartfren", "Axis", "by.U"];

export function PrizeClaim({ roomId, roomTitle, isWinner, isHost, hostWhatsapp: initialWhatsapp, claimExpiryMinutes: initialExpiry, winnerInfo }: {
  roomId: string; roomTitle?: string; isWinner: boolean; isHost: boolean;
  hostWhatsapp?: string | null; claimExpiryMinutes?: number | null;
  winnerInfo?: { username: string; number: number; claimDeadline?: string | null } | null;
}) {
  const router = useRouter();
  const { t } = useTranslation();
  const statusLabel = (st: string) =>
    st === "pending_detail" ? t("claimStatusPendingDetail")
    : st === "claimed" ? t("claimStatusClaimed")
    : st === "sent" ? t("claimStatusSent")
    : st === "cancelled" ? t("claimStatusCancelled") : st;
  const [claims, setClaims] = useState<Claim[]>([]);
  const [hostWhatsapp, setHostWhatsapp] = useState<string | null>(initialWhatsapp ?? null);
  const [expiry, setExpiry] = useState<number | null>(initialExpiry === undefined ? 5 : initialExpiry);
  const [waInput, setWaInput] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNowMs(Date.now()), 1000); return () => clearInterval(id); }, []);
  const deadlineMs = winnerInfo?.claimDeadline ? new Date(winnerInfo.claimDeadline).getTime() : null;
  const remainSec = deadlineMs ? Math.max(0, Math.floor((deadlineMs - nowMs) / 1000)) : null;

  const [type, setType] = useState("DANA");
  const [number, setNumber] = useState("");
  const [owner, setOwner] = useState("");
  const [bank, setBank] = useState("BCA");
  const [bankOther, setBankOther] = useState("");
  const [fee, setFee] = useState("");
  const [operator, setOperator] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  // Real time without refresh: light polling every 4s while the box is
  // visible, for host and winner alike. Status, badge and WhatsApp
  // number all update in place.
  const load = useCallback(() => {
    fetch(`/api/rooms/${roomId}/claim`).then((r) => r.json()).then((d) => {
      setClaims(d.claims ?? []);
      if (d.hostWhatsapp !== undefined) setHostWhatsapp(d.hostWhatsapp);
      if (d.claimExpiryMinutes !== undefined) setExpiry(d.claimExpiryMinutes);
    }).catch(() => {});
  }, [roomId]);
  useEffect(() => {
    load();
    const id = setInterval(() => { if (!document.hidden) load(); }, 4000);
    return () => clearInterval(id);
  }, [load]);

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
    const r = await fetch(`/api/rooms/${roomId}/claim`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ewalletType: type, ewalletNumber: number, ownerName: owner,
        bankName: type === "Bank" ? (bank === "__other" ? bankOther : bank) : "",
        transferFee: type === "Bank" && fee !== "" ? Number(fee) : null,
        operator: type === "Pulsa" ? operator : "",
        note,
      }),
    });
    const d = await r.json(); setBusy(false);
    if (!r.ok) { toast.dismiss("claim-toast"); toast.error(d.error?.message ?? t("claimFailedToast"), { id: "claim-toast" }); return; }
    toast.dismiss("claim-toast"); toast.success(t("claimSentToast"), { id: "claim-toast" }); load();
  }
  async function mark(claimId: string, status: string) {
    await fetch(`/api/rooms/${roomId}/claim`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ claimId, status }) });
    load(); router.refresh();
  }
  async function saveWhatsapp(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const r = await fetch(`/api/rooms/${roomId}/host-whatsapp`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ whatsappNumber: waInput }),
    });
    const d = await r.json(); setBusy(false);
    if (!r.ok) { toast.dismiss("wa-toast"); toast.error(t("whatsappInvalid"), { id: "wa-toast" }); return; }
    setHostWhatsapp(d.hostWhatsapp); setWaInput("");
    toast.dismiss("wa-toast"); toast.success(t("hostWhatsappSaved"), { id: "wa-toast" }); load();
  }

  if (!isWinner && !isHost) return null;
  const pending = claims.filter((c) => c.status === "claimed" || c.status === "pending_detail").length;
  const groups: { key: string; label: string; rows: Claim[] }[] = [
    { key: "pending_detail", label: t("claimGroupPendingDetail"), rows: claims.filter((c) => c.status === "pending_detail") },
    { key: "claimed", label: t("claimGroupClaimed"), rows: claims.filter((c) => c.status === "claimed") },
    { key: "sent", label: t("claimGroupSent"), rows: claims.filter((c) => c.status === "sent") },
    { key: "cancelled", label: t("claimGroupCancelled"), rows: claims.filter((c) => c.status === "cancelled") },
  ];
  const inputCls = "brutal min-h-[48px] w-full rounded-xl bg-card px-3 text-base";
  const labelCls = "block text-sm font-bold";
  const req = <span aria-hidden="true"> *</span>;
  const opt = <span className="font-medium text-muted-foreground"> {t("optionalMark")}</span>;

  const detailLines = (c: Claim) => [
    c.bank_name ? `${t("claimFieldBankName")}: ${c.bank_name}` : null,
    c.operator ? `${t("claimFieldOperator")}: ${c.operator}` : null,
    c.transfer_fee != null ? `${t("claimFieldFee")}: Rp${c.transfer_fee.toLocaleString("id-ID")}` : null,
    c.note ? `${t("claimFieldNote")}: ${c.note}` : null,
  ].filter(Boolean) as string[];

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
            <form onSubmit={saveWhatsapp} className="mt-3 flex flex-col gap-2">
              <p className="text-sm font-bold">{t("hostFillWhatsappHere")}</p>
              <input value={waInput} onChange={(e) => setWaInput(e.target.value)} required
                placeholder={t("whatsappPlaceholder")} inputMode="tel" autoComplete="tel"
                className={inputCls} aria-label={t("hostWhatsappLabel")} />
              <p className="text-xs font-medium text-muted-foreground">{t("whatsappFormatHint")}</p>
              <button disabled={busy} className="brutal-press min-h-[48px] rounded-xl bg-lime px-4 font-bold text-lime-foreground disabled:opacity-50">
                {t("hostWhatsappRoomSave")}
              </button>
            </form>
          )}
        </div>
      )}

      {isWinner && !mine && (
        <div className="mt-3 flex flex-col gap-3">
          <p className="text-sm font-medium">
            {t("claimWonDesc")}{" "}
            {expiry === null
              ? t("claimDeadlineNoteNoExpiry")
              : t("claimDeadlineNoteExpiry").replace("{minutes}", String(expiry ?? 5))}
            {remainSec !== null && expiry !== null && (
              <span className="mt-2 block text-lg font-black text-red-600">
                {String(Math.floor(remainSec / 60)).padStart(2, "0")}:{String(remainSec % 60).padStart(2, "0")}
              </span>
            )}
          </p>
          <button type="button" disabled={busy} onClick={press} className="brutal-press min-h-[56px] rounded-xl bg-lime px-4 text-lg font-black text-lime-foreground disabled:opacity-50">{t("claimPrizeBtn")}</button>
        </div>
      )}

      {isWinner && mine?.status === "pending_detail" && (
        <form onSubmit={submit} className="mt-3 flex flex-col gap-3">
          <p className="text-sm font-bold">{t("claimPressedNote")} {t("claimNoEdit")}</p>
          <div>
            <label className={labelCls} htmlFor="claim-type">{t("claimFieldType")}{req}</label>
            <select id="claim-type" value={type} onChange={(e) => setType(e.target.value)} className={inputCls}>
              {EWALLETS.map((x) => <option key={x} value={x}>{x}</option>)}
              <option value="Bank">{t("claimTypeBank")}</option>
              <option value="Pulsa">{t("claimTypePulsa")}</option>
              <option value="Lainnya">{t("claimTypeOther")}</option>
            </select>
          </div>

          {type === "Bank" && (
            <>
              <div>
                <label className={labelCls} htmlFor="claim-bank">{t("claimFieldBankName")}{req}</label>
                <select id="claim-bank" value={bank} onChange={(e) => setBank(e.target.value)} className={inputCls}>
                  {BANKS.map((b) => <option key={b} value={b}>{b}</option>)}
                  <option value="__other">{t("claimFieldBankOther")}</option>
                </select>
              </div>
              {bank === "__other" && (
                <div>
                  <label className={labelCls} htmlFor="claim-bank-other">{t("claimFieldBankName")}{req}</label>
                  <input id="claim-bank-other" value={bankOther} onChange={(e) => setBankOther(e.target.value)} required className={inputCls} />
                </div>
              )}
              <div>
                <label className={labelCls} htmlFor="claim-number">{t("claimFieldAccount")}{req}</label>
                <input id="claim-number" value={number} onChange={(e) => setNumber(e.target.value)} required inputMode="numeric" className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor="claim-owner">{t("claimFieldOwner")}{req}</label>
                <input id="claim-owner" value={owner} onChange={(e) => setOwner(e.target.value)} required className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor="claim-fee">{t("claimFieldFee")}{opt}</label>
                <div className="flex flex-wrap gap-2">
                  {[2500, 7500].map((v) => (
                    <button key={v} type="button" onClick={() => setFee(String(v))}
                      className={`brutal-press-sm min-h-[44px] rounded-xl px-3 font-bold ${fee === String(v) ? "bg-primary text-primary-foreground" : "bg-card"}`}>
                      Rp{v.toLocaleString("id-ID")}
                    </button>
                  ))}
                  <button type="button" onClick={() => setFee("")}
                    className={`brutal-press-sm min-h-[44px] rounded-xl px-3 font-bold ${fee === "" ? "bg-primary text-primary-foreground" : "bg-card"}`}>
                    0
                  </button>
                </div>
                <input id="claim-fee" value={fee} onChange={(e) => setFee(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="Isi sendiri, contoh 6500" className={`${inputCls} mt-2`} />
                <p className="mt-1 text-xs font-medium text-muted-foreground">{t("claimFeeHint")}</p>
              </div>
            </>
          )}

          {EWALLETS.includes(type) && (
            <>
              <div>
                <label className={labelCls} htmlFor="claim-number">{t("claimFieldNumber")}{req}</label>
                <input id="claim-number" value={number} onChange={(e) => setNumber(e.target.value)} required inputMode="tel" placeholder="08…" className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor="claim-owner">{t("claimFieldOwner")}{req}</label>
                <input id="claim-owner" value={owner} onChange={(e) => setOwner(e.target.value)} required className={inputCls} />
              </div>
            </>
          )}

          {type === "Pulsa" && (
            <>
              <div>
                <label className={labelCls} htmlFor="claim-number">{t("claimFieldNumber")}{req}</label>
                <input id="claim-number" value={number} onChange={(e) => setNumber(e.target.value)} required inputMode="tel" placeholder="08…" className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor="claim-operator">{t("claimFieldOperator")}{opt}</label>
                <select id="claim-operator" value={operator} onChange={(e) => setOperator(e.target.value)} className={inputCls}>
                  <option value="">—</option>
                  {OPERATORS.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="claim-owner">{t("claimFieldOwner")}{opt}</label>
                <input id="claim-owner" value={owner} onChange={(e) => setOwner(e.target.value)} className={inputCls} />
              </div>
            </>
          )}

          {type === "Lainnya" && (
            <>
              <div>
                <label className={labelCls} htmlFor="claim-owner">{t("claimFieldDestination")}{req}</label>
                <input id="claim-owner" value={owner} onChange={(e) => setOwner(e.target.value)} required className={inputCls} />
              </div>
              <div>
                <label className={labelCls} htmlFor="claim-number">{t("claimFieldDetail")}{req}</label>
                <input id="claim-number" value={number} onChange={(e) => setNumber(e.target.value)} required className={inputCls} />
              </div>
            </>
          )}

          <div>
            <label className={labelCls} htmlFor="claim-note">{t("claimFieldNote")}{opt}</label>
            <input id="claim-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} className={inputCls} />
          </div>
          <button disabled={busy} className="brutal-press min-h-[48px] rounded-xl bg-lime px-4 font-bold text-lime-foreground disabled:opacity-50">{t("claimDetailBtn")}</button>
        </form>
      )}

      {isHost && groups.map((g) => g.rows.length > 0 && (
        <div key={g.key} className="mt-4">
          <h4 className="text-sm font-black uppercase tracking-wide text-muted-foreground">
            {g.label} ({g.rows.length})
          </h4>
          <ul className="mt-2 space-y-2">
            {g.rows.map((c) => (
              <li key={c.id} className="brutal rounded-xl bg-card p-3 text-sm font-medium">
                <p className="font-black">
                  {c.sequence ? `#${c.sequence} ` : ""}{c.username ?? "Unknown"}
                  {c.winning_number != null ? ` · ${t("claimWinningNumber")} ${c.winning_number}` : ""}
                </p>
                {c.ewallet_number ? (
                  <p className="mt-1">
                    {c.ewallet_type}{c.bank_name ? ` ${c.bank_name}` : ""} {c.ewallet_number}
                    {c.owner_name ? ` · ${c.owner_name}` : ""}
                  </p>
                ) : <p className="mt-1">{t("claimNoDetailYet")}</p>}
                {detailLines(c).filter((l) => !l.startsWith(t("claimFieldBankName"))).map((l) => (
                  <p key={l} className="mt-0.5 text-muted-foreground">{l}</p>
                ))}
                <p className="mt-1">
                  <b>{statusLabel(c.status)}</b>
                  {c.verify_code ? <> · <b>{c.verify_code}</b></> : null}
                  {c.name_flag ? <> · <b className="text-red-600">⚠ {t("claimSimilarName")}: {c.name_flag.replace("similar_name:", "")}</b></> : null}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {c.status === "claimed" && (
                    <button className="brutal-press-sm min-h-[40px] rounded-lg bg-lime px-3 font-bold text-lime-foreground" onClick={() => mark(c.id, "sent")}>{t("claimMarkSent")}</button>
                  )}
                  {(c.status === "claimed" || c.status === "pending_detail") && (
                    <button className="brutal-press-sm min-h-[40px] rounded-lg bg-pink px-3 font-bold" onClick={() => mark(c.id, "cancelled")}>{t("cancel")}</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {isWinner && mine && (
        <p className="mt-3 text-sm">Status: <b>{statusLabel(mine.status)}</b>
          {mine.status === "claimed" ? ` — ${t("claimWaitingHost")}.` : ""}
          {mine.status === "sent" ? ` — ${t("claimStatusSent")}.` : ""}
        </p>
      )}
      {isWinner && mine?.status === "claimed" && !hostWhatsapp && (
        <p className="mt-3 text-sm font-medium">{t("claimWaNoHostNumber")}</p>
      )}
      {isWinner && mine?.status === "claimed" && hostWhatsapp && (
        <>
          <p className="mt-3 text-sm font-bold">{t("claimWaNext")}</p>
          <a
            href={`https://wa.me/${hostWhatsapp}?text=${encodeURIComponent(
              [
                "Halo, saya pemenang giveaway Luke App.",
                "",
                `Room: ${roomTitle ?? "-"}`,
                `Username: ${winnerInfo?.username ?? "-"}`,
                `Nomor menang: ${winnerInfo?.number ?? "-"}`,
                `Jenis: ${mine.ewallet_type}${mine.bank_name ? ` ${mine.bank_name}` : ""}`,
                `Nomor tujuan: ${mine.ewallet_number}`,
                mine.owner_name ? `Nama pemilik/tujuan: ${mine.owner_name}` : null,
                mine.operator ? `Operator: ${mine.operator}` : null,
                mine.transfer_fee != null ? `Fee transfer: Rp${mine.transfer_fee.toLocaleString("id-ID")} (mengurangi hadiah)` : null,
                mine.note ? `Catatan: ${mine.note}` : null,
                `Kode verifikasi: ${mine.verify_code ?? "-"}`,
                "",
                "Mohon dikonfirmasi, terima kasih.",
                "(Format dibuat otomatis dari web Luke App, jangan diubah manual.)",
              ].filter(Boolean).join("\n")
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
