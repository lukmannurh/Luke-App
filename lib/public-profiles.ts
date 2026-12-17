import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";

export interface PublicProfile {
  id: string;
  username: string;
  avatar_url: string | null;
}

/**
 * Other users' display identity only (id, username, avatar) via the
 * public_profiles view. The users table itself is own-row-only under RLS,
 * so credits/email/role of other users are never readable by clients.
 */
export async function fetchPublicProfiles(
  supabase: SupabaseClient<Database>,
  ids: string[]
): Promise<Map<string, PublicProfile>> {
  const unique = [...new Set(ids.filter(Boolean))];
  const map = new Map<string, PublicProfile>();
  if (unique.length === 0) return map;
  const { data } = await supabase
    .from("public_profiles" as never)
    .select("id, username, avatar_url")
    .in("id", unique);
  for (const row of (data ?? []) as unknown as PublicProfile[]) {
    map.set(row.id, row);
  }
  return map;
}

export function profileOrUnknown(
  map: Map<string, PublicProfile>,
  id: string
): PublicProfile {
  return map.get(id) ?? { id, username: "Unknown", avatar_url: null };
}
