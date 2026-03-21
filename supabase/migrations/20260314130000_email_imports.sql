create table if not exists public.email_import_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null,
  status text not null default 'running',
  started_at timestamptz not null default timezone('utc', now()),
  completed_at timestamptz,
  emails_found integer not null default 0,
  emails_matched integer not null default 0,
  emails_imported integer not null default 0,
  error text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint email_import_runs_provider_check
    check (provider in ('gmail')),
  constraint email_import_runs_status_check
    check (status in ('running', 'completed', 'failed'))
);

create table if not exists public.email_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  import_run_id uuid references public.email_import_runs (id) on delete set null,
  provider text not null,
  provider_message_id text not null,
  provider_thread_id text,
  from_address text,
  subject text,
  snippet text,
  received_at timestamptz,
  matched_as_receipt boolean not null default false,
  import_status text not null default 'pending_review',
  ignored boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint email_messages_provider_check
    check (provider in ('gmail')),
  constraint email_messages_status_check
    check (import_status in ('pending_review', 'ignored', 'imported', 'failed')),
  constraint email_messages_user_provider_message_key unique (user_id, provider, provider_message_id)
);

create table if not exists public.email_attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.email_messages (id) on delete cascade,
  filename text,
  mime_type text,
  size_bytes integer,
  provider_attachment_id text not null,
  storage_path text,
  download_status text not null default 'pending',
  batch_id uuid references public.capture_batches (id) on delete set null,
  receipt_id uuid references public.receipts (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint email_attachments_status_check
    check (download_status in ('pending', 'downloaded', 'failed')),
  constraint email_attachments_message_attachment_key unique (message_id, provider_attachment_id)
);

create index if not exists email_import_runs_user_idx
  on public.email_import_runs (user_id, started_at desc);

create index if not exists email_messages_user_idx
  on public.email_messages (user_id, received_at desc);

create index if not exists email_messages_user_status_idx
  on public.email_messages (user_id, import_status, matched_as_receipt, ignored);

create index if not exists email_attachments_message_idx
  on public.email_attachments (message_id, created_at asc);

alter table public.email_import_runs enable row level security;
alter table public.email_messages enable row level security;
alter table public.email_attachments enable row level security;
