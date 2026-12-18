-- 019: close the welcome-credit pooling workaround.
-- An alt account could host a prize-pool room funded by its 500 welcome
-- credits and the main account, as sole participant, would win the pool.
-- Store the host's device hash (same SHA-256 scheme as participants) so
-- join can reject a participant on the host's own device.
alter table public.rooms add column if not exists host_device_hash text;
-- Host-only signal: never readable/writable via the user API.
revoke select (host_device_hash) on public.rooms from anon, authenticated;
revoke insert (host_device_hash), update (host_device_hash) on public.rooms from anon, authenticated;
