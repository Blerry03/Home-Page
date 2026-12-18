-- STAGED: apply only to a verified isolated HQ test database, after billing foundation v1.
-- One approved estimate -> one linked draft invoice. No email, charge, or customer notification.
begin;
alter table public.documents add column if not exists source_estimate_id uuid;
alter table public.documents
 add constraint documents_source_estimate_org_fk
 foreign key (source_estimate_id, organization_id)
 references public.documents(id, organization_id);
alter table public.documents add constraint documents_source_estimate_invoice_only
 check (source_estimate_id is null or (kind='invoice' and id<>source_estimate_id));
create unique index documents_single_invoice_per_estimate
 on public.documents(organization_id,source_estimate_id)
 where source_estimate_id is not null;

-- Enforce source integrity even for direct authorized table writes.
create or replace function public.hq_guard_invoice_source()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' and old.source_estimate_id is not null
   and new.source_estimate_id is distinct from old.source_estimate_id then
   raise exception 'The linked estimate cannot be changed.';
 end if;
 if tg_op='UPDATE' and old.source_estimate_id is not null
   and (new.client_id,new.property_id,new.job_id) is distinct from (old.client_id,old.property_id,old.job_id) then
   raise exception 'An invoice linked to an estimate must keep the original customer, property and job.';
 end if;
 if tg_op='UPDATE' and new.source_estimate_id is not distinct from old.source_estimate_id then return new; end if;
 if new.source_estimate_id is not null and not exists (
  select 1 from public.documents e where e.id=new.source_estimate_id
  and e.organization_id=new.organization_id and e.kind='estimate' and e.status='approved'
  and e.client_id=new.client_id and e.property_id is not distinct from new.property_id
  and e.job_id is not distinct from new.job_id
 ) then raise exception 'Invoice source must be an approved estimate for the same customer, property and job.'; end if;
 return new;
end;
$$;
revoke all on function public.hq_guard_invoice_source() from public,anon;
grant execute on function public.hq_guard_invoice_source() to authenticated;
create trigger hq_guard_invoice_source before insert or update on public.documents
for each row execute function public.hq_guard_invoice_source();

create or replace function public.hq_invoice_from_estimate(org uuid, estimate_id uuid)
returns uuid
language plpgsql security invoker set search_path=''
as $$
declare
 source public.documents;
 new_id uuid;
 selected_contact public.contacts;
 lines jsonb;
begin
 if (select auth.uid()) is null or not exists (
    select 1 from public.organizations o
    where o.id=org and (o.owner_id=(select auth.uid()) or public.hq_is_admin(org))
 ) then raise exception 'Not authorized for this workspace.'; end if;
 select * into source from public.documents
 where id=estimate_id and organization_id=org and kind='estimate'
 for update;
 if not found or source.status<>'approved' then
  raise exception 'Only an approved estimate can be converted.';
 end if;
 select id into new_id from public.documents
 where organization_id=org and source_estimate_id=source.id;
 if found then return new_id; end if;
 -- Old releases didn't record the source estimate. Do not duplicate a plausible legacy conversion.
 if exists (select 1 from public.documents d where d.organization_id=org and d.kind='invoice'
   and d.status<>'void' and d.client_id=source.client_id
   and d.property_id is not distinct from source.property_id and d.job_id is not distinct from source.job_id
   and d.title=source.title and d.amount=source.amount
   and d.source_estimate_id is null) then
  raise exception 'A matching invoice already exists. Review it before preparing another invoice.';
 end if;
 select * into selected_contact from public.contacts
 where organization_id=org and client_id=source.client_id and email is not null and btrim(email)<>''
 order by case role when 'billing' then 0 when 'primary' then 1 else 2 end, created_at,id
 limit 1;
 select jsonb_agg(jsonb_build_object(
  'item_name',coalesce(i.item_name,i.description),'description',i.description,'quantity',i.quantity,
  'unit',i.unit,'unit_price',i.unit_price,'tax_rate',i.tax_rate,'discount_type',i.discount_type,
  'discount_value',i.discount_value,'catalog_item_id',i.catalog_item_id,'cost_snapshot',i.cost_snapshot,
  'measurement_snapshot',i.measurement_snapshot
 ) order by i.sort_order,i.created_at,i.id) into lines
 from public.document_items i where i.organization_id=org and i.document_id=source.id;
 if lines is null then raise exception 'This estimate has no saved line items. Prepare an invoice manually after verifying its scope.'; end if;
 new_id:=public.hq_create_billing_draft(org,jsonb_build_object(
  'client_id',source.client_id,'property_id',source.property_id,'job_id',source.job_id,
  'kind','invoice','number','','title',source.title,'status','draft',
  'recipient_contact_id',coalesce(selected_contact.id,source.recipient_contact_id),
  'recipient_email',coalesce(selected_contact.email,source.recipient_email),
  'issue_date',current_date,'purchase_order',source.purchase_order,
  'contract_terms',source.contract_terms,'notes',source.notes
 ),lines);
 update public.documents set source_estimate_id=source.id
 where id=new_id and organization_id=org;
 return new_id;
end;
$$;
revoke all on function public.hq_invoice_from_estimate(uuid,uuid) from public,anon;
grant execute on function public.hq_invoice_from_estimate(uuid,uuid) to authenticated;
commit;
