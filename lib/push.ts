import * as webpush from "web-push";
import { createAdminClient } from "@/lib/supabase/server";

/** Send a web-push to every registered device of the given users.
 *  Returns how many sends succeeded. Never throws. */
export async function sendPush(
  userIds: string[],
  payload: { title: string; body: string; url: string }
): Promise<number> {
  try {
    if (!userIds.length) return 0;
    const admin = createAdminClient();
    const { data: secrets } = (await admin
      .from("app_secrets" as never)
      .select("key,value")) as { data: { key: string; value: string }[] | null };
    const pub = secrets?.find((s) => s.key === "vapid_public")?.value;
    const priv = secrets?.find((s) => s.key === "vapid_private")?.value;
    if (!pub || !priv) return 0;
    webpush.setVapidDetails("mailto:admin@lukeapp.id", pub, priv);
    const { data: subs } = (await admin
      .from("push_subscriptions" as never)
      .select("subscription")
      .in("user_id", userIds)) as {
      data: { subscription: webpush.PushSubscription }[] | null;
    };
    let sent = 0;
    for (const s of subs ?? []) {
      try {
        await webpush.sendNotification(s.subscription, JSON.stringify(payload));
        sent++;
      } catch {
        /* expired subscription */
      }
    }
    return sent;
  } catch {
    return 0;
  }
}
