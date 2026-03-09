create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'receipts'
      and column_name = 'merchant_name'
  ) and not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'receipts'
      and column_name = 'retailer_name'
  ) then
    alter table public.receipts rename column merchant_name to retailer_name;
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'receipts'
      and column_name = 'purchase_date'
  ) and not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'receipts'
      and column_name = 'purchase_at'
  ) then
    alter table public.receipts rename column purchase_date to purchase_at;
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'receipts'
      and column_name = 'file_path'
  ) and not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'receipts'
      and column_name = 'original_file_path'
  ) then
    alter table public.receipts rename column file_path to original_file_path;
  end if;
end $$;

create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_type text not null default 'upload',
  status text not null default 'uploaded',
  retailer_name text,
  purchase_at timestamptz,
  total_amount numeric,
  currency text,
  vat_amount numeric,
  payment_method text,
  raw_text text,
  original_file_path text not null,
  thumbnail_path text,
  ocr_provider text,
  ocr_confidence numeric,
  failure_reason text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint receipts_status_check check (status in ('uploaded', 'processing', 'ready', 'failed'))
);

alter table public.receipts add column if not exists user_id uuid references auth.users (id) on delete cascade;
alter table public.receipts add column if not exists source_type text not null default 'upload';
alter table public.receipts add column if not exists status text not null default 'uploaded';
alter table public.receipts add column if not exists retailer_name text;
alter table public.receipts add column if not exists purchase_at timestamptz;
alter table public.receipts add column if not exists total_amount numeric;
alter table public.receipts add column if not exists currency text;
alter table public.receipts add column if not exists vat_amount numeric;
alter table public.receipts add column if not exists payment_method text;
alter table public.receipts add column if not exists raw_text text;
alter table public.receipts add column if not exists original_file_path text;
alter table public.receipts add column if not exists thumbnail_path text;
alter table public.receipts add column if not exists ocr_provider text;
alter table public.receipts add column if not exists ocr_confidence numeric;
alter table public.receipts add column if not exists failure_reason text;
alter table public.receipts add column if not exists created_at timestamptz not null default timezone('utc', now());
alter table public.receipts add column if not exists updated_at timestamptz not null default timezone('utc', now());

update public.receipts
set original_file_path = coalesce(original_file_path, 'pending');

alter table public.receipts
  alter column original_file_path set not null;

alter table public.receipts enable row level security;
alter table public.profiles enable row level security;

drop policy if exists "Users can view their own profiles" on public.profiles;
create policy "Users can view their own profiles"
  on public.profiles
  for select
  using (auth.uid() = id);

drop policy if exists "Users can update their own profiles" on public.profiles;
create policy "Users can update their own profiles"
  on public.profiles
  for update
  using (auth.uid() = id);

drop policy if exists "Users can insert their own profiles" on public.profiles;
create policy "Users can insert their own profiles"
  on public.profiles
  for insert
  with check (auth.uid() = id);

drop policy if exists "Users can view their own receipts" on public.receipts;
create policy "Users can view their own receipts"
  on public.receipts
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own receipts" on public.receipts;
create policy "Users can insert their own receipts"
  on public.receipts
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own receipts" on public.receipts;
create policy "Users can update their own receipts"
  on public.receipts
  for update
  using (auth.uid() = user_id);

drop policy if exists "Users can delete their own receipts" on public.receipts;
create policy "Users can delete their own receipts"
  on public.receipts
  for delete
  using (auth.uid() = user_id);

create index if not exists receipts_user_created_at_idx
  on public.receipts (user_id, created_at desc);

create index if not exists receipts_user_purchase_at_idx
  on public.receipts (user_id, purchase_at desc);

create index if not exists receipts_user_status_idx
  on public.receipts (user_id, status);

create index if not exists receipts_search_idx
  on public.receipts
  using gin (to_tsvector('simple', coalesce(retailer_name, '') || ' ' || coalesce(raw_text, '')));

insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

drop policy if exists "Users can view their own receipt objects" on storage.objects;
create policy "Users can view their own receipt objects"
  on storage.objects
  for select
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = 'receipts'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

drop policy if exists "Users can upload their own receipt objects" on storage.objects;
create policy "Users can upload their own receipt objects"
  on storage.objects
  for insert
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = 'receipts'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

drop policy if exists "Users can update their own receipt objects" on storage.objects;
create policy "Users can update their own receipt objects"
  on storage.objects
  for update
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = 'receipts'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

drop policy if exists "Users can delete their own receipt objects" on storage.objects;
create policy "Users can delete their own receipt objects"
  on storage.objects
  for delete
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = 'receipts'
    and (storage.foldername(name))[2] = auth.uid()::text
  );
