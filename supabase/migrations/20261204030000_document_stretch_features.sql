create table if not exists public.document_feedback (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  kind text not null check (kind in ('comment', 'suggestion')),
  body text not null check (length(btrim(body)) between 1 and 2000),
  suggested_text text check (suggested_text is null or length(suggested_text) <= 500),
  status text not null default 'open' check (status in ('open', 'resolved', 'accepted', 'rejected')),
  author_id uuid not null references auth.users(id) on delete cascade,
  author_email text not null,
  created_at timestamptz not null default now()
);

create index if not exists document_feedback_document_created_idx on public.document_feedback (document_id, created_at desc);
alter table public.document_feedback enable row level security;
revoke all on public.document_feedback from anon, authenticated;
grant select, insert, update (status), delete on public.document_feedback to authenticated;

drop policy if exists "document members can read feedback" on public.document_feedback;
create policy "document members can read feedback"
  on public.document_feedback for select to authenticated
  using (public.can_access_document(document_id));
drop policy if exists "document members can add feedback" on public.document_feedback;
create policy "document members can add feedback"
  on public.document_feedback for insert to authenticated
  with check (author_id = (select auth.uid()) and public.can_access_document(document_id));
drop policy if exists "authors and editors can update feedback" on public.document_feedback;
create policy "authors and editors can update feedback"
  on public.document_feedback for update to authenticated
  using (author_id = (select auth.uid()) or public.can_edit_document(document_id))
  with check (author_id = (select auth.uid()) or public.can_edit_document(document_id));
drop policy if exists "authors and owners can delete feedback" on public.document_feedback;
create policy "authors and owners can delete feedback"
  on public.document_feedback for delete to authenticated
  using (author_id = (select auth.uid()) or public.is_document_owner(document_id));

create or replace function public.set_feedback_author_email()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.author_email := lower(coalesce((select auth.jwt() ->> 'email'), new.author_email));
  return new;
end;
$$;
drop trigger if exists set_feedback_author_email on public.document_feedback;
create trigger set_feedback_author_email
  before insert on public.document_feedback
  for each row execute function public.set_feedback_author_email();

create table if not exists public.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  title text not null,
  content jsonb not null check (jsonb_typeof(content) = 'object'),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists document_versions_document_created_idx on public.document_versions (document_id, created_at desc);
alter table public.document_versions enable row level security;
revoke all on public.document_versions from anon, authenticated;
grant select on public.document_versions to authenticated;
drop policy if exists "document members can read versions" on public.document_versions;
create policy "document members can read versions"
  on public.document_versions for select to authenticated
  using (public.can_access_document(document_id));

create or replace function public.capture_document_version()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.title is distinct from new.title or old.content is distinct from new.content then
    insert into public.document_versions (document_id, title, content, created_by)
    values (old.id, old.title, old.content, (select auth.uid()));

    delete from public.document_versions v
    where v.document_id = old.id
      and v.id not in (
        select recent.id from public.document_versions recent
        where recent.document_id = old.id
        order by recent.created_at desc
        limit 50
      );
  end if;
  return new;
end;
$$;
revoke all on function public.capture_document_version() from public, anon, authenticated;
drop trigger if exists capture_document_version on public.documents;
create trigger capture_document_version
  after update on public.documents
  for each row execute function public.capture_document_version();

drop policy if exists "document collaborators can receive presence" on realtime.messages;
create policy "document collaborators can receive presence"
  on realtime.messages for select to authenticated
  using (
    extension = 'presence'
    and public.can_access_document(case
      when (select realtime.topic()) ~ '^document:[0-9a-fA-F-]{36}$'
      then split_part((select realtime.topic()), ':', 2)::uuid
      else null
    end)
  );
drop policy if exists "document collaborators can publish presence" on realtime.messages;
create policy "document collaborators can publish presence"
  on realtime.messages for insert to authenticated
  with check (
    extension = 'presence'
    and public.can_access_document(case
      when (select realtime.topic()) ~ '^document:[0-9a-fA-F-]{36}$'
      then split_part((select realtime.topic()), ':', 2)::uuid
      else null
    end)
  );
