-- Light audit round 2: proof history stored duplicate rows (same code 4x)
-- because concurrent room page loads raced the check-then-insert.
delete from public.draw_proof_history a
  using public.draw_proof_history b
  where a.room_id = b.room_id and a.proof = b.proof and a.ctid > b.ctid;
create unique index if not exists draw_proof_history_room_proof_uniq
  on public.draw_proof_history (room_id, proof);
