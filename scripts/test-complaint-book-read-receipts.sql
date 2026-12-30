-- Only run against a new throwaway database, as enforced by the included fixture.
\ir test-complaint-book.sql
\ir ../supabase/migrations/20261230160000_complaint_book_read_receipts.sql

do $$ begin
  if (select count(*) from public.feedback where has_unread_update and response_revision=1) <> 2
    then raise exception 'previous responses were not backfilled'; end if;
end $$;

set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
do $$ begin
  if public.mark_feedback_update_read('30000000-0000-0000-0000-000000000001',1)
    then raise exception 'neighbor acknowledged complaint'; end if;
end $$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000003';
do $$ begin
  if public.mark_feedback_update_read('30000000-0000-0000-0000-000000000001',1)
    then raise exception 'staff acknowledged resident complaint'; end if;
  begin
    update public.feedback set resident_read_revision=1;
    raise exception 'staff wrote read revision directly';
  exception when insufficient_privilege then null; end;
end $$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
do $$ begin
  if public.mark_feedback_update_read('30000000-0000-0000-0000-000000000001',2)
    then raise exception 'future revision acknowledged'; end if;
  if not public.mark_feedback_update_read('30000000-0000-0000-0000-000000000001',1)
    then raise exception 'owner acknowledgment failed'; end if;
  if exists(select 1 from public.feedback where id='30000000-0000-0000-0000-000000000001' and has_unread_update)
    then raise exception 'read marker did not clear'; end if;
  if public.mark_feedback_update_read('30000000-0000-0000-0000-000000000001',1)
    then raise exception 'duplicate acknowledgement changed row'; end if;
end $$;
insert into public.feedback(id,user_id,community_id,department_id,type,message)
values('30000000-0000-0000-0000-000000000002',auth.uid(),'10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','reclamo','Another test report');
do $$ begin
  if exists(select 1 from public.feedback where id='30000000-0000-0000-0000-000000000002' and has_unread_update)
    then raise exception 'new complaint is unread before any response'; end if;
end $$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000003';
update public.feedback set status='en_revision', resolution_notes='First reply' where id='30000000-0000-0000-0000-000000000002';
update public.feedback set resolution_notes='First reply' where id='30000000-0000-0000-0000-000000000002';
update public.feedback set resolution_notes='Newer reply' where id='30000000-0000-0000-0000-000000000002';
do $$ begin
  if not exists(select 1 from public.feedback where id='30000000-0000-0000-0000-000000000002' and response_revision=2 and has_unread_update)
    then raise exception 'change detection or noop handling failed'; end if;
end $$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
do $$ begin
  if not public.mark_feedback_update_read('30000000-0000-0000-0000-000000000002',1)
    then raise exception 'older displayed revision was not recorded'; end if;
  if not exists(select 1 from public.feedback where id='30000000-0000-0000-0000-000000000002' and has_unread_update)
    then raise exception 'old acknowledgement hid a newer reply'; end if;
  if not public.mark_feedback_update_read('30000000-0000-0000-0000-000000000002',2)
    then raise exception 'new revision acknowledgment failed'; end if;
  if exists(select 1 from public.feedback where id='30000000-0000-0000-0000-000000000002' and has_unread_update)
    then raise exception 'new revision remained unread'; end if;
end $$;
reset role;
set role anon;
do $$ begin
  if has_function_privilege(current_user,'public.mark_feedback_update_read(uuid,bigint)','execute')
    then raise exception 'anon can execute read RPC'; end if;
end $$;
reset role;
\echo 'Complaint book read receipt assertions passed'
