alter table public.receipts
  drop constraint if exists receipts_status_check;

alter table public.receipts
  add column if not exists duplicate_of_receipt_id uuid references public.receipts (id) on delete set null,
  add column if not exists duplicate_reason text;

update public.receipts
set status = 'failed'
where status not in ('uploaded', 'processing', 'ready', 'incomplete', 'duplicate', 'failed');

alter table public.receipts
  add constraint receipts_status_check
  check (status in ('uploaded', 'processing', 'ready', 'incomplete', 'duplicate', 'failed'));

create index if not exists receipts_duplicate_of_receipt_id_idx
  on public.receipts (duplicate_of_receipt_id);
