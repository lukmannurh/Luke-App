-- 033: Lukman decision 20 Dec 2026.
-- 1) Remove the once-per-30-days win rule (number + owner name locks).
-- 2) Claim-press first: pressing "Klaim Hadiah" locks the claim as
--    pending_detail and stops the 5-minute timer; payout details are
--    filled afterwards without time pressure.

alter table public.prize_claims alter column ewallet_type drop not null;
alter table public.prize_claims alter column ewallet_number drop not null;
alter table public.prize_claims alter column number_hash drop not null;
alter table public.prize_claims alter column owner_name drop not null;
alter table public.prize_claims drop constraint if exists prize_claims_status_check;
alter table public.prize_claims add constraint prize_claims_status_check
  check (status in ('pending_detail','claimed','sent','cancelled'));

-- Press-claim: winner only, before the 5-minute deadline. Idempotent.
create or replace function public.press_claim_tx(p_room_id uuid, p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_deadline timestamptz;
  v_claim public.prize_claims%rowtype;
begin
  select claim_deadline into v_deadline from public.winners
  where room_id = p_room_id and user_id = p_user_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_winner');
  end if;
  select * into v_claim from public.prize_claims
  where room_id = p_room_id and winner_user_id = p_user_id and status <> 'cancelled'
  limit 1;
  if found then
    return jsonb_build_object('ok', true, 'claim', to_jsonb(v_claim), 'existing', true);
  end if;
  if v_deadline is not null and v_deadline < now() then
    return jsonb_build_object('ok', false, 'code', 'too_late');
  end if;
  insert into public.prize_claims (room_id, winner_user_id, status)
  values (p_room_id, p_user_id, 'pending_detail')
  returning * into v_claim;
  return jsonb_build_object('ok', true, 'claim', to_jsonb(v_claim));
exception when unique_violation then
  select * into v_claim from public.prize_claims
  where room_id = p_room_id and winner_user_id = p_user_id and status <> 'cancelled'
  limit 1;
  return jsonb_build_object('ok', true, 'claim', to_jsonb(v_claim), 'existing', true);
end $$;
revoke all on function public.press_claim_tx(uuid,uuid) from public, anon, authenticated;
grant execute on function public.press_claim_tx(uuid,uuid) to service_role;

-- Detail submit: fills a pressed claim, or creates a claimed row directly
-- (backwards compatible). No 30-day locks, no number binding block.
-- Similar owner name stays a host flag only, never a block.
create or replace function public.claim_prize_tx(
  p_room_id uuid, p_user_id uuid, p_type text, p_number text,
  p_number_hash text, p_owner_name text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_norm text := public.normalize_owner_name(p_owner_name);
  v_similar text;
  v_claim public.prize_claims%rowtype;
  v_has_claim boolean;
begin
  if v_norm = '' or length(v_norm) < 3 then
    return jsonb_build_object('ok', false, 'code', 'invalid_name');
  end if;
  if not exists (select 1 from public.winners where room_id = p_room_id and user_id = p_user_id) then
    return jsonb_build_object('ok', false, 'code', 'not_winner');
  end if;
  select * into v_claim from public.prize_claims
  where room_id = p_room_id and winner_user_id = p_user_id and status <> 'cancelled'
  limit 1;
  v_has_claim := found;
  if v_has_claim and v_claim.status in ('claimed','sent') then
    return jsonb_build_object('ok', false, 'code', 'already_claimed');
  end if;

  select owner_name into v_similar
  from public.prize_claims
  where status in ('claimed','sent')
    and owner_name is not null
    and owner_name_norm <> v_norm
    and similarity(owner_name_norm, v_norm) >= 0.55
  order by similarity(owner_name_norm, v_norm) desc
  limit 1;

  if v_has_claim then
    update public.prize_claims set
      ewallet_type = p_type, ewallet_number = p_number, number_hash = p_number_hash,
      owner_name = p_owner_name, owner_name_norm = v_norm,
      name_flag = case when v_similar is not null then 'similar_name:' || v_similar end,
      status = 'claimed', claimed_at = now()
    where id = v_claim.id
    returning * into v_claim;
  else
    insert into public.prize_claims
      (room_id, winner_user_id, ewallet_type, ewallet_number, number_hash, owner_name, owner_name_norm, name_flag, status)
    values (p_room_id, p_user_id, p_type, p_number, p_number_hash, p_owner_name, v_norm,
            case when v_similar is not null then 'similar_name:' || v_similar end, 'claimed')
    returning * into v_claim;
  end if;
  return jsonb_build_object('ok', true, 'claim', to_jsonb(v_claim));
end $$;
revoke all on function public.claim_prize_tx(uuid,uuid,text,text,text,text) from public, anon, authenticated;
grant execute on function public.claim_prize_tx(uuid,uuid,text,text,text,text) to service_role;

-- Expiry: only winners who never pressed claim in 5 minutes are replaced.
create or replace function public.expire_unclaimed_winners()
returns integer language plpgsql security definer set search_path = public as $$
declare
  w record; pick record; n integer := 0; share integer; seq integer;
begin
  for w in
    select wn.*, r.prize_pool, r.total_winners, r.host_id
    from public.winners wn join public.rooms r on r.id = wn.room_id
    where r.state = 'finished'
      and wn.claim_deadline is not null and wn.claim_deadline < now()
      and not exists (select 1 from public.prize_claims c
                      where c.room_id = wn.room_id and c.winner_user_id = wn.user_id
                        and c.status in ('pending_detail','claimed','sent'))
  loop
    insert into public.room_disqualified(room_id, user_id, reason)
    values (w.room_id, w.user_id, 'claim_timeout') on conflict do nothing;
    select p.user_id, p.selected_number into pick
    from public.participants p
    where p.room_id = w.room_id
      and not exists (select 1 from public.winners x where x.room_id = w.room_id and x.user_id = p.user_id)
      and not exists (select 1 from public.room_disqualified d where d.room_id = w.room_id and d.user_id = p.user_id)
    order by random() limit 1;
    delete from public.winners where id = w.id;
    share := case when w.prize_pool > 0 then w.prize_pool / greatest(w.total_winners,1) else 0 end;
    if pick.user_id is not null then
      select coalesce(max(sequence),0)+1 into seq from public.winners where room_id = w.room_id;
      insert into public.winners(room_id, user_id, selected_number, sequence, claim_deadline)
      values (w.room_id, pick.user_id, pick.selected_number, seq, now() + interval '5 minutes');
      if share > 0 then
        update public.users set credits = greatest(credits - share, 0) where id = w.user_id;
        update public.users set credits = credits + share where id = pick.user_id;
        insert into public.transactions(user_id, amount, description) values
          (w.user_id, -share, 'Prize cancelled (redraw)'),
          (pick.user_id, share, 'Prize (redraw)');
      end if;
      n := n + 1;
    elsif share > 0 then
      update public.users set credits = greatest(credits - share, 0) where id = w.user_id;
      update public.users set credits = credits + share where id = w.host_id;
      insert into public.transactions(user_id, amount, description) values
        (w.user_id, -share, 'Prize cancelled (redraw)'),
        (w.host_id, share, 'Prize pool refund');
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.expire_unclaimed_winners() from public, anon, authenticated;

-- Clean the 30-day lock tables entirely.
drop table if exists public.ewallet_name_wins;
drop table if exists public.ewallet_bindings;
