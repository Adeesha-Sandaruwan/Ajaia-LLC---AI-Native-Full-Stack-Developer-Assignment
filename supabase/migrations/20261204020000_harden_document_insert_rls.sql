alter table public.documents alter column owner_id set default auth.uid();

create or replace function public.set_document_owner_fields()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.owner_id := (select auth.uid());
  new.owner_email := lower(coalesce((select auth.jwt() ->> 'email'), new.owner_email, 'unknown@paper.local'));
  return new;
end;
$$;

drop trigger if exists set_document_owner_email on public.documents;
drop trigger if exists set_document_owner_fields on public.documents;
create trigger set_document_owner_fields
  before insert on public.documents
  for each row execute function public.set_document_owner_fields();

do $$
declare
  insert_policy record;
begin
  for insert_policy in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'documents'
      and cmd = 'INSERT'
  loop
    execute format('drop policy if exists %I on public.documents', insert_policy.policyname);
  end loop;
end;
$$;

create policy "users can create their own documents"
  on public.documents for insert to authenticated
  with check (owner_id = (select auth.uid()));
