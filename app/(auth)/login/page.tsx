import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { dictionaries, type Language } from "@/lib/i18n/dictionaries";
import { createClient } from "@/lib/supabase/server";
import { LoginButton } from "@/components/auth/LoginButton";
import { EmailAuthForm } from "@/components/auth/EmailAuthForm";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft, Gift, Lock, Smartphone, TriangleAlert, Zap } from "lucide-react";

export const metadata: Metadata = {
  title: { absolute: "Masuk: Luke App" },
  description: "Sign in with Google or email, or play as a guest.",
  robots: "noindex",
};

export const dynamic = "force-dynamic";

interface LoginPageProps {
  searchParams: Promise<{ redirectedFrom?: string; error?: string }>;
}

function safeNext(p?: string): string {
  return p && p.startsWith("/") && !p.startsWith("//") && !p.includes("\\") ? p : "/rooms";
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const supabase = await createClient();
  const params = await searchParams;
  const lang: Language = (await cookies()).get("NEXT_LOCALE")?.value === "id" ? "id" : "en";
  const t = dictionaries[lang];

  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect(safeNext(params.redirectedFrom));

  const errorMessages: Record<string, string> = {
    no_code: "The sign-in link was invalid. Please try again.",
    auth_failed: "Something went wrong. Please try again.",
  };
  const oauthError = params.error ? errorMessages[params.error] : null;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <div className="h-2 w-full bg-primary" />
      <div className="mx-auto w-full max-w-sm px-4 pt-4">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-1 font-display text-sm text-muted-foreground"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" /> {t.home}
        </Link>
      </div>

      <main
        id="main-content"
        className="animate-rise mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-4 px-4 pb-8 pt-4"
      >
        {/* Identity card */}
        <div className="brutal flex flex-col items-center gap-3 rounded-2xl bg-card p-6 text-card-foreground">
          <span className="brutal flex h-16 w-16 items-center justify-center rounded-2xl bg-lime text-lime-foreground">
            <Gift className="h-8 w-8" strokeWidth={2.5} aria-hidden="true" />
          </span>
          <div className="text-center">
            <h1 className="font-display text-2xl tracking-tight">Giveaway App</h1>
            <p className="mt-1 text-sm font-medium text-muted-foreground">
              {t.loginTagline}
            </p>
          </div>
        </div>

        {/* Auth card */}
        <div className="brutal flex flex-col gap-4 rounded-2xl bg-card p-6 text-card-foreground">
          <p className="text-center font-display text-xs uppercase tracking-widest text-muted-foreground">
            {t.signIn}
          </p>

          {oauthError && (
            <div
              role="alert"
              className="brutal flex items-center justify-center gap-2 rounded-xl bg-pink p-3 text-center text-sm font-medium text-pink-foreground"
            >
              <TriangleAlert className="h-5 w-5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
              {oauthError}
            </div>
          )}

          {/* Google OAuth */}
          <LoginButton redirectTo={safeNext(params.redirectedFrom)} />



          {/* Divider */}
          <div className="flex items-center gap-3" aria-hidden="true">
            <div className="h-[3px] flex-1 bg-border" />
            <span className="font-display text-xs uppercase tracking-widest text-muted-foreground">{t.or}</span>
            <div className="h-[3px] flex-1 bg-border" />
          </div>

          {/* Email */}
          <EmailAuthForm redirectTo={safeNext(params.redirectedFrom)} mode="signin" />

          <p className="text-center text-sm font-bold">
            {t.noAccountYet}{" "}
            <Link href="/register" className="underline underline-offset-4">
              {t.signUp}
            </Link>
          </p>
        </div>

        {/* Trust badges */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { Icon: Lock, label: t.secure },
            { Icon: Zap, label: t.realtime },
            { Icon: Smartphone, label: t.mobileFirst },
          ].map(({ Icon, label }) => (
            <div key={label} className="brutal rounded-xl bg-card p-3 text-center text-card-foreground">
              <Icon className="mx-auto h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
              <p className="mt-1 text-xs font-bold">{label}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
