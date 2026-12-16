# Audit Luke App — 17 Desember 2026

Branch: `audit/luke-app-hardening` (dari main `c64b251`, GitHub main `6dc070a`).
Metode: Audit → Fix → Verify → Report. Database produksi tidak diubah.
Migrasi 007 sudah terpasang dan terverifikasi sebelumnya; audit ini menemukan
satu regresi akibat 007 dan memperbaikinya di kode.

## Ringkasan eksekutif

Temuan terberat bukan kosmetik. Migrasi 007 mengunci update `credits` ke
service role, tetapi `createRoom` memotong kredit lewat client user. Potongan
itu gagal diam-diam: user bisa membuat room tanpa membayar. Sekarang route
`POST /api/rooms` memakai admin client dengan identitas host dari sesi
terverifikasi, potong-dulu-dengan-optimistic-lock, retry 3x, refund bila
insert room gagal.

Temuan berat lain: reaksi chat tidak pernah tersimpan (tidak ada policy
UPDATE di `global_chat`, RLS menolak diam-diam), chat memuat 100 pesan
tertua bukan terbaru, cron draw memanggil dirinya lewat HTTP dan melewati
cleanup bila tidak ada room kedaluwarsa, grafik admin memakai
`Math.random()` (data palsu ditampilkan sebagai analitik), dan gate guest
bisa dilewati lewat `sessionStorage`.

Hasil akhir: lint 72 error → 0 error 0 warning, `tsc` bersih, build produksi
lulus, Serwist compile mulus, nol horizontal overflow di 30 kombinasi
viewport × tema.

## Skor 10 pilar (sebelum → sesudah, /10)

| Pilar | Sebelum | Sesudah | Bukti utama |
|---|---|---|---|
| 1. Mobile-first responsivitas | 6 | 9 | safe-area, 100dvh, target ≥44px, overflow 0/30 |
| 2. Fitur inti | 5 | 8 | kredit anti race, chat terbaru, cron langsung, reaksi (perlu migrasi 008) |
| 3. Keamanan | 6 | 9 | CSP+header, timingSafeEqual, avatar allowlist, SW NetworkOnly API |
| 4. UI/UX | 6 | 8 | error boundary, offline banner+page, auto-scroll sopan |
| 5. Anti-AI-slop | 5 | 8 | data admin palsu dibuang, neobrutalism dipertahankan |
| 6. Tipografi | 6 | 9 | input ≥16px anti iOS zoom, teks chat 11–12px |
| 7. Aksesibilitas | 6 | 8 | aria-label, dialog semantics, reduced-motion global |
| 8. Performa | 6 | 8 | recharts dynamic import, query berlimit, bundle terukur |
| 9. SEO/metadata | 6 | 9 | OG/Twitter, viewportFit cover, manifest jujur |
| 10. Kualitas kode | 4 | 9 | lint 72→0, any habis, Database types lengkap |

## Perbaikan per prioritas

### P0 — uang / data / keamanan

- `app/api/rooms/route.ts`, `lib/services/rooms.service.ts` — regresi 007:
  potong kredit via admin client, host dari sesi, optimistic lock + retry +
  refund, error log transaksi dicek (tidak fire-and-forget).
- `supabase/migrations/008_chat_reactions_and_gates.sql` (manual, belum
  dijalankan) — policy UPDATE reaksi + trigger hanya-reaksi-sendiri,
  batas pesan 1–500, gate guest di level DB untuk chat + join room.
- `lib/utils/cron-auth.ts` (baru) — `crypto.timingSafeEqual` untuk
  `CRON_SECRET`, dipakai route cron draw dan room draw.
- `next.config.ts` — CSP (Supabase HTTPS/WSS), `X-Frame-Options: DENY`,
  nosniff, referrer-policy, permissions-policy, HSTS.
- `app/sw.ts` — `/api/*` dan `*.supabase.co` NetworkOnly; token, realtime,
  dan kredit tidak pernah masuk cache service worker.

### P1 — fitur inti rusak / menyesatkan

- `app/(dashboard)/chat/page.tsx` — 100 pesan terbaru (bukan tertua),
  auto-scroll hanya bila dekat bawah, long-press batal saat geser >10px,
  error reaksi toast + rollback, target sentuh 44–48px.
- `app/api/cron/draw/route.ts` — panggil `executeDrawing` langsung (bukan
  self-fetch HTTP), limit 50 room, cleanup room selesai >7 hari selalu jalan.
- `app/(dashboard)/admin/page.tsx` — grafik pertumbuhan 7 hari dari
  `created_at` asli; `Math.random()` dibuang. Recharts dynamic import.
- `components/profile/GuestOnboardingModal.tsx` — bypass `sessionStorage`
  dibuang, validasi username 3–20 `[A-Za-z0-9_]`, tolak guest/anonymous.
- `components/profile/AvatarUpload.tsx` — allowlist MIME JPEG/PNG/WebP,
  cap 5MB sebelum kompresi, ekstensi dari tipe file hasil kompresi.
- `app/(dashboard)/profile/page.tsx` — query partisipasi mengurutkan kolom
  `created_at` yang tidak ada; diganti `joined_at`.

### P2 — mobile, a11y, performa

- `app/globals.css` — input/textarea/select 16px di <640px (anti iOS zoom),
  `.pb-safe`/`.pt-safe`, `overflow-x: clip`, `prefers-reduced-motion` global,
  `.neo-btn-sm` min-height 44px.
- `components/layout/MobileNav.tsx`, `app/(dashboard)/layout.tsx` —
  safe-area inset, tab ≥52px, badge unread aria-label.
- `components/ui/button.tsx` — default h-11, lg h-12, icon 44/48px.
- `app/error.tsx` (baru), `app/~offline/page.tsx` (baru),
  `components/layout/OfflineBanner.tsx` (baru) — error boundary + offline UX.
- `app/layout.tsx`, `app/manifest.ts` — OG/Twitter image, viewportFit cover,
  theme color light/dark, ikon manifest sesuai ukuran asli (512/180/600).

### P3 — kualitas kode

- `lib/types/database.ts` dilengkapi (credits/role, transactions,
  global_chat, relationships) — akar `never` types dan puluhan `any`.
- Semua `any` dihapus dengan tipe nyata; `SupabaseClient<Database>` di service.
- `lib/hooks/useMounted.ts` (baru) — `useSyncExternalStore` menggantikan
  setState-in-effect di 7 komponen/hook.
- `lib/utils/rng.ts` — `import { randomInt } from "crypto"` (bukan require).
- Dead code, unused import/var, entitas tak ter-escape dibersihkan.
  Sisa 3 `eslint-disable` beralasan tertulis (avatar `<img>`, full reload
  sign-out) — bukan mematikan rule membabi buta.

## Bukti verifikasi

- `npx tsc --noEmit` — bersih.
- `npm run lint` — 0 error, 0 warning (awal audit: 72 error).
- `npm run build` (env dummy) — lulus, Serwist bundling `/sw.js` mulus,
  28 route terdaftar termasuk `/~offline`.
- Bundle client: total chunks 2,3 MB; terbesar 472 KB (recharts, kini hanya
  dimuat di route admin). `SUPABASE_SERVICE_ROLE_KEY` tidak ada di
  `.next/static` (grep bersih).
- Playwright lokal (server produksi lokal, env dummy): `/`, `/login`,
  `/~offline` × 360×800, 390×844, 412×915, 768×1024, 1440×900 × light/dark
  = 30 kombinasi, horizontal overflow 0. Console error hanya artefak lokal:
  script Speed Insights (path khusus Vercel) dan websocket realtime dengan
  anon key dummy.
- Header terverifikasi via curl: CSP, X-Frame-Options DENY, nosniff,
  referrer, permissions, HSTS. `/api/cron/draw` tanpa auth → 401.
  `/admin` tanpa auth → redirect login.

Batasan jujur: halaman terautentikasi (chat, room detail, profil, admin)
tidak dirender lokal karena tidak ada sesi login aman di VM; pemeriksaannya
lewat baca kode + tipe + lint. VM tidak bisa akses internet dari Chrome,
jadi situs live tidak diuji dari sini.

## Tindak lanjut manual

1. Jalankan `supabase/migrations/008_chat_reactions_and_gates.sql` di SQL
   editor Supabase project `giveaway-app`. Tanpa ini reaksi chat tetap
   gagal tersimpan dan gate guest hanya di client.
2. Pastikan `CRON_SECRET` terpasang di Vercel dan cron memanggil
   `/api/cron/draw` dengan header yang benar.
3. Setelah merge + deploy, verifikasi di https://luke-giveaway-app.vercel.app/ :
   buat room (kredit berkurang 10), reaksi chat tersimpan setelah refresh,
   guest tidak bisa chat/join sebelum klaim username.
4. Opsional di migrasi 008: index unik username case-insensitive, aktifkan
   setelah duplikat username diselesaikan.

## Verdict

**SIAP DENGAN CATATAN** — kode siap merge; produksi penuh menunggu migrasi
008 dijalankan manual dan verifikasi live poin 3.
