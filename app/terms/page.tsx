import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service: Luke App",
  description: "How Luke App giveaway rooms work, and the rules that keep them fair.",
};

export default function TermsPage() {
  return (
    <main id="main-content" className="mx-auto w-full max-w-2xl px-4 py-10">
      <h1 className="font-display text-3xl tracking-tight">Terms of Service</h1>
      <p className="mt-2 text-sm font-medium text-muted-foreground">
        Last updated 18 December 2026. In short: Luke App runs the draw. The host pays the prize.
      </p>

      <div className="mt-6 flex flex-col gap-5 text-sm leading-relaxed">
        <section>
          <h2 className="font-display text-lg">What Luke App is</h2>
          <p className="mt-1">
            Luke App is a giveaway intermediary. A host opens a room, participants pick a
            number, and the app draws the winners at the deadline or when the host starts
            the draw. Luke App does not hold prize money and does not send prizes. If a
            room promises an e-wallet prize, the host sends it to the winner directly.
          </p>
        </section>
        <section>
          <h2 className="font-display text-lg">Credits</h2>
          <p className="mt-1">
            New accounts receive 500 welcome credits once per device. A later account on the same device starts at 0 welcome credits. Credits have no cash value,
            cannot be bought, sold, withdrawn, or transferred between accounts. A host may
            put credits into a room prize pool; the pool is split between winners, and it
            is refunded if nobody joins or the host deletes the active room.
          </p>
        </section>
        <section>
          <h2 className="font-display text-lg">Fair play</h2>
          <ul className="mt-1 list-disc pl-5">
            <li>The host cannot join or win their own room.</li>
            <li>One device, one participant per room. A participant on the host&apos;s device is blocked.</li>
            <li>One active room per host at a time.</li>
            <li>Your username must not be your e-wallet number. Only a winner is asked for an e-wallet number and the account owner name, and only the host can see them.</li>
            <li>One e-wallet number and one e-wallet owner name can win only once per 30 days.</li>
            <li>Duplicate accounts, bots, or other attempts to bend a draw can be removed by the host, and a prize obtained that way can be cancelled and redrawn.</li>
          </ul>
        </section>
        <section>
          <h2 className="font-display text-lg">Rooms and draws</h2>
          <p className="mt-1">
            Creating a room is free. A picked number cannot be changed. Draws run
            automatically at the deadline; the host may also start the draw early, and a
            started draw cannot be undone. Finished rooms and their history are deleted
            automatically after 7 days.
          </p>
        </section>
        <section>
          <h2 className="font-display text-lg">Accounts</h2>
          <p className="mt-1">
            You may play as a guest or sign in with Google or email. Guest accounts cannot
            recover progress if the browser session is lost. You are responsible for what
            happens under your account. Do not use someone else&apos;s email address or
            e-wallet details.
          </p>
        </section>
        <section>
          <h2 className="font-display text-lg">Limits</h2>
          <p className="mt-1">
            The app is provided as-is. We work to keep draws correct and available, but we
            cannot guarantee that a host will send a promised prize. Report a host who
            does not pay to the community running the giveaway.
          </p>
        </section>
      </div>

      <p className="mt-8 text-sm font-bold">
        See also the <Link href="/privacy" className="underline underline-offset-4">Privacy Policy</Link>.
      </p>
    </main>
  );
}
