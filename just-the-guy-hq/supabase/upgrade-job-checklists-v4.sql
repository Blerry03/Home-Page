-- STAGED: internal job checklists, isolated test DB only.
begin;
create table public.job_checklist_items (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 job_id uuid not null,
 title text not null check(length(btrim(title)) between 1 and 160),
 done boolean not null default false,
 completed_by uuid references auth.users(id) on delete set null,
 completed_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(job_id,organization_id) references public.jobs(id,organization_id) on delete restrict,
 check (done=(completed_at is not null))
);
create index job_checklist_job on public.job_checklist_items(organization_id,job_id,created_at);
create unique index job_checklist_unique_title on public.job_checklist_items(organization_id,job_id,lower(btrim(title)));
alter table public.job_checklist_items enable row level security;
revoke all on public.job_checklist_items from public,anon,authenticated;
grant select,insert,update,delete on public.job_checklist_items to authenticated;
create policy job_checklist_admin on public.job_checklist_items for all to authenticated
 using (exists(select 1 from public.organizations o where o.id=organization_id and (o.owner_id=(select auth.uid()) or public.hq_is_admin(o.id))))
 with check (exists(select 1 from public.organizations o where o.id=organization_id and (o.owner_id=(select auth.uid()) or public.hq_is_admin(o.id))));

create function public.hq_guard_job_checklist() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='DELETE' then
  if old.done then raise exception 'Completed checklist history cannot be deleted. Mark it incomplete first if a correction is needed.'; end if;
  return old;
 end if;
 if tg_op='UPDATE' and (new.id,new.organization_id,new.job_id) is distinct from (old.id,old.organization_id,old.job_id) then
  raise exception 'A checklist item cannot be moved to another work order.';
 end if;
 new.title:=btrim(new.title);
 new.updated_at:=now();
 if new.done then
  if tg_op='INSERT' then new.completed_at:=now();new.completed_by:=(select auth.uid());
  elsif not old.done then new.completed_at:=now();new.completed_by:=(select auth.uid());
  else new.completed_at:=old.completed_at;new.completed_by:=old.completed_by;end if;
 else new.completed_at:=null;new.completed_by:=null; end if;
 return new;
end;
$$;
revoke all on function public.hq_guard_job_checklist() from public,anon;
grant execute on function public.hq_guard_job_checklist() to authenticated;
create trigger hq_guard_job_checklist before insert or update or delete on public.job_checklist_items for each row execute function public.hq_guard_job_checklist();
create trigger hq_log_activity after insert or update or delete on public.job_checklist_items for each row execute function public.hq_log_activity();
commit;
