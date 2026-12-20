-- 034: Lukman decisions 20 Dec 2026.
-- Host picks claim expiry per room (null = never expires), host WhatsApp
-- lives on the room (filled at create or after first claim), claim form
-- extras per payout type.
alter table public.rooms add column if not exists claim_expiry_minutes integer default 5;
alter table public.rooms add column if not exists host_whatsapp text;
alter table public.rooms drop constraint if exists rooms_claim_expiry_check;
alter table public.rooms add constraint rooms_claim_expiry_check
  check (claim_expiry_minutes is null or claim_expiry_minutes in (1,3,5,10,15,30,60));
alter table public.prize_claims add column if not exists bank_name text;
alter table public.prize_claims add column if not exists transfer_fee integer;
alter table public.prize_claims add column if not exists operator text;
alter table public.prize_claims add column if not exists note text;

-- Winner deadline follows the room choice; null expiry = no deadline.
create or replace function public.set_claim_deadline() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_min integer;
begin
  select claim_expiry_minutes into v_min from public.rooms where id = new.room_id;
  if v_min is null then
    new.claim_deadline := null;
  elsif new.claim_deadline is null then
    new.claim_deadline := now() + make_interval(mins => v_min);
  end if;
  return new;
end $$;
drop trigger if exists winners_claim_deadline on public.winners;
create trigger winners_claim_deadline before insert on public.winners
  for each row execute function public.set_claim_deadline();

-- Expiry replacement inherits the room expiry choice.
create or replace function public.expire_unclaimed_winners()
returns integer language plpgsql security definer set search_path = public as $$
declare
  w record; pick record; n integer := 0; share integer; seq integer;
begin
  for w in
    select wn.*, r.prize_pool, r.total_winners, r.host_id, r.claim_expiry_minutes
    from public.winners wn join public.rooms r on r.id = wn.room_id
    where r.state = 'finished'
      and r.claim_expiry_minutes is not null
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
      values (w.room_id, pick.user_id, pick.selected_number, seq,
              now() + make_interval(mins => w.claim_expiry_minutes));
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
