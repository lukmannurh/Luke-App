-- 017: one e-wallet owner NAME wins once per 30 days (any account/number).
create extension if not exists pg_trgm;

create or replace function public.normalize_owner_name(v text)
returns text language sql immutable as $$
  select trim(regexp_replace(regexp_replace(lower(coalesce(v,'')), '[^a-z0-9 ]', ' ', 'g'), '\s+', ' ', 'g'))
$$;

alter table public.prize_claims add column if not exists owner_name_norm text;
alter table public.prize_claims add column if not exists name_flag text;
update public.prize_claims set owner_name_norm = public.normalize_owner_name(owner_name)
  where owner_name_norm is null;

-- Allow re-claim after host cancellation (was a plain unique constraint).
alter table public.prize_claims drop constraint if exists prize_claims_room_id_winner_user_id_key;
create unique index if not exists prize_claims_room_winner_active_key
  on public.prize_claims(room_id, winner_user_id) where status <> 'cancelled';

create table if not exists public.ewallet_name_wins (
  name_norm text primary key,
  user_id uuid references public.users(id) on delete set null,
  claim_id uuid references public.prize_claims(id) on delete set null,
  last_win_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.ewallet_name_wins enable row level security;
revoke all on public.ewallet_name_wins from anon, authenticated;

insert into public.ewallet_name_wins (name_norm, user_id, claim_id, last_win_at)
select distinct on (owner_name_norm) owner_name_norm, winner_user_id, id, claimed_at
from public.prize_claims
where status <> 'cancelled' and owner_name_norm <> ''
order by owner_name_norm, claimed_at desc
on conflict (name_norm) do nothing;

-- Transactional claim: winner check, number binding, name 30-day limit,
-- similar-name flag for host. Advisory lock makes same-name races safe.
create or replace function public.claim_prize_tx(
  p_room_id uuid, p_user_id uuid, p_type text, p_number text,
  p_number_hash text, p_owner_name text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_norm text := public.normalize_owner_name(p_owner_name);
  v_binding public.ewallet_bindings%rowtype;
  v_name public.ewallet_name_wins%rowtype;
  v_similar text;
  v_claim public.prize_claims%rowtype;
begin
  if v_norm = '' or length(v_norm) < 3 then
    return jsonb_build_object('ok', false, 'code', 'invalid_name');
  end if;
  perform pg_advisory_xact_lock(hashtext('ewallet-name:' || v_norm));
  perform pg_advisory_xact_lock(hashtext('ewallet-number:' || p_number_hash));

  if not exists (select 1 from public.winners where room_id = p_room_id and user_id = p_user_id) then
    return jsonb_build_object('ok', false, 'code', 'not_winner');
  end if;
  if exists (select 1 from public.prize_claims
             where room_id = p_room_id and winner_user_id = p_user_id and status <> 'cancelled') then
    return jsonb_build_object('ok', false, 'code', 'already_claimed');
  end if;

  select * into v_binding from public.ewallet_bindings where number_hash = p_number_hash;
  if found and v_binding.user_id <> p_user_id then
    return jsonb_build_object('ok', false, 'code', 'number_bound');
  end if;
  if found and v_binding.last_win_at is not null
     and v_binding.last_win_at > now() - interval '30 days' then
    return jsonb_build_object('ok', false, 'code', 'number_recent_win');
  end if;

  select * into v_name from public.ewallet_name_wins where name_norm = v_norm;
  if found and v_name.last_win_at is not null
     and v_name.last_win_at > now() - interval '30 days' then
    return jsonb_build_object('ok', false, 'code', 'name_recent_win');
  end if;

  -- Similar but not identical owner name among recent wins: flag, don't block.
  select owner_name into v_similar
  from public.prize_claims
  where status <> 'cancelled'
    and claimed_at > now() - interval '30 days'
    and owner_name_norm <> v_norm
    and similarity(owner_name_norm, v_norm) >= 0.55
  order by similarity(owner_name_norm, v_norm) desc
  limit 1;

  insert into public.prize_claims
    (room_id, winner_user_id, ewallet_type, ewallet_number, number_hash, owner_name, owner_name_norm, name_flag)
  values (p_room_id, p_user_id, p_type, p_number, p_number_hash, p_owner_name, v_norm,
          case when v_similar is not null then 'similar_name:' || v_similar end)
  returning * into v_claim;

  insert into public.ewallet_bindings (number_hash, user_id, last_win_at)
  values (p_number_hash, p_user_id, now())
  on conflict (number_hash) do update set user_id = excluded.user_id, last_win_at = now();

  insert into public.ewallet_name_wins (name_norm, user_id, claim_id, last_win_at)
  values (v_norm, p_user_id, v_claim.id, now())
  on conflict (name_norm) do update
    set user_id = excluded.user_id, claim_id = excluded.claim_id, last_win_at = now();

  return jsonb_build_object('ok', true, 'claim', to_jsonb(v_claim));
end $$;

revoke all on function public.claim_prize_tx(uuid,uuid,text,text,text,text) from public, anon, authenticated;
grant execute on function public.claim_prize_tx(uuid,uuid,text,text,text,text) to service_role;
