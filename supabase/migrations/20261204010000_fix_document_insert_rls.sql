alter table public.documents alter column owner_id set default auth.uid();

drop policy if exists "users can create their own documents" on public.documents;
create policy "users can create their own documents"
  on public.documents for insert to authenticated
  with check (owner_id = (select auth.uid()));

create or replace function public.set_document_owner_email()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.owner_email := lower(coalesce((select auth.jwt() ->> 'email'), new.owner_email));
  return new;
end;
$$;

drop trigger if exists set_document_owner_email on public.documents;
create trigger set_document_owner_email
  before insert on public.documents
  for each row execute function public.set_document_owner_email();
