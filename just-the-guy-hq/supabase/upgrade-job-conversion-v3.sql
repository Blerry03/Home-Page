-- STAGED: apply only to verified isolated HQ test DB after billing conversion v2.
-- Creates approved, unscheduled internal work orders. Does not send customer email or create calendar appointments.
begin;
alter table public.jobs add column if not exists source_estimate_id uuid;
alter table public.jobs add constraint jobs_source_estimate_org_fk
 foreign key(source_estimate_id,organization_id) references public.documents(id,organization_id);
create unique index jobs_single_work_order_per_estimate on public.jobs(organization_id,source_estimate_id)
 where source_estimate_id is not null;
create or replace function public.hq_guard_job_source()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='DELETE' then
  if old.source_estimate_id is not null then raise exception 'Keep estimate-linked work orders; close them instead.'; end if;
  return old;
 end if;
 if tg_op='UPDATE' and old.source_estimate_id is not null
  and (new.source_estimate_id,new.client_id,new.property_id) is distinct from (old.source_estimate_id,old.client_id,old.property_id)
 then raise exception 'A work order linked to an estimate must keep the original customer and property.'; end if;
 if tg_op='UPDATE' and new.source_estimate_id is not distinct from old.source_estimate_id then return new; end if;
 if new.source_estimate_id is not null and not exists (
  select 1 from public.documents e where e.id=new.source_estimate_id and e.organization_id=new.organization_id
   and e.kind='estimate' and e.status='approved' and e.client_id=new.client_id
   and e.property_id is not distinct from new.property_id
 ) then raise exception 'Source must be an approved estimate for the same customer and property.'; end if;
 return new;
end;
$$;
revoke all on function public.hq_guard_job_source() from public,anon;
grant execute on function public.hq_guard_job_source() to authenticated;
create trigger hq_guard_job_source before insert or update or delete on public.jobs for each row execute function public.hq_guard_job_source();

create or replace function public.hq_job_from_estimate(org uuid,estimate_id uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare source public.documents; new_job uuid;
begin
 if (select auth.uid()) is null or not exists (
  select 1 from public.organizations o where o.id=org and
   (o.owner_id=(select auth.uid()) or public.hq_is_admin(org))
 ) then raise exception 'Not authorized for this workspace.'; end if;
 select * into source from public.documents where id=estimate_id and organization_id=org
  and kind='estimate' for update;
 if not found or source.status<>'approved' then raise exception 'Only an approved estimate can become a work order.'; end if;
 if source.job_id is not null then return source.job_id; end if;
 select id into new_job from public.jobs where organization_id=org and source_estimate_id=source.id;
 if found then return new_job; end if;
 if exists (select 1 from public.jobs j where j.organization_id=org and j.client_id=source.client_id
   and j.property_id is not distinct from source.property_id and j.title=source.title
   and j.status not in ('complete','invoiced','closed') and j.source_estimate_id is null)
 then raise exception 'An open work order already matches this estimate. Review it before creating another.'; end if;
 insert into public.jobs(organization_id,client_id,property_id,title,status,source_estimate_id,notes)
 values(org,source.client_id,source.property_id,source.title,'approved',source.id,source.notes)
 returning id into new_job;
 return new_job;
end;
$$;
revoke all on function public.hq_job_from_estimate(uuid,uuid) from public,anon;
grant execute on function public.hq_job_from_estimate(uuid,uuid) to authenticated;
commit;
