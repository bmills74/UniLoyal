create table if not exists public.vouchers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_type text not null default 'upload',
  status text not null default 'needs_review',
  store_name text,
  offer_title text,
  offer_type text not null default 'unknown',
  value_amount numeric,
  points_amount integer,
  barcode_value text,
  barcode_format text,
  valid_from timestamptz,
  expires_at timestamptz,
  terms_text text,
  raw_text text,
  original_file_path text not null,
  thumbnail_path text,
  redeemed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint vouchers_status_check check (status in ('active', 'needs_review', 'redeemed', 'expired', 'archived')),
  constraint vouchers_offer_type_check check (offer_type in ('money_off', 'points', 'product_offer', 'unknown'))
);

alter table public.vouchers enable row level security;

drop policy if exists "Users can view their own vouchers" on public.vouchers;
create policy "Users can view their own vouchers"
  on public.vouchers
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own vouchers" on public.vouchers;
create policy "Users can insert their own vouchers"
  on public.vouchers
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own vouchers" on public.vouchers;
create policy "Users can update their own vouchers"
  on public.vouchers
  for update
  using (auth.uid() = user_id);

drop policy if exists "Users can delete their own vouchers" on public.vouchers;
create policy "Users can delete their own vouchers"
  on public.vouchers
  for delete
  using (auth.uid() = user_id);

create index if not exists vouchers_user_store_idx
  on public.vouchers (user_id, store_name);

create index if not exists vouchers_user_expires_at_idx
  on public.vouchers (user_id, expires_at);

create index if not exists vouchers_user_status_idx
  on public.vouchers (user_id, status);
