create table if not exists public.receipt_items (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.receipts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  description text not null,
  normalized_name text not null,
  quantity numeric,
  unit_price numeric,
  line_total numeric,
  currency text,
  position integer,
  confidence numeric,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists receipt_items_receipt_position_idx
  on public.receipt_items (receipt_id, position asc nulls last, created_at asc);

create index if not exists receipt_items_user_normalized_name_idx
  on public.receipt_items (user_id, normalized_name, created_at desc);

create index if not exists receipt_items_search_idx
  on public.receipt_items
  using gin (to_tsvector('simple', coalesce(description, '') || ' ' || coalesce(normalized_name, '')));

alter table public.receipt_items enable row level security;

drop policy if exists "Users can view their own receipt items" on public.receipt_items;
create policy "Users can view their own receipt items"
  on public.receipt_items
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own receipt items" on public.receipt_items;
create policy "Users can insert their own receipt items"
  on public.receipt_items
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own receipt items" on public.receipt_items;
create policy "Users can update their own receipt items"
  on public.receipt_items
  for update
  using (auth.uid() = user_id);

drop policy if exists "Users can delete their own receipt items" on public.receipt_items;
create policy "Users can delete their own receipt items"
  on public.receipt_items
  for delete
  using (auth.uid() = user_id);
