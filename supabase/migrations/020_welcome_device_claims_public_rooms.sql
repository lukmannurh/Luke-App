-- 020: welcome credits once per device + column-limited public room view.
-- Round-2 audit (Light, 18 Dec 2026): open signup + autoconfirm meant every
-- new account minted 500 welcome credits, so alt accounts could fund their
-- own prize pools. The bonus is now claimed once per hashed device
-- fingerprint across guest/email/Google profile creation. A later account
-- on the same device still works, it just starts at 0 welcome credits.
-- The fingerprint is client-supplied and can be spoofed; this closes the
-- cheap path, it is not identity proof.
create table if not exists public.welcome_device_claims (
  device_hash text primary key,
  user_id uuid not null,
  claimed_at timestamptz not null default now()
);
alter table public.welcome_device_claims enable row level security;
revoke all on public.welcome_device_claims from anon, authenticated;

-- Public room list/history without host_id. share_code is only exposed to
-- the host themself; everyone else gets null, so an unshared room link
-- cannot be reconstructed from the REST API. Room contents stay public
-- for transparency (that part is by design).
create or replace view public.public_rooms as
  select
    r.id,
    r.title,
    r.description,
    r.min_number,
    r.max_number,
    r.deadline,
    r.total_winners,
    r.prize_pool,
    r.state,
    r.created_at,
    r.drawing_completed_at,
    r.drawing_participant_count,
    u.username as host_username,
    u.avatar_url as host_avatar_url,
    (r.host_id = auth.uid()) as is_host,
    case when r.host_id = auth.uid() then r.share_code end as share_code,
    (select count(*) from public.participants p where p.room_id = r.id)::int
      as participant_count
  from public.rooms r
  left join public.users u on u.id = r.host_id;

revoke all on public.public_rooms from anon;
grant select on public.public_rooms to authenticated;
