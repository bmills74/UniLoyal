create table if not exists public.capture_batches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_type text not null default 'upload',
  status text not null default 'uploading',
  asset_count integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint capture_batches_status_check
    check (status in ('uploading', 'queued', 'processing', 'completed', 'needs_review', 'failed'))
);

create table if not exists public.capture_assets (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.capture_batches (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  original_file_path text not null,
  thumbnail_path text,
  raw_text text,
  ocr_confidence numeric,
  processing_status text not null default 'uploaded',
  receipt_id uuid references public.receipts (id) on delete set null,
  position_hint integer,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint capture_assets_status_check
    check (processing_status in ('uploaded', 'queued', 'processing', 'grouped', 'failed'))
);

create index if not exists capture_batches_user_created_at_idx
  on public.capture_batches (user_id, created_at desc);

create index if not exists capture_assets_batch_position_idx
  on public.capture_assets (batch_id, position_hint asc nulls last, created_at asc);

create index if not exists capture_assets_user_created_at_idx
  on public.capture_assets (user_id, created_at desc);

alter table public.capture_batches enable row level security;
alter table public.capture_assets enable row level security;

drop policy if exists "Users can view their own capture batches" on public.capture_batches;
create policy "Users can view their own capture batches"
  on public.capture_batches
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own capture batches" on public.capture_batches;
create policy "Users can insert their own capture batches"
  on public.capture_batches
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own capture batches" on public.capture_batches;
create policy "Users can update their own capture batches"
  on public.capture_batches
  for update
  using (auth.uid() = user_id);

drop policy if exists "Users can delete their own capture batches" on public.capture_batches;
create policy "Users can delete their own capture batches"
  on public.capture_batches
  for delete
  using (auth.uid() = user_id);

drop policy if exists "Users can view their own capture assets" on public.capture_assets;
create policy "Users can view their own capture assets"
  on public.capture_assets
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own capture assets" on public.capture_assets;
create policy "Users can insert their own capture assets"
  on public.capture_assets
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own capture assets" on public.capture_assets;
create policy "Users can update their own capture assets"
  on public.capture_assets
  for update
  using (auth.uid() = user_id);

drop policy if exists "Users can delete their own capture assets" on public.capture_assets;
create policy "Users can delete their own capture assets"
  on public.capture_assets
  for delete
  using (auth.uid() = user_id);
