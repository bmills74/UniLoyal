alter table public.receipts
  drop constraint if exists receipts_status_check;

alter table public.receipts
  add column if not exists completion_confidence numeric,
  add column if not exists completion_reason text;

update public.receipts
set status = 'failed'
where status not in ('uploaded', 'processing', 'ready', 'incomplete', 'failed');

alter table public.receipts
  add constraint receipts_status_check
  check (status in ('uploaded', 'processing', 'ready', 'incomplete', 'failed'));

create table if not exists public.receipt_pages (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.receipts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  page_number integer,
  source_type text not null default 'upload',
  original_file_path text not null,
  thumbnail_path text,
  raw_text text,
  ocr_confidence numeric,
  is_fragment boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists receipt_pages_receipt_page_number_idx
  on public.receipt_pages (receipt_id, page_number asc nulls last, created_at asc);

create index if not exists receipt_pages_user_created_at_idx
  on public.receipt_pages (user_id, created_at desc);

create index if not exists receipt_pages_search_idx
  on public.receipt_pages
  using gin (to_tsvector('simple', coalesce(raw_text, '')));

alter table public.receipt_pages enable row level security;

drop policy if exists "Users can view their own receipt pages" on public.receipt_pages;
create policy "Users can view their own receipt pages"
  on public.receipt_pages
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own receipt pages" on public.receipt_pages;
create policy "Users can insert their own receipt pages"
  on public.receipt_pages
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own receipt pages" on public.receipt_pages;
create policy "Users can update their own receipt pages"
  on public.receipt_pages
  for update
  using (auth.uid() = user_id);

drop policy if exists "Users can delete their own receipt pages" on public.receipt_pages;
create policy "Users can delete their own receipt pages"
  on public.receipt_pages
  for delete
  using (auth.uid() = user_id);
