alter table public.receipt_items
  add column if not exists size_label text,
  add column if not exists size_value numeric,
  add column if not exists size_unit text,
  add column if not exists price_per_unit numeric,
  add column if not exists price_unit text;

alter table public.receipt_items
  drop column if exists normalized_size;

create index if not exists receipt_items_user_name_size_idx
  on public.receipt_items (user_id, normalized_name, size_value, size_unit, created_at desc);
