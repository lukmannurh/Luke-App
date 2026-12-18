import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy: Luke App",
  description: "What Luke App stores, why, and who can see it.",
};

export default function PrivacyPage() {
  return (
    <main id="main-content" className="mx-auto w-full max-w-2xl px-4 py-10">
      <h1 className="font-display text-3xl tracking-tight">Privacy Policy</h1>
      <p className="mt-2 text-sm font-medium text-muted-foreground">
        Last updated 18 December 2026. In short: we store what the draw needs, and
        e-wallet details are only ever shown to the host of the room you won.
      </p>

      <div className="mt-6 flex flex-col gap-5 text-sm leading-relaxed">
        <section>
          <h2 className="font-display text-lg">What we store</h2>
          <ul className="mt-1 list-disc pl-5">
            <li>Account: username, avatar, credit balance, and your email address if you sign in with email or Google. Guest accounts have no email.</li>
            <li>Rooms: title, description, numbers picked, winners, and credit transactions.</li>
            <li>Chat messages in the global chat.</li>
            <li>Anti-dupe signals: a one-way hash of a browser device fingerprint and a one-way hash of your IP address when you join or host a room. The raw fingerprint and IP are not stored, and the hashes are never shown to other users. The host only sees a flag such as &quot;same network&quot;.</li>
          </ul>
        </section>
        <section>
          <h2 className="font-display text-lg">E-wallet details</h2>
          <p className="mt-1">
            Only a winner is asked for an e-wallet type, number, and account owner name,
            at claim time. Only the host of that room (and the app admin) can see them.
            A hashed form of the number and the normalized owner name are kept to enforce
            the one-win-per-30-days rule. Never put your e-wallet number in your username.
          </p>
        </section>
        <section>
          <h2 className="font-display text-lg">Who can see what</h2>
          <p className="mt-1">
            Other users see your username, avatar, the rooms you host, your picked
            numbers, wins, and chat messages. They cannot see your email, credit balance,
            e-wallet details, or anti-dupe hashes. Draw history is public to signed-in
            users so results can be checked, and it is deleted after 7 days.
          </p>
        </section>
        <section>
          <h2 className="font-display text-lg">Retention</h2>
          <p className="mt-1">
            Finished rooms are deleted automatically after 7 days. Chat messages are
            deleted after 7 days. Account and credit records stay while your account
            exists.
          </p>
        </section>
        <section>
          <h2 className="font-display text-lg">Cookies and services</h2>
          <p className="mt-1">
            We use a session cookie to keep you signed in (including as a guest) and a
            language cookie. Data is stored with Supabase and the app is hosted on
            Vercel. We do not sell personal data and we do not run advertising trackers.
          </p>
        </section>
        <section>
          <h2 className="font-display text-lg">Your choices</h2>
          <p className="mt-1">
            You can change your username (once a day) and avatar in your profile, and
            sign out at any time. To ask for account deletion, contact the community
            admin running the giveaway.
          </p>
        </section>
      </div>

      <p className="mt-8 text-sm font-bold">
        See also the <Link href="/terms" className="underline underline-offset-4">Terms of Service</Link>.
      </p>
    </main>
  );
}
