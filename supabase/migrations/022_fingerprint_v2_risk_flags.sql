-- 022: fingerprint v2 (exact / model / legacy) + host risk flags.
-- Exact hash blocks a second entry and a second welcome bonus, including
-- across browsers on the same phone. Legacy hash keeps pre-v2 rows
-- matching. Model hash (coarse hardware signals) is a host-visible flag
-- only: identical phone models share it, so it must never block.
alter table public.participants add column if not exists legacy_hash text;
alter table public.participants add column if not exists model_hash text;
create unique index if not exists participants_room_legacy_key
  on public.participants(room_id, legacy_hash) where legacy_hash is not null;
create index if not exists participants_room_model_idx
  on public.participants(room_id, model_hash) where model_hash is not null;

alter table public.rooms add column if not exists host_legacy_hash text;
alter table public.rooms add column if not exists host_model_hash text;

alter table public.welcome_device_claims add column if not exists legacy_hash text;
alter table public.welcome_device_claims add column if not exists model_hash text;
create unique index if not exists welcome_device_claims_legacy_key
  on public.welcome_device_claims(legacy_hash) where legacy_hash is not null;

-- Device/IP hashes are host-only signals. Migration 016 used a column
-- REVOKE, which does not subtract from a table-level grant in Postgres
-- (same lesson as rooms in 021). Revoke the table grant and re-grant
-- only the safe participant columns to signed-in users.
revoke select on public.participants from anon, authenticated;
grant select (id, room_id, user_id, selected_number, joined_at)
  on public.participants to authenticated;
