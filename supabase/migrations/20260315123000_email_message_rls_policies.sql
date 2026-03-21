alter table public.email_import_runs enable row level security;
alter table public.email_messages enable row level security;
alter table public.email_attachments enable row level security;

drop policy if exists "Users can view their own email import runs" on public.email_import_runs;
create policy "Users can view their own email import runs"
  on public.email_import_runs
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can view their own email messages" on public.email_messages;
create policy "Users can view their own email messages"
  on public.email_messages
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can update their own email messages" on public.email_messages;
create policy "Users can update their own email messages"
  on public.email_messages
  for update
  using (auth.uid() = user_id);

drop policy if exists "Users can view attachments for their own email messages" on public.email_attachments;
create policy "Users can view attachments for their own email messages"
  on public.email_attachments
  for select
  using (
    exists (
      select 1
      from public.email_messages
      where email_messages.id = email_attachments.message_id
        and email_messages.user_id = auth.uid()
    )
  );
