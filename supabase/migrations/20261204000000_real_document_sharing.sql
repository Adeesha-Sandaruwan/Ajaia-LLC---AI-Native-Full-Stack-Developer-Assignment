create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  owner_email text not null,
  title text not null default 'Untitled document' check (length(btrim(title)) between 1 and 120),
  content jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb check (jsonb_typeof(content) = 'object'),
  share_token uuid not null unique default gen_random_uuid(),
  public_permission text not null default 'restricted' check (public_permission in ('restricted', 'viewer', 'editor')),
  updated_at timestamptz not null default now()
);

create table if not exists public.document_shares (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  email text not null check (email = lower(email) and email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  permission text not null default 'viewer' check (permission in ('viewer', 'editor')),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create unique index if not exists document_shares_document_email_idx on public.document_shares (document_id, email);
create index if not exists document_shares_email_idx on public.document_shares (email);

create or replace function public.is_document_owner(target_document_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.documents d where d.id = target_document_id and d.owner_id = (select auth.uid()));
$$;

create or replace function public.can_access_document(target_document_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select public.is_document_owner(target_document_id) or exists (
    select 1 from public.document_shares s
    where s.document_id = target_document_id and s.email = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );
$$;

create or replace function public.can_edit_document(target_document_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select public.is_document_owner(target_document_id) or exists (
    select 1 from public.document_shares s
    where s.document_id = target_document_id
      and s.email = lower(coalesce((select auth.jwt() ->> 'email'), ''))
      and s.permission = 'editor'
  );
$$;

alter table public.documents enable row level security;
alter table public.document_shares enable row level security;

create policy "document members can read documents"
  on public.documents for select to authenticated using (public.can_access_document(id));
create policy "users can create their own documents"
  on public.documents for insert to authenticated
  with check (owner_id = (select auth.uid()) and owner_email = lower((select auth.jwt() ->> 'email')));
create policy "owners and editors can update documents"
  on public.documents for update to authenticated
  using (public.can_edit_document(id)) with check (public.can_edit_document(id));
create policy "owners can delete documents"
  on public.documents for delete to authenticated using (owner_id = (select auth.uid()));

create policy "owners and invited people can read access list"
  on public.document_shares for select to authenticated
  using (public.is_document_owner(document_id) or email = lower(coalesce((select auth.jwt() ->> 'email'), '')));
create policy "owners can add people"
  on public.document_shares for insert to authenticated
  with check (public.is_document_owner(document_id) and created_by = (select auth.uid()));
create policy "owners can change people access"
  on public.document_shares for update to authenticated
  using (public.is_document_owner(document_id)) with check (public.is_document_owner(document_id));
create policy "owners can remove people"
  on public.document_shares for delete to authenticated using (public.is_document_owner(document_id));

revoke all on public.documents from anon, authenticated;
revoke all on public.document_shares from anon, authenticated;
grant select, insert, delete on public.documents to authenticated;
grant update (title, content, updated_at) on public.documents to authenticated;
grant select, insert, update, delete on public.document_shares to authenticated;
revoke all on function public.is_document_owner(uuid) from public, anon;
revoke all on function public.can_access_document(uuid) from public, anon;
revoke all on function public.can_edit_document(uuid) from public, anon;
grant execute on function public.is_document_owner(uuid) to authenticated;
grant execute on function public.can_access_document(uuid) to authenticated;
grant execute on function public.can_edit_document(uuid) to authenticated;

create or replace function public.set_document_link_permission(p_document_id uuid, p_permission text)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if p_permission not in ('restricted', 'viewer', 'editor') then return false; end if;
  update public.documents d set public_permission = p_permission
  where d.id = p_document_id and d.owner_id = (select auth.uid());
  return found;
end;
$$;

revoke all on function public.set_document_link_permission(uuid, text) from public, anon;
grant execute on function public.set_document_link_permission(uuid, text) to authenticated;

create or replace function public.get_public_document(p_share_token uuid)
returns table (id uuid, title text, content jsonb, owner_email text, permission text, updated_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select d.id, d.title, d.content, d.owner_email, d.public_permission, d.updated_at
  from public.documents d
  where d.share_token = p_share_token and d.public_permission in ('viewer', 'editor');
$$;

create or replace function public.update_public_document(p_share_token uuid, p_title text, p_content jsonb)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if p_title is null or length(btrim(p_title)) not between 1 and 120 or jsonb_typeof(p_content) <> 'object' then
    return false;
  end if;
  update public.documents d
  set title = p_title, content = p_content, updated_at = now()
  where d.share_token = p_share_token and d.public_permission = 'editor';
  return found;
end;
$$;

revoke all on function public.get_public_document(uuid) from public;
revoke all on function public.update_public_document(uuid, text, jsonb) from public;
grant execute on function public.get_public_document(uuid) to anon, authenticated;
grant execute on function public.update_public_document(uuid, text, jsonb) to anon, authenticated;
