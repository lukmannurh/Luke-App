# Luke App

**Community giveaway rooms with easy guest entry and anti-dupe winner checks.**

Live: https://luke-giveaway-app.vercel.app/

Luke App is a mobile-first giveaway app for WhatsApp, Discord, and other online
communities. A host creates a room, shares one link, members tap the link, pick a
username, choose a number, and the draw runs automatically. It is built for
e-wallet prize giveaways where joining must stay easy but paying the prize must
stay fair.

*Ringkasan: klik link room, langsung masuk guest, tentukan username, pilih
nomor. Satu perangkat satu peserta. Hadiah hanya cair ke identitas e-wallet
yang unik.*

## How a giveaway runs

1. The host creates a room and taps **Share room link**.
2. A member opens the link (`/room/<code>`). If they are not signed in, they
   enter automatically as an anonymous guest and claim a username once. No
   email or password is required.
3. The member picks an empty number to join the room.
4. At the deadline, or when the host draws manually, winners are picked on the
   server with a cryptographically secure RNG (`crypto.randomInt`, Fisher-Yates,
   no duplicate winners).
5. Each winner claims the prize by entering their e-wallet type
   (DANA, OVO, GoPay, or ShopeePay), number, and the account owner's name.
   Only the host and admins can see the winner's number.
6. The host sends the prize outside the app, then marks the claim as sent.
   A cancelled claim can be redrawn to a replacement winner.

## Anti-dupe rules

Easy to join, strict to get paid:

- **One device, one participant per room.** A hashed browser device
  fingerprint is recorded at join. A second account or guest from the same
  device is rejected from the same room, including incognito-style retries.
- **Same network is a flag, not a block.** A hashed IP match on a different
  device still joins, but the host sees a "same network" flag. Shared Wi-Fi
  does not lock honest members out.
- **Host moderation.** The host sees same-device and same-network flags and
  can remove a suspicious participant before the draw.
- **One e-wallet identity wins once per 30 days.** One e-wallet number is
  bound to one account, and one owner name can win only once in 30 days, even
  across different accounts and numbers. Names are normalized for case,
  spacing, and punctuation. A similar but not identical name is flagged for
  the host instead of auto-rejected.
- **Username is never the e-wallet number.** Usernames are free and unique
  (case-insensitive). E-wallet details are asked only from winners, at claim
  time, and are never shown to other participants.
- **The host cannot join their own room**, enforced in the API and the
  database.

Honest limit: two separate phones, two SIMs, and an e-wallet registered under
a different person's name cannot be fully stopped without identity documents.
The controls above close the cheap paths (same phone, same number, same owner
name) and make the remaining path expensive and visible to the host.

## Credits economy

- Creating a room is **free**. Each user can host at most one active room.
- New users receive **500 credits once** (guest, email, and Google alike).
- Credits **cannot be transferred** between users.
- A host may optionally fund a prize pool from their own credits. The pool is
  deducted at creation, refunded if the room is deleted or ends empty, and
  split evenly among winners with the remainder going to the earliest winners.
  Zero-pool rooms still draw normally.
- Finished room history is deleted automatically after 7 days. Credit
  transactions are kept.

## Features

- Giveaway rooms with share links, open-graph previews, and automatic draws
  (deadline sweep plus manual host draw).
- Anonymous guest entry from a share link, email/password, and Google sign-in.
  Guest sessions persist on the device.
- Global community chat with replies and emoji reactions.
- Profiles with unique usernames, avatar upload with compression, and
  light/dark mode.
- Installable PWA (Serwist service worker, offline fallback, home-screen
  shortcuts to Rooms and Chat).
- Admin dashboard with real aggregate statistics.
- Rate limits on signup, sign-in, chat, room creation, and joining.

## Tech stack

- **Next.js 16.5** (App Router) and **React 19.3**
- **Supabase** for Postgres, Auth (anonymous, email, Google), Realtime, and
  Storage, with Row Level Security on every table
- **Tailwind CSS 4** with a flat neobrutalist design system
- **Vercel** for hosting and the daily cron sweep

## Local development

Prerequisites: Node.js 20+, npm, and a Supabase project.

```bash
git clone https://github.com/lukmannurh/Luke-App.git
cd Luke-App
npm install
```

Create `.env.local` (never commit it):

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
NEXT_PUBLIC_APP_URL=http://localhost:3000
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
CRON_SECRET=generate-a-long-random-string
```

Set up Supabase:

1. Run the SQL files in `supabase/migrations/` in filename order against your
   project. They create the schema, RLS policies, credit economy, draw RPCs,
   anti-dupe checks, and cleanup jobs.
2. Enable **Anonymous sign-ins**, **Email**, and **Google** in Auth providers.
3. Create the public `avatars` storage bucket (the migrations also define its
   policies).

Then run:

```bash
npm run dev        # http://localhost:3000
npm run lint
npx tsc --noEmit
npm run build
```

## Project structure

```text
app/                  Next.js routes
  (auth)/             login, register, OAuth callback
  (dashboard)/        rooms, chat, profile, admin
  api/                server routes: rooms, draw, claims, cron, auth
  room/[code]/        public share-link entry (auto guest)
components/           UI by area: rooms, participants, chat, profile, pwa
lib/                  services, Supabase clients, types, utils
supabase/migrations/  schema, RLS, RPCs, anti-dupe, cleanup (001-017)
public/               icons, manifest assets, service worker output
```

## Security notes

- All credit changes, draws, room creation, and prize claims run server-side
  or in transactional Postgres RPCs. Clients cannot set their own credits,
  role, or another user's data; table grants and RLS enforce this.
- Draws are idempotent: a second draw on a finished room changes nothing.
- Device fingerprints and IPs are stored only as hashes.
- The service worker never caches API or Supabase traffic.
- Secrets live only in environment variables. `SUPABASE_SERVICE_ROLE_KEY` and
  `CRON_SECRET` must never be exposed to the browser or committed.

## Status

Actively used for community e-wallet giveaways. Last major update:
17 December 2026 (anti-dupe guest entry, share links, e-wallet winner
verification).
