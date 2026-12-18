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
  Fingerprint v2 uses signals chosen to stay stable on the same phone
  across browsers (canvas, WebGL renderer, orientation-proof screen,
  timezone, cores/memory/touch), and still matches pre-v2 device records
  through a legacy hash.
- **Same network is a flag, not a block.** A hashed IP match on a different
  device still joins, but the host sees a "same network" flag. Shared Wi-Fi
  does not lock honest members out.
- **Similar device is a flag, not a block.** Coarse hardware signals
  (phone model class) are hashed separately. Two participants with the
  same model class on different exact devices are flagged "similar
  device" for the host, never auto-rejected, because identical phone
  models are common in a group.
- **Host moderation.** The host sees same-device, similar-device,
  same-network, new-account (under 24 hours), and similar-username
  flags, and can remove a suspicious participant before the draw with
  one tap. Flags are review signals, not proof.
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
- New users receive **500 welcome credits once per device** (guest, email,
  and Google alike). A later account on the same device still works, it
  just starts at 0 welcome credits, so alt accounts cannot fund prize
  pools. The device fingerprint is client-supplied and can be spoofed;
  this closes the cheap path, it is not identity proof. The claim record
  is a permanent device record, not account data: deleting an account
  keeps the hashed claim (user_id set to null), the app has no
  delete-account feature, and only a database admin can delete a claim
  row — the app's service role is blocked by a database trigger, so no
  app path or API cleanup can re-arm the bonus (migration 023).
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
- Rate limits in the app layer on signup, sign-in, chat, room creation,
  and joining (see Accepted risks for what that does not cover).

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
supabase/migrations/  schema, RLS, RPCs, anti-dupe, cleanup (001-022)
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

## Accepted risks

These are deliberate design choices with known consequences. They are not
"fixed", and this section exists so nobody reads the security notes above
as claiming otherwise. (Round-2 audit by Light, 18 December 2026.)

- **Email autoconfirm is on** (`mailer_autoconfirm`), decided 17 December
  2026 to stop Supabase restricting the project's email sending after
  bounced mail from the old fake-guest-email system. Signup is open and
  an email address is not verified, so someone can register with an
  address they do not own. Mitigations: guest entry is anonymous and
  sends no email, fake signup domains are rejected in the app, and the
  welcome bonus is once per device. Captcha (Turnstile) and custom SMTP
  are deferred by the owner, not installed.
- **CSP keeps `unsafe-inline`** for scripts and styles. A nonce CSP
  would force every tab page dynamic and undo the static-CDN shell
  performance work. Consequence: if an XSS ever appears, CSP will not
  contain it. React escaping is the actual XSS defence today; stored-XSS
  probes in room titles and chat render as text.
- **The session token is readable by browser JavaScript.** The Supabase
  browser client reads and writes the session cookie, so it cannot be
  HttpOnly (it is Secure and SameSite=Lax). Combined with the CSP point
  above: a future XSS would mean full session theft. There is no known
  XSS today.
- **App-layer rate limits do not protect direct Supabase Auth API
  calls.** The publishable key is public, so `/auth/v1/token` and
  `/auth/v1/signup` can be called directly, bypassing the app's signup /
  sign-in limiters (the app's sign-in limiters only guard the app's own
  sign-in form: 10 attempts per 15 minutes per IP+email, plus a
  DB-backed per-account lock — 10 failed passwords in 15 minutes locks
  that account, keyed by hashed email, for 15 minutes across IPs,
  cleared on success). Verified against
  the live project config via the Management API on 18 December 2026
  (round-3 audit): the only `rate_limit_*` fields are
  `rate_limit_anonymous_users` 100/hour/IP, `rate_limit_email_sent`
  2/hour, `rate_limit_otp` 10/hour, `rate_limit_sms_sent` 30/hour,
  `rate_limit_token_refresh` 60 per 5 minutes/IP (lowered from the
  150 default; this bucket covers the `/auth/v1/token` endpoint,
  including password grants and refreshes, with bursts up to 30),
  `rate_limit_verify` 10 per 5 minutes/IP, and `rate_limit_web3`
  30 per 5 minutes/IP. There is no separate per-account or
  password-sign-in-only limit field. So direct-API password guessing
  is slowed per IP by the token bucket, not stopped; the per-account
  lock above covers guessing through the app form from many IPs, but a
  distributed attack calling the Auth API directly is not covered. Minimum password length in
  Supabase Auth is 8, matching the app; leaked-password (HIBP)
  checking could not be enabled through the API on this plan.
  Guest limits stay high (100/hour/IP) so a 50-person group event on
  one shared Wi-Fi/NAT address can all enter; abuse is bounded by the
  once-per-device welcome bonus and non-transferable, non-cashable
  credits.
- **Room contents are public to signed-in users** (list and history are
  transparency features). What is not public: `host_id` and other
  hosts' `share_code` are revoked from the user API and only exposed
  through the column-limited `public_rooms` view (`share_code` only to
  the host themself), and API/page responses strip both for non-hosts.
  Writes from clients are denied; all writes go through the server.

## Status

Actively used for community e-wallet giveaways. Last major update:
18 December 2026 (fingerprint v2 cross-browser device matching, host
risk flags, 50-guest shared-Wi-Fi load test, claim-cancel lock fix,
i18n completion, round-3 audit follow-up: username modal shows the
real balance, dates follow the language toggle, remaining English
strings translated, token-endpoint rate limit lowered; round-4 audit
follow-up: welcome device claims survive account deletion, rooms-list
and profile i18n finished; round-5 audit follow-up: guest double-click
locked with inline errors, per-account sign-in lock; earlier the same
day: round-2 audit follow-up).
