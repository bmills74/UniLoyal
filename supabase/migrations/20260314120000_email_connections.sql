create table if not exists public.email_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null,
  email_address text,
  refresh_token text not null,
  scope text,
  status text not null default 'connected',
  last_synced_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint email_connections_provider_check
    check (provider in ('gmail')),
  constraint email_connections_status_check
    check (status in ('connected', 'error', 'disconnected')),
  constraint email_connections_user_provider_key unique (user_id, provider)
);

create table if not exists public.gmail_oauth_states (
  id uuid primary key default gen_random_uuid(),
  state text not null unique,
  user_id uuid not null references auth.users (id) on delete cascade,
  redirect_to text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists email_connections_user_idx
  on public.email_connections (user_id, provider);

create index if not exists gmail_oauth_states_user_idx
  on public.gmail_oauth_states (user_id, created_at desc);

alter table public.email_connections enable row level security;
alter table public.gmail_oauth_states enable row level security;
