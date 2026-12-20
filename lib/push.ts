import * as webpush from "web-push";
import { createAdminClient } from "@/lib/supabase/server";

/** Real browser push services only. A subscription endpoint is a URL the
 *  server later POSTs to, so accepting arbitrary endpoints would be an
 *  SSRF primitive (internal/metadata addresses, third-party spam). */
const PUSH_HOSTS = [
  "fcm.googleapis.com",
  "web.push.apple.com",
];
const PUSH_SUFFIXES = [
  ".push.services.mozilla.com",
  ".notify.windows.com",
  ".push.apple.com",
];

export function isAllowedPushEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== "string" || endpoint.length > 2048) return false;
  let url: URL;
  try { url = new URL(endpoint); } catch { return false; }
  if (url.protocol !== "https:" || url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  return PUSH_HOSTS.includes(host) || PUSH_SUFFIXES.some((s) => host.endsWith(s));
}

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
      if (!isAllowedPushEndpoint(s.subscription?.endpoint)) continue;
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
