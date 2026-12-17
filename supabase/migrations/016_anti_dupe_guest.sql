-- 016: anti-dupe guest — share codes, device/IP hashes, prize claims.
alter table public.rooms add column if not exists share_code text;
update public.rooms set share_code = substr(md5(id::text || random()::text),1,8) where share_code is null;
alter table public.rooms alter column share_code set default substr(md5(random()::text || clock_timestamp()::text),1,8);
alter table public.rooms alter column share_code set not null;
create unique index if not exists rooms_share_code_key on public.rooms(share_code);

alter table public.participants add column if not exists device_hash text;
alter table public.participants add column if not exists ip_hash text;
-- One device, one participant per room (atomic, race-safe).
create unique index if not exists participants_room_device_key
  on public.participants(room_id, device_hash) where device_hash is not null;
-- Hashes are host-only signals: never readable/writable via user API.
revoke select (device_hash, ip_hash) on public.participants from anon, authenticated;
-- Join only through server API (device check cannot be bypassed directly).
drop policy if exists "authenticated_users_can_join_active_rooms" on public.participants;
revoke insert on public.participants from authenticated;

create table if not exists public.ewallet_bindings (
  number_hash text primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  last_win_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.prize_claims (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  winner_user_id uuid not null references public.users(id) on delete cascade,
  ewallet_type text not null check (ewallet_type in ('DANA','OVO','GoPay','ShopeePay')),
  ewallet_number text not null,
  number_hash text not null,
  owner_name text not null,
  status text not null default 'claimed' check (status in ('claimed','sent','cancelled')),
  claimed_at timestamptz not null default now(),
  sent_at timestamptz,
  unique(room_id, winner_user_id)
);
alter table public.ewallet_bindings enable row level security;
alter table public.prize_claims enable row level security;
revoke all on public.ewallet_bindings, public.prize_claims from anon, authenticated;
-- No policies: service-role API only (host/admin/winner checks in code).
