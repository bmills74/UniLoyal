alter table public.capture_batches
  add column if not exists failure_reason text;
