import { WifiOff } from "lucide-react";
import { Tr } from "@/components/i18n/Tr";

export const metadata = {
  title: "Offline: Luke App",
};

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="brutal w-full max-w-sm rounded-2xl bg-card p-6 text-center text-card-foreground">
        <span className="brutal mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-pink text-pink-foreground">
          <WifiOff className="h-7 w-7" strokeWidth={2.5} aria-hidden="true" />
        </span>
        <h1 className="mt-3 font-display text-2xl"><Tr k="offlineTitle" /></h1>
        <p className="mt-2 text-sm font-medium text-muted-foreground">
          <Tr k="offlineDesc" />
        </p>
      </div>
    </main>
  );
}
