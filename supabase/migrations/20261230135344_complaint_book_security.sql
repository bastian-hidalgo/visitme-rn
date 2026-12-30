-- Shared database migration. Deploy together with updated private attachment readers.
begin;

alter table public.feedback enable row level security;
alter table public.feedback add column if not exists category text not null default 'otros';
alter table public.feedback add column if not exists folio bigint generated always as identity;
alter table public.feedback add constraint feedback_category_check
  check (category in ('convivencia','seguridad','mantenimiento','aseo','administracion','otros'));
create unique index if not exists feedback_folio_idx on public.feedback(folio);
create index if not exists feedback_community_created_idx on public.feedback(community_id, created_at desc, id);
create index if not exists feedback_owner_created_idx on public.feedback(user_id, community_id, created_at desc, id);
create index if not exists feedback_image_idx on public.feedback(image_url) where image_url is not null;

-- Only the current authenticated user's permissions are evaluated.
create schema if not exists visitme_feedback;
revoke all on schema visitme_feedback from public;
grant usage on schema visitme_feedback to authenticated;

create function visitme_feedback.is_staff(p_community uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.users u join public.user_communities uc on uc.user_id = u.id
    where u.id = auth.uid() and u.active is true and uc.community_id = p_community
      and u.role in ('concierge','community_admin','admin','super_admin')
  );
$$;
create function visitme_feedback.is_member(p_community uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.users u join public.user_communities uc on uc.user_id = u.id
    where u.id = auth.uid() and u.active is true and uc.community_id = p_community
  );
$$;
create function visitme_feedback.owns_unit(p_community uuid, p_unit uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select visitme_feedback.is_member(p_community) and exists (
    select 1 from public.user_departments ud join public.departments d on d.id = ud.department_id
    where ud.user_id = auth.uid() and ud.active is true and ud.community_id = p_community
      and d.community_id = p_community and ud.department_id = p_unit
  );
$$;
revoke all on function visitme_feedback.is_staff(uuid), visitme_feedback.is_member(uuid), visitme_feedback.owns_unit(uuid,uuid) from public;
grant execute on function visitme_feedback.is_staff(uuid), visitme_feedback.is_member(uuid), visitme_feedback.owns_unit(uuid,uuid) to authenticated;

create function visitme_feedback.owns_image(p_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from storage.objects o where o.bucket_id = 'feedback-images'
    and o.name = p_name and o.owner_id = auth.uid()::text);
$$;
create function visitme_feedback.can_cleanup_image(p_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select visitme_feedback.owns_image(p_name) and not exists (
    select 1 from public.feedback f where f.image_url = p_name
  );
$$;
revoke all on function visitme_feedback.owns_image(text), visitme_feedback.can_cleanup_image(text) from public;
grant execute on function visitme_feedback.owns_image(text), visitme_feedback.can_cleanup_image(text) to authenticated;

drop policy if exists "Concierges can view feedbacks from their community" on public.feedback;
drop policy if exists "Residents can view own feedback" on public.feedback;
drop policy if exists "Residents can insert feedback" on public.feedback;
drop policy if exists "Residents can update own pending feedback" on public.feedback;

create policy feedback_select_scoped on public.feedback for select to authenticated
using ((user_id = (select auth.uid()) and visitme_feedback.is_member(community_id)) or visitme_feedback.is_staff(community_id));

create policy feedback_insert_own_unit on public.feedback for insert to authenticated
with check (user_id = (select auth.uid()) and visitme_feedback.owns_unit(community_id, department_id)
  and status = 'pendiente' and resolved_at is null and resolved_by is null and resolution_notes is null
  and char_length(btrim(message)) between 10 and 1000
  and (image_url is null or visitme_feedback.owns_image(image_url)));

create policy feedback_staff_update on public.feedback for update to authenticated
using (visitme_feedback.is_staff(community_id)) with check (visitme_feedback.is_staff(community_id));

-- Clients cannot rewrite the report, impersonate staff or delete an entry.
revoke all on public.feedback from anon;
revoke insert, update, delete, truncate on public.feedback from authenticated;
grant select on public.feedback to authenticated;
grant insert(id, user_id, community_id, department_id, type, message, image_url, category, status) on public.feedback to authenticated;
grant update(status, resolution_notes) on public.feedback to authenticated;

create function visitme_feedback.stamp_resolution()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if old.status = 'resuelto' or (old.status = 'en_revision' and new.status = 'pendiente')
     or (old.status = 'pendiente' and new.status = 'resuelto') then
    raise exception 'Transición de estado no permitida';
  end if;
  if new.status = 'pendiente' then
    if new.resolution_notes is not null then raise exception 'Primero inicia la revisión'; end if;
  elsif new.status = 'resuelto' then
    if char_length(coalesce(btrim(new.resolution_notes), '')) < 3 then
      raise exception 'Debes registrar la respuesta de resolución';
    end if;
    new.resolved_by := auth.uid();
    new.resolved_at := now();
  end if;
  if char_length(coalesce(new.resolution_notes, '')) > 2000 then
    raise exception 'Respuesta demasiado extensa';
  end if;
  return new;
end;
$$;
create trigger feedback_stamp_resolution before update of status, resolution_notes on public.feedback
for each row execute function visitme_feedback.stamp_resolution();

-- Existing legacy RPC: keep single-unit callers working without silently picking a wrong unit.
create or replace function public.insert_feedback(_type text, _message text, _image_url text default null)
returns table(id uuid, user_id uuid, user_name text, user_email text, community_id uuid, community_name text, department_id uuid, type text, message text, image_url text, created_at timestamptz)
language plpgsql security invoker set search_path = ''
as $$
declare
  _uid uuid := auth.uid();
  _community uuid;
  _unit uuid;
  _new_id uuid;
begin
  if (select count(*) from public.user_departments ud where ud.user_id = _uid and ud.active is true) <> 1 then
    raise exception 'Selecciona una unidad en la versión actualizada de Visitme';
  end if;
  select ud.community_id, ud.department_id into _community, _unit
  from public.user_departments ud where ud.user_id = _uid and ud.active is true;
  insert into public.feedback(user_id,community_id,department_id,type,message,image_url)
  values (_uid,_community,_unit,_type,btrim(_message),_image_url)
  returning feedback.id into _new_id;
  return query select f.id,f.user_id,u.name,u.email,f.community_id,c.name,f.department_id,f.type,f.message,f.image_url,f.created_at
  from public.feedback f join public.users u on u.id=f.user_id join public.communities c on c.id=f.community_id
  where f.id=_new_id;
end;
$$;
revoke execute on function public.insert_feedback(text,text,text) from public, anon;
grant execute on function public.insert_feedback(text,text,text) to authenticated;

-- Existing BO function must never bypass the new row policies.
alter view public.view_feedback_detailed set (security_invoker = true);
alter function public.get_feedback_detailed() security invoker;
alter function public.get_feedback_detailed() set search_path = public, pg_temp;
revoke execute on function public.get_feedback_detailed() from public, anon;
grant execute on function public.get_feedback_detailed() to authenticated;

-- Keep old paths, but protect files even against other broad storage policies.
update storage.buckets set public = false where id = 'feedback-images';

create policy feedback_storage_anon_guard on storage.objects as restrictive for all to anon
using (bucket_id <> 'feedback-images') with check (bucket_id <> 'feedback-images');
create policy feedback_storage_read_guard on storage.objects as restrictive for select to authenticated
using (bucket_id <> 'feedback-images' or owner_id = (select auth.uid())::text or exists (
  select 1 from public.feedback f where f.image_url = name
));
create policy feedback_storage_insert_guard on storage.objects as restrictive for insert to authenticated
with check (bucket_id <> 'feedback-images' or owner_id = (select auth.uid())::text);
create policy feedback_storage_update_guard on storage.objects as restrictive for update to authenticated
using (bucket_id <> 'feedback-images') with check (bucket_id <> 'feedback-images');
create policy feedback_storage_delete_guard on storage.objects as restrictive for delete to authenticated
using (bucket_id <> 'feedback-images' or visitme_feedback.can_cleanup_image(name));
create policy feedback_storage_read on storage.objects for select to authenticated
using (bucket_id = 'feedback-images' and (owner_id = (select auth.uid())::text or exists (
  select 1 from public.feedback f where f.image_url = name
)));
create policy feedback_storage_insert on storage.objects for insert to authenticated
with check (bucket_id = 'feedback-images' and owner_id = (select auth.uid())::text);
create policy feedback_storage_cleanup on storage.objects for delete to authenticated
using (bucket_id = 'feedback-images' and visitme_feedback.can_cleanup_image(name));

commit;
