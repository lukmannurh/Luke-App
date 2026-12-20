"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "@/components/i18n/LanguageContext";

interface WinnerEntry { username: string; selectedNumber: number; sequence: number }

/**
 * Records a real video file of the draw animation on a canvas, in the
 * browser. The roll lands on the recorded official winners.
 *
 * Android Chrome's MediaRecorder MP4 often yields a file the same phone
 * cannot play (0:00, broken-player icon, Lukman screenshot 20 Dec 2026),
 * so WebM is preferred where supported and every recording is validated
 * by loading it before the player/download are shown. A failed recording
 * shows an error with retry, never a broken player.
 */
export function DrawVideoButton({ roomTitle, winners, participantCount }: { roomTitle: string; winners: WinnerEntry[]; participantCount: number }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [ext, setExt] = useState("webm");
  const [failed, setFailed] = useState(false);
  const urlRef = useRef<string | null>(null);
  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  function validate(url: string): Promise<boolean> {
    return new Promise((resolve) => {
      const v = document.createElement("video");
      v.muted = true; v.playsInline = true; v.preload = "metadata";
      const timer = window.setTimeout(() => resolve(false), 4000);
      v.onloadedmetadata = () => {
        window.clearTimeout(timer);
        // WebM from MediaRecorder reports Infinity duration in Chrome but
        // plays; a broken MP4 reports 0/NaN and no dimensions.
        resolve(v.videoWidth > 0 && v.duration !== 0 && !Number.isNaN(v.duration));
      };
      v.onerror = () => { window.clearTimeout(timer); resolve(false); };
      v.src = url;
    });
  }

  async function recordOnce(mime: string): Promise<Blob> {
    const W = 720, H = 720;
    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx || typeof canvas.captureStream !== "function") throw new Error("no canvas capture");
    const sorted = [...winners].sort((a, b) => a.sequence - b.sequence);
    const maxNum = Math.max(participantCount, ...sorted.map((w) => w.selectedNumber), 10);
    const perWinner = 2600;
    const total = sorted.length * perWinner + 1600;

    const draw = (elapsed: number) => {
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
      ctx.fillStyle = "#fff"; ctx.fillRect(W / 2 - 170, 280, 340, 240);
      ctx.strokeStyle = "#111"; ctx.lineWidth = 8; ctx.strokeRect(W / 2 - 170, 280, 340, 240);
      ctx.fillStyle = "#f59e0b"; ctx.font = "900 130px system-ui, sans-serif";
      const shown = revealed ? w.selectedNumber : 1 + Math.floor(Math.random() * maxNum);
      ctx.fillText(String(shown), W / 2, 450);
      ctx.fillStyle = "#111"; ctx.font = "900 40px system-ui, sans-serif";
      if (revealed) ctx.fillText(w.username, W / 2, 590);
      ctx.font = "700 26px system-ui, sans-serif";
      const past = sorted.slice(0, revealed ? idx + 1 : idx);
      past.forEach((p, i) => {
        ctx.fillText(`#${p.sequence}  ${p.username}  ·  ${p.selectedNumber}`, W / 2, 640 + i * 34);
      });
    };

    draw(0); // first frame exists before recording starts
    const stream = canvas.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const done = new Promise<void>((resolve, reject) => {
      rec.onstop = () => resolve();
      rec.onerror = () => reject(new Error("recorder error"));
    });
    rec.start(200);
    const start = performance.now();
    await new Promise<void>((resolve) => {
      const tick = () => {
        const elapsed = performance.now() - start;
        draw(Math.min(elapsed, total));
        if (elapsed < total) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    draw(total); // final frame held
    await new Promise((r) => setTimeout(r, 350));
    if (rec.state !== "inactive") { rec.requestData(); rec.stop(); }
    await done;
    stream.getTracks().forEach((tr) => tr.stop());
    const blob = new Blob(chunks, { type: mime.split(";")[0] });
    if (blob.size < 10000) throw new Error("empty recording");
    return blob;
  }

  async function record() {
    if (busy || winners.length === 0) return;
    setBusy(true); setFailed(false);
    try {
      if (typeof MediaRecorder === "undefined") throw new Error("no MediaRecorder");
      const candidates = [
        "video/webm;codecs=vp9",
        "video/webm;codecs=vp8",
        "video/webm",
        "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
        "video/mp4",
      ].filter((m) => MediaRecorder.isTypeSupported(m));
      if (!candidates.length) throw new Error("no supported codec");
      let lastError: unknown = null;
      for (const mime of candidates) {
        try {
          const blob = await recordOnce(mime);
          const url = URL.createObjectURL(blob);
          if (await validate(url)) {
            if (urlRef.current) URL.revokeObjectURL(urlRef.current);
            urlRef.current = url;
            setExt(mime.startsWith("video/mp4") ? "mp4" : "webm");
            setVideoUrl(url);
            return;
          }
          URL.revokeObjectURL(url);
          lastError = new Error("unplayable recording");
        } catch (e) {
          lastError = e;
        }
      }
      throw lastError ?? new Error("recording failed");
    } catch {
      setVideoUrl(null);
      setFailed(true);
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
        {busy ? t("makingVideo") : failed ? `${t("playDrawVideo")} — ${t("retry")}` : t("playDrawVideo")}
      </button>
      {failed && !busy && (
        <p role="alert" className="neo-card mt-3 p-4 text-sm font-bold">{t("videoFailed")}</p>
      )}
      {videoUrl && !failed && (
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
