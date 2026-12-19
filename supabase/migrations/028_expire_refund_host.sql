-- No replacement left after claim timeout: share returns to host.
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
                        and c.status in ('claimed','sent'))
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
