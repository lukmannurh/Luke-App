-- 030: fix C1/C3/C4 from Light test 20 Dec 2026.
-- C1: claim check constraint only allowed the original 4 e-wallets, so
-- LinkAja/Sakuku/DOKU/Bank/Pulsa/Lainnya claims failed HTTP 500.
alter table public.prize_claims drop constraint prize_claims_ewallet_type_check;
alter table public.prize_claims add constraint prize_claims_ewallet_type_check
  check (ewallet_type in ('DANA','OVO','GoPay','ShopeePay','LinkAja','Sakuku','DOKU','Bank','Pulsa','Lainnya'));

-- C4: host-configurable WhatsApp confirmation number (was hardcoded).
alter table public.users add column if not exists whatsapp_number text;
-- Owner default: keep current behaviour for the owner's own accounts.
update public.users set whatsapp_number = '6285156084217'
  where whatsapp_number is null and (role = 'admin' or username = 'Lukman Nur Hakim');

-- C3: draw proof history. A replacement winner changes the proof code;
-- keep every code with its winner snapshot so old announcements stay
-- verifiable. Server-only table (RLS on, no anon/authenticated grants).
create table if not exists public.draw_proof_history (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  proof text not null,
  winners text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists draw_proof_history_room_idx
  on public.draw_proof_history (room_id, created_at);
alter table public.draw_proof_history enable row level security;
revoke all on public.draw_proof_history from anon, authenticated;
