begin;

-- A revision identifies exactly the update the resident has actually seen.
alter table public.feedback
  add column response_revision bigint not null default 0,
  add column resident_read_revision bigint not null default 0,
  add column has_unread_update boolean generated always as (response_revision > resident_read_revision) stored,
  add constraint feedback_read_revision_check check (resident_read_revision >= 0 and resident_read_revision <= response_revision);

-- Existing replies and status changes must also appear as unread on first use.
update public.feedback set response_revision = 1
where status <> 'pendiente' or nullif(btrim(resolution_notes), '') is not null;

create index feedback_unread_owner_idx on public.feedback(user_id, community_id)
where has_unread_update;

create function visitme_feedback.bump_response_revision()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if old.status is distinct from new.status or old.resolution_notes is distinct from new.resolution_notes then
    new.response_revision := old.response_revision + 1;
  end if;
  return new;
end;
$$;

create trigger feedback_bump_response_revision before update of status, resolution_notes on public.feedback
for each row execute function visitme_feedback.bump_response_revision();

-- No direct writes to either revision are granted to authenticated users.
-- Acknowledge only a revision actually rendered, never a newer concurrent response.
create function public.mark_feedback_update_read(p_feedback_id uuid, p_revision bigint)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare changed integer;
begin
  update public.feedback f
  set resident_read_revision = p_revision
  where f.id = p_feedback_id
    and f.user_id = (select auth.uid())
    and visitme_feedback.is_member(f.community_id)
    and p_revision > f.resident_read_revision
    and p_revision <= f.response_revision;
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;

revoke all on function public.mark_feedback_update_read(uuid,bigint) from public, anon;
grant execute on function public.mark_feedback_update_read(uuid,bigint) to authenticated;

notify pgrst, 'reload schema';
commit;
