import type { Metadata } from "next";
import "@/app/globals.css";
import { Space_Grotesk, Archivo_Black } from "next/font/google";
import { cn } from "@/lib/utils";
import { Toaster } from "@/components/ui/sonner";
import { OfflineBanner } from "@/components/layout/OfflineBanner";
import { ServiceWorkerUpdate } from "@/components/pwa/ServiceWorkerUpdate";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { LanguageProvider } from "@/components/i18n/LanguageContext";
import { cookies } from "next/headers";
import { Language } from "@/lib/i18n/dictionaries";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
});

const archivoBlack = Archivo_Black({
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  variable: "--font-display",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'),
  title: {
    default: "Luke App: community giveaway rooms",
    template: "%s | Luke App",
  },
  description:
    "Community giveaway rooms. Pick a number, wait for the draw. New users start with 500 credits.",
  keywords: ["giveaway", "community", "lucky draw", "winner", "raffle"],
  authors: [{ name: "Giveaway App" }],
  robots: "index, follow",
  appleWebApp: { capable: true, title: "Luke App", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "Luke App: community giveaway rooms",
    description:
      "Pick a number, wait for the draw. New users start with 500 credits.",
    type: "website",
    images: [{ url: "/og.png", width: 512, height: 512, alt: "Luke App" }],
  },
  twitter: {
    card: "summary",
    title: "Luke App: community giveaway rooms",
    description: "Pick a number, wait for the draw. New users start with 500 credits.",
    images: ["/og.png"],
  },
};

export const preferredRegion = "sin1";

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover" as const,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f0dc" },
    { media: "(prefers-color-scheme: dark)", color: "#17171f" },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const localeCookie = cookieStore.get("NEXT_LOCALE");
  const initialLang = (localeCookie?.value === "id" ? "id" : "en") as Language;

  return (
    <html lang="en" className={cn(spaceGrotesk.variable, archivoBlack.variable, "w-full max-w-full overflow-x-hidden")} suppressHydrationWarning>
      <head>
      </head>
      <body className="antialiased min-h-dvh bg-[var(--color-background)] text-[var(--color-foreground)] transition-colors duration-300 w-full max-w-full overflow-x-hidden">
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          <LanguageProvider initialLanguage={initialLang}>
            {/* Skip to main content — first focusable element for keyboard/screen reader users */}
            <a href="#main-content" className="skip-to-content sr-only focus:not-sr-only">
              Skip to main content
            </a>
            <OfflineBanner />
          <ServiceWorkerUpdate />
            {children}
          </LanguageProvider>
          <Toaster
            position="bottom-right"
            toastOptions={{
              classNames: {
                toast:
                  "neo-card font-bold border-3 border-[var(--color-border)] shadow-neo",
                success: "!border-[var(--color-success)] !shadow-[var(--shadow-neo-success)]",
                error: "!border-[var(--color-destructive)] !shadow-[var(--shadow-neo-destructive)]",
                info: "!border-[var(--color-primary)] !shadow-[var(--shadow-neo-primary)]",
              },
            }}
          />
          <SpeedInsights />
        </ThemeProvider>
      </body>

    </html>
  );
}

