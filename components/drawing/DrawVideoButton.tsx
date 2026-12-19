"use client";

import { useState } from "react";
import { useTranslation } from "@/components/i18n/LanguageContext";

interface WinnerEntry { username: string; selectedNumber: number; sequence: number }

/**
 * Records a real video file of the draw replay on a canvas, in the browser.
 * The roll lands on the recorded official winners. Downloads as .webm,
 * shareable to WhatsApp/Telegram. No server rendering needed.
 */
export function DrawVideoButton({ roomTitle, winners, participantCount }: { roomTitle: string; winners: WinnerEntry[]; participantCount: number }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [ext, setExt] = useState("webm");

  async function record() {
    if (busy || winners.length === 0) return;
    setBusy(true);
    try {
      const W = 720, H = 720;
      const canvas = document.createElement("canvas");
      canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext("2d")!;
      const stream = canvas.captureStream(30);
      const mime = MediaRecorder.isTypeSupported("video/mp4") ? "video/mp4"
        : MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm";
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      const done = new Promise<void>((resolve) => { rec.onstop = () => resolve(); });
      rec.start(200);

      const sorted = [...winners].sort((a, b) => a.sequence - b.sequence);
      const maxNum = Math.max(participantCount, ...sorted.map((w) => w.selectedNumber), 10);
      const start = performance.now();
      const perWinner = 2600; // ms roll+reveal each
      const total = sorted.length * perWinner + 1600;

      const draw = (now: number) => {
        const elapsed = now - start;
        ctx.fillStyle = "#fef3c7"; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = "#111"; ctx.lineWidth = 10; ctx.strokeRect(14, 14, W - 28, H - 28);
        ctx.fillStyle = "#111"; ctx.textAlign = "center";
        ctx.font = "900 44px system-ui, sans-serif";
        ctx.fillText("Luke App", W / 2, 92);
        ctx.font = "700 30px system-ui, sans-serif";
        const title = roomTitle.length > 34 ? roomTitle.slice(0, 34) + "…" : roomTitle;
        ctx.fillText(title, W / 2, 142);

        const idx = Math.min(sorted.length - 1, Math.floor(elapsed / perWinner));
        const phase = (elapsed - idx * perWinner) / perWinner;
        const w = sorted[idx];
        const revealed = elapsed >= sorted.length * perWinner || phase > 0.62;

        ctx.font = "900 34px system-ui, sans-serif";
        ctx.fillText(revealed ? `Winner #${w.sequence}` : "Drawing…", W / 2, 240);

        // number card
        ctx.fillStyle = "#fff"; ctx.fillRect(W / 2 - 170, 280, 340, 240);
        ctx.strokeStyle = "#111"; ctx.lineWidth = 8; ctx.strokeRect(W / 2 - 170, 280, 340, 240);
        ctx.fillStyle = "#f59e0b"; ctx.font = "900 130px system-ui, sans-serif";
        const shown = revealed ? w.selectedNumber : 1 + Math.floor(Math.random() * maxNum);
        ctx.fillText(String(shown), W / 2, 450);
        ctx.fillStyle = "#111"; ctx.font = "900 40px system-ui, sans-serif";
        if (revealed) ctx.fillText(w.username, W / 2, 590);

        // already revealed winners
        ctx.font = "700 26px system-ui, sans-serif";
        const past = sorted.slice(0, revealed ? idx + 1 : idx);
        past.forEach((p, i) => {
          ctx.fillText(`#${p.sequence}  ${p.username}  ·  ${p.selectedNumber}`, W / 2, 640 + i * 34);
        });

        if (elapsed < total) requestAnimationFrame(draw);
        else rec.stop();
      };
      requestAnimationFrame(draw);
      await done;
      const isMp4 = mime.startsWith("video/mp4");
      const blob = new Blob(chunks, { type: isMp4 ? "video/mp4" : "video/webm" });
      const url = URL.createObjectURL(blob);
      setExt(isMp4 ? "mp4" : "webm");
      setVideoUrl(url);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={record}
        disabled={busy}
        className="brutal-press min-h-[48px] w-full rounded-xl bg-card px-4 font-bold text-card-foreground disabled:opacity-60"
      >
        {busy ? t("makingVideo") : t("playDrawVideo")}
      </button>
      {videoUrl && (
        <div className="mt-3">
          <video src={videoUrl} controls autoPlay playsInline className="w-full rounded-xl border-2 border-[var(--color-border)]" />
          <a
            href={videoUrl}
            download={`luke-app-undian-${roomTitle.replace(/[^\w-]+/g, "-").slice(0, 40) || "room"}.${ext}`}
            className="brutal-press mt-3 flex min-h-[48px] items-center justify-center rounded-xl bg-primary px-4 font-bold text-primary-foreground"
          >
            {t("downloadDrawVideo")} (.{ext})
          </a>
        </div>
      )}
    </div>
  );
}
