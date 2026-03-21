alter table public.email_messages
  add column if not exists html_body text,
  add column if not exists text_body text,
  add column if not exists source_hint text,
  add column if not exists imported_receipt_id uuid references public.receipts (id) on delete set null,
  add column if not exists import_error text;

create index if not exists email_messages_user_source_hint_idx
  on public.email_messages (user_id, source_hint, received_at desc);
