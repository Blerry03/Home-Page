-- STAGED ONLY. Apply after v8. Preserve existing document and signature disclosures.
begin;
alter table public.documents add column show_measurements boolean not null default true;
alter table public.documents alter column show_measurements set default false;

-- All new draft fields are persisted atomically with validated customer/line items.
create or replace function public.hq_create_billing_draft_with_display(org uuid,header jsonb,lines jsonb,show_measurements boolean,enabled boolean,details text,maximum_amount numeric default null)
returns uuid language plpgsql security invoker set search_path='' as $$
declare draft_id uuid;
begin
 if show_measurements is null then raise exception 'Choose customer document display.'; end if;
 draft_id:=public.hq_create_billing_draft_with_special_order(org,header,lines,enabled,details,maximum_amount);
 update public.documents d set show_measurements=$4 where d.id=draft_id and d.organization_id=$1 and d.status='draft';
 if not found then raise exception 'Cannot save the customer document display.'; end if;
 return draft_id;
end;
$$;
revoke all on function public.hq_create_billing_draft_with_display(uuid,jsonb,jsonb,boolean,boolean,text,numeric) from public,anon,authenticated,service_role;
grant execute on function public.hq_create_billing_draft_with_display(uuid,jsonb,jsonb,boolean,boolean,text,numeric) to authenticated;

-- Lock disclosure as soon as issued or paid. New invoice inherits estimate preference.
create or replace function private.hq_document_display_guard()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.kind='invoice' and old.source_estimate_id is null and new.source_estimate_id is not null and old.status='draft' then
  select d.show_measurements into new.show_measurements from public.documents d where d.id=new.source_estimate_id and d.organization_id=new.organization_id and d.kind='estimate';
  if not found then raise exception 'Source estimate unavailable.'; end if;
 end if;
 if new.show_measurements is distinct from old.show_measurements and
    (old.status<>'draft' or new.status<>'draft' or exists(select 1 from public.document_payments p where p.organization_id=old.organization_id and p.document_id=old.id)) then
  raise exception 'Customer display is locked on issued or paid documents.';
 end if;
 return new;
end;
$$;
revoke all on function private.hq_document_display_guard() from public,anon,authenticated,service_role;
create trigger hq_document_display_guard before update on public.documents
for each row execute function private.hq_document_display_guard();

-- Keep historical hashes intact. New hidden-price packets retain the private
-- original scope digest for stale-record detection without exposing quantities.
alter function private.hq_signing_scope_snapshot(uuid,uuid,integer) rename to hq_signing_scope_snapshot_v8;
create or replace function private.hq_signing_scope_snapshot(org uuid,estimate_id uuid,packet_version integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare scope jsonb; show_values boolean; hidden_items jsonb;
begin
 scope:=private.hq_signing_scope_snapshot_v8(org,estimate_id,packet_version);
 select d.show_measurements into show_values from public.documents d where d.id=estimate_id and d.organization_id=org;
 if not show_values then
  select jsonb_agg(elem - array['quantity','unit','unit_price','discount_type','discount_value','tax_rate'] order by ord)
    into hidden_items from jsonb_array_elements(scope->'items') with ordinality as t(elem,ord);
  scope:=scope||jsonb_build_object('show_measurements',false,'source_scope_hash',private.hq_signing_hash(scope),'items',hidden_items);
 end if;
 return scope;
end;
$$;
revoke all on function private.hq_signing_scope_snapshot(uuid,uuid,integer) from public,anon,authenticated,service_role;
commit;
