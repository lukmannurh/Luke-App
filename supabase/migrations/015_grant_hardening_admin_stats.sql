-- 015: least-privilege grants + admin stats RPC + validate constraints.
-- RLS already blocks most abuse, but anon/authenticated held table-level
-- DELETE/UPDATE/TRUNCATE grants (TRUNCATE is not subject to RLS). Revoke
-- everything the app does not use through PostgREST.

revoke all on public.users, public.rooms, public.participants,
  public.winners, public.transactions, public.global_chat from anon;

revoke all on public.users, public.rooms, public.participants,
  public.winners, public.transactions, public.global_chat from authenticated;

-- Authenticated (RLS policies still apply on top of these grants):
grant select on public.rooms, public.participants, public.winners,
  public.transactions, public.global_chat to authenticated;
grant insert on public.participants, public.global_chat to authenticated;
-- Profile: read public columns only (never email), create own row without
-- credits/role (defaults + guard trigger), update name/avatar only.
grant select (id, username, avatar_url, created_at, credits, role,
  username_changed_at) on public.users to authenticated;
grant insert (id, email, username, avatar_url) on public.users to authenticated;
grant update (username, avatar_url, username_changed_at)
  on public.users to authenticated;

-- Validate constraints that were added NOT VALID (data already conforms).
alter table public.rooms validate constraint rooms_prize_pool_max;
alter table public.rooms validate constraint rooms_range_max;
alter table public.global_chat validate constraint global_chat_message_length;

-- Admin dashboard aggregates in one query. The old page listed auth users
-- (first page only, wrong past 50 users) and summed whole tables in JS.
create or replace function public.admin_stats()
returns jsonb
language sql
security definer
set search_path = public, auth
as $$
  select jsonb_build_object(
    'total_users', (select count(*) from auth.users),
    'guest_users', (select count(*) from auth.users
      where is_anonymous or raw_user_meta_data->>'is_guest' = 'true'),
    'active_rooms', (select count(*) from public.rooms
      where state in ('active', 'drawing')),
    'completed_rooms', (select count(*) from public.rooms
      where state = 'finished'),
    'overdue_rooms', (select count(*) from public.rooms
      where state = 'active' and deadline <= now()),
    'total_winners', (select count(*) from public.winners),
    'total_credits', (select coalesce(sum(credits), 0) from public.users),
    'prizes_given', (select coalesce(sum(amount), 0) from public.transactions
      where description = 'Won Giveaway'),
    'growth', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', d.day::date,
        'users', (select count(*) from public.users u
          where u.created_at::date = d.day::date),
        'rooms', (select count(*) from public.rooms r
          where r.created_at::date = d.day::date)
      ) order by d.day), '[]'::jsonb)
      from generate_series(
        (now() at time zone 'utc')::date - interval '6 days',
        (now() at time zone 'utc')::date,
        interval '1 day'
      ) as d(day)
    )
  );
$$;

revoke all on function public.admin_stats() from public, anon, authenticated;
grant execute on function public.admin_stats() to service_role;
