"use client";

import { LocalTime } from "@/components/shared/LocalTime";
import { useTranslation } from "@/components/i18n/LanguageContext";

export interface CreditTransaction { id: string; amount: number; description: string | null; created_at: string }

const TX_KEYS: Record<string, string> = {
  "Daily Bonus": "txDailyBonus",
  "Welcome Bonus": "txWelcomeBonus",
  "Prize Pool": "txPrizePool",
  "Won Giveaway": "txWonGiveaway",
  "Refund: Empty Room": "txRefundEmpty",
  "Refund: Room Deleted": "txRefundDeleted",
  "Prize": "txPrize",
  "Prize (redraw)": "txPrizeRedraw",
  "Prize cancelled (redraw)": "txPrizeCancelled",
};

export function CreditHistory({ transactions }: { transactions: CreditTransaction[] }) {
  const { t } = useTranslation();
  const label = (d: string | null) => {
    if (!d) return t("creditTransaction");
    const key = TX_KEYS[d];
    return key ? t(key as never) : d;
  };
  if (!transactions || transactions.length === 0) {
    return (
      <div className="brutal rounded-2xl bg-card p-5 text-center text-sm font-medium text-muted-foreground mt-4">
        {t("noCreditTransactions")}
      </div>
    );
  }

  return (
    <section className="mt-6">
      <h2 className="font-display text-lg mb-3">{t("creditHistory")}</h2>
      <div className="brutal rounded-2xl bg-card overflow-hidden">
        <ul className="divide-y-2 divide-border">
          {transactions.map((tx) => (
            <li key={tx.id} className="p-4 flex items-center justify-between gap-4">
              <div>
                <p className="font-bold text-card-foreground">{label(tx.description)}</p>
                <p className="text-xs font-medium text-muted-foreground mt-1">
                  <LocalTime iso={tx.created_at} format="relative" />
                </p>
              </div>
              <div className={`font-display text-lg whitespace-nowrap ${tx.amount >= 0 ? "text-lime-700 dark:text-lime-400" : "text-red-600 dark:text-red-400"}`}>
                {tx.amount > 0 ? "+" : ""}{tx.amount}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
