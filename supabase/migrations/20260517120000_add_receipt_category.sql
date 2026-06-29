alter table public.receipts
  add column if not exists category text;
