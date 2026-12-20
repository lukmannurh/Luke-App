-- 036: security hardening (20 Dec 2026 audit)
-- Direct profile writes via the user API bypassed server rules:
--  * INSERT own profile set credits=500 (guard trigger) with no
--    once-per-device welcome check.
--  * UPDATE username bypassed the 24h cooldown and format rules
--    (impersonation / markup usernames).
--  * UPDATE avatar_url bypassed the host allowlist (tracking pixels).
-- Profiles are created/updated server-side with the service role only.
revoke insert on public.users from authenticated;
revoke update (username, avatar_url, username_changed_at) on public.users from authenticated;
revoke insert, update, delete on public.users from anon;

-- No username-format CHECK: legacy Google display names contain spaces
-- and a NOT VALID check would still block credit updates on those rows.
-- Format is enforced server-side; direct writes are revoked above.

-- Drop push subscriptions whose endpoint is not a real push service
-- (SSRF guard; the API now enforces the same allowlist).
delete from public.push_subscriptions
where endpoint !~ '^https://(fcm\.googleapis\.com|web\.push\.apple\.com)/'
  and endpoint !~ '^https://[a-z0-9-]+\.push\.services\.mozilla\.com/'
  and endpoint !~ '^https://[a-z0-9-]+\.notify\.windows\.com/'
  and endpoint !~ '^https://[a-z0-9-]+\.push\.apple\.com/';
