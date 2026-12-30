-- Run only in a new throwaway PostgreSQL 15+ database named visitme_feedback_test.
-- psql -X -v ON_ERROR_STOP=1 -d visitme_feedback_test -f scripts/test-complaint-book.sql
\set ON_ERROR_STOP on
select current_database() = 'visitme_feedback_test' as dedicated_test_db \gset
\if :dedicated_test_db
\else
  \echo 'Refusing to run outside visitme_feedback_test'
  \quit 1
\endif

do $$ begin
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
end $$;
create schema auth;
create schema storage;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth,storage to authenticated,anon;
grant execute on function auth.uid() to authenticated,anon;
create table public.users(id uuid primary key,name text,email text,active boolean,role text);
create table public.communities(id uuid primary key,name text);
create table public.departments(id uuid primary key,community_id uuid,number text);
create table public.user_communities(user_id uuid,community_id uuid);
create table public.user_departments(user_id uuid,community_id uuid,department_id uuid,active boolean);
create table public.feedback(
  id uuid primary key default gen_random_uuid(), user_id uuid not null, community_id uuid not null, department_id uuid not null,
  type text not null check(type in ('reclamo','sugerencia')), message text not null,image_url text,
  status text not null default 'pendiente' check(status in ('pendiente','en_revision','resuelto')),
  resolved_by uuid,resolved_at timestamptz,resolution_notes text,created_at timestamptz default now()
);
create table storage.buckets(id text primary key,public boolean);
create table storage.objects(bucket_id text,name text,owner_id text,primary key(bucket_id,name));
insert into storage.buckets values('feedback-images',true),('other',true);
alter table storage.objects enable row level security;
create policy deliberately_broad on storage.objects for all to public using(true) with check(true);
grant all on storage.objects to authenticated,anon;
alter table public.feedback enable row level security;
create policy "Concierges can view feedbacks from their community" on public.feedback for select using(true);
create policy "Residents can view own feedback" on public.feedback for select using(user_id=auth.uid());
create policy "Residents can insert feedback" on public.feedback for insert with check(user_id=auth.uid());
create policy "Residents can update own pending feedback" on public.feedback for update using(user_id=auth.uid());
create view public.view_feedback_detailed as select * from public.feedback;
create function public.get_feedback_detailed() returns setof public.view_feedback_detailed language sql security definer as $$ select * from public.view_feedback_detailed $$;
grant all on public.feedback, public.view_feedback_detailed to authenticated,anon;
grant select on public.users,public.communities,public.departments,public.user_communities,public.user_departments to authenticated;

insert into public.users values
('00000000-0000-0000-0000-000000000001','Owner','a@example.test',true,'resident'),
('00000000-0000-0000-0000-000000000002','Neighbor','b@example.test',true,'resident'),
('00000000-0000-0000-0000-000000000003','Staff','c@example.test',true,'concierge'),
('00000000-0000-0000-0000-000000000004','Other staff','d@example.test',true,'concierge');
insert into public.communities values('10000000-0000-0000-0000-000000000001','A'),('10000000-0000-0000-0000-000000000002','B');
insert into public.departments values('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','101'),
('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','102'),
('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000002','201');
insert into public.user_communities values
('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001'),
('00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001'),
('00000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001'),
('00000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000002');
insert into public.user_departments values
('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',true),
('00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002',true);
insert into storage.objects values('feedback-images','legacy.jpg','00000000-0000-0000-0000-000000000001'),('other','public.jpg',null);
insert into public.feedback(id,user_id,community_id,department_id,type,message,image_url)
values('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','reclamo','Existing private report','legacy.jpg');

\ir ../supabase/migrations/20261230135344_complaint_book_security.sql

do $$ begin
 if (select public from storage.buckets where id='feedback-images') then raise exception 'bucket still public'; end if;
 if exists(select 1 from public.feedback where folio is null or category <> 'otros') then raise exception 'legacy folio/category missing'; end if;
end $$;

set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
do $$ begin
 if exists(select 1 from public.feedback) then raise exception 'neighbor can read complaint'; end if;
 if exists(select 1 from public.get_feedback_detailed()) then raise exception 'neighbor can read legacy RPC'; end if;
 if exists(select 1 from storage.objects where bucket_id='feedback-images') then raise exception 'neighbor can read private image'; end if;
 if not exists(select 1 from storage.objects where bucket_id='other') then raise exception 'unrelated bucket blocked'; end if;
 begin
   insert into public.feedback(user_id,community_id,department_id,type,message) values(auth.uid(),'10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','reclamo','Cannot use another unit');
   raise exception 'wrong unit accepted';
 exception when insufficient_privilege then null; end;
 begin
   insert into public.feedback(user_id,community_id,department_id,type,message,image_url) values(auth.uid(),'10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','reclamo','Cannot attach another photo','legacy.jpg');
   raise exception 'foreign image accepted';
 exception when insufficient_privilege then null; end;
end $$;

set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
insert into storage.objects values('feedback-images','my-new.jpg',auth.uid()::text);
insert into public.feedback(user_id,community_id,department_id,type,message,image_url,category)
values(auth.uid(),'10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','sugerencia','A valid new report','my-new.jpg','aseo');
do $$ declare n int; begin
 if (select count(*) from public.feedback) <> 2 then raise exception 'owner read/insert failed'; end if;
 update public.feedback set status='en_revision'; get diagnostics n=row_count;
 if n<>0 then raise exception 'owner changed status'; end if;
 delete from storage.objects where name='my-new.jpg'; get diagnostics n=row_count;
 if n<>0 then raise exception 'owner deleted linked image'; end if;
end $$;

set request.jwt.claim.sub='00000000-0000-0000-0000-000000000004';
do $$ begin
 if exists(select 1 from public.feedback) then raise exception 'other staff can read complaint'; end if;
end $$;

set request.jwt.claim.sub='00000000-0000-0000-0000-000000000003';
do $$ begin
 if (select count(*) from public.feedback)<>2 then raise exception 'staff cannot read scoped complaints'; end if;
 if not exists(select 1 from storage.objects where name='legacy.jpg') then raise exception 'staff cannot read legacy attachment'; end if;
 begin
   update public.feedback set message='Rewrite report';
   raise exception 'staff rewrote report';
 exception when insufficient_privilege then null; end;
end $$;
update public.feedback set status='en_revision';
update public.feedback set status='resuelto',resolution_notes='Reviewed and resolved.';
do $$ begin
 if exists(select 1 from public.feedback where status<>'resuelto' or resolved_by<>auth.uid() or resolved_at is null) then raise exception 'resolution audit missing'; end if;
end $$;
reset role;
set role anon;
set request.jwt.claim.sub='';
do $$ begin
 if exists(select 1 from storage.objects where bucket_id='feedback-images') then raise exception 'anonymous private read'; end if;
 if not exists(select 1 from storage.objects where bucket_id='other') then raise exception 'unrelated bucket changed'; end if;
end $$;
reset role;
\echo 'Complaint book security assertions passed'
