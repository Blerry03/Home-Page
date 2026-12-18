-- STAGED ONLY. Optional, project-specific special-order acknowledgment.
-- Apply after signing v7 in a verified test workspace. Ordinary estimates keep
-- their two-document signing flow. No waiver, blanket forfeiture, charge or status change.
begin;

alter table public.documents
 add column special_order boolean not null default false,
 add column special_order_details text,
 add column special_order_max_amount numeric(12,2);
alter table public.documents add constraint documents_special_order_check check(
 (not special_order and special_order_details is null and special_order_max_amount is null)
 or (special_order and kind='estimate' and special_order_details is not null
     and pg_catalog.length(pg_catalog.btrim(special_order_details)) between 1 and 10000
     and (special_order_max_amount is null or special_order_max_amount>=0))
);

create or replace function private.hq_guard_special_order_fields()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.special_order and new.status<>'draft' then
   raise exception 'Special-order details must be prepared on a draft estimate.';
  end if;
 elsif (new.special_order,new.special_order_details,new.special_order_max_amount) is distinct from
       (old.special_order,old.special_order_details,old.special_order_max_amount)
 then
  if old.status<>'draft' or new.status<>'draft' then
   raise exception 'Special-order details cannot change on issued estimates; prepare a revised draft.';
  end if;
 end if;
 return new;
end;
$$;
revoke all on function private.hq_guard_special_order_fields() from public,anon,authenticated,service_role;
create trigger hq_guard_special_order_fields before insert or update on public.documents
for each row execute function private.hq_guard_special_order_fields();

create or replace function private.hq_save_special_order(org uuid,estimate_id uuid,special_order boolean,details text,maximum_amount numeric default null)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform private.hq_require_signing_admin(org);
 perform private.hq_signing_lock_estimate(org,estimate_id);
 if special_order is null then raise exception 'Choose whether this estimate has special-order materials.'; end if;
 if special_order and (details is null or pg_catalog.length(pg_catalog.btrim(details)) not between 1 and 10000) then
  raise exception 'Describe the project-specific special-order materials (up to 10,000 characters).';
 end if;
 if special_order and maximum_amount is not null and (maximum_amount<0 or maximum_amount>9999999999.99 or maximum_amount<>pg_catalog.round(maximum_amount,2)) then
  raise exception 'Enter a nonnegative maximum amount with at most two decimal places, or leave it blank.';
 end if;
 update public.documents d
 set special_order=$3,
     special_order_details=case when $3 then pg_catalog.btrim($4) else null end,
     special_order_max_amount=case when $3 then $5 else null end
 where d.id=$2 and d.organization_id=$1 and d.kind='estimate' and d.status='draft';
 if not found then raise exception 'Special-order details can only be edited on a draft estimate.'; end if;
end;
$$;
revoke all on function private.hq_save_special_order(uuid,uuid,boolean,text,numeric) from public,anon,authenticated,service_role;
grant execute on function private.hq_save_special_order(uuid,uuid,boolean,text,numeric) to authenticated;
create or replace function public.hq_save_special_order(org uuid,estimate_id uuid,special_order boolean,details text,maximum_amount numeric default null)
returns void language sql security invoker set search_path='' as $$
 select private.hq_save_special_order(org,estimate_id,special_order,details,maximum_amount);
$$;
revoke all on function public.hq_save_special_order(uuid,uuid,boolean,text,numeric) from public,anon,authenticated,service_role;
grant execute on function public.hq_save_special_order(uuid,uuid,boolean,text,numeric) to authenticated;

-- Run creation and the special-order disclosure in one transaction, so a validation
-- failure leaves neither a partial estimate nor a lost material acknowledgment.
create or replace function public.hq_create_billing_draft_with_special_order(org uuid,header jsonb,lines jsonb,enabled boolean,details text,maximum_amount numeric default null)
returns uuid language plpgsql security invoker set search_path='' as $$
declare draft_id uuid;
begin
 if enabled is null then raise exception 'Choose whether there are special-order materials.'; end if;
 if enabled and header->>'kind' is distinct from 'estimate' then
  raise exception 'Special-order acknowledgment is available only for estimates.';
 end if;
 draft_id:=public.hq_create_billing_draft(org,header,lines);
 if enabled then
  perform public.hq_save_special_order(org,draft_id,true,details,maximum_amount);
 end if;
 return draft_id;
end;
$$;
revoke all on function public.hq_create_billing_draft_with_special_order(uuid,jsonb,jsonb,boolean,text,numeric) from public,anon,authenticated,service_role;
grant execute on function public.hq_create_billing_draft_with_special_order(uuid,jsonb,jsonb,boolean,text,numeric) to authenticated;

alter table public.signing_packets add column special_order_snapshot jsonb, add column special_order_hash text;
alter table public.signing_packets add constraint signing_packets_special_order_binding check(
  (special_order_snapshot is null and special_order_hash is null
    and not(scope_snapshot ? 'special_order') and not(contract_snapshot ? 'special_order_hash'))
  or
  (special_order_snapshot is not null and special_order_hash is not null
    and special_order_hash=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(special_order_snapshot::text,'UTF8')),'hex')
    and (special_order_snapshot->>'scope_hash') is not distinct from scope_hash
    and (contract_snapshot->>'special_order_hash') is not distinct from special_order_hash
    and scope_snapshot ? 'special_order'
    and (special_order_snapshot->'special_order') is not distinct from (scope_snapshot->'special_order'))
);
alter table public.signing_events drop constraint signing_events_kind_check;
alter table public.signing_events add constraint signing_events_kind_check check(kind in ('scope','special_order','contract'));
alter table public.signing_audit_events drop constraint signing_audit_events_action_check;
alter table public.signing_audit_events drop constraint signing_audit_events_check;
alter table public.signing_audit_events add column special_order_hash text;
alter table public.signing_audit_events add constraint signing_audit_events_action_check check(action in ('packet_prepared','scope_signed','special_order_signed','contract_signed'));
alter table public.signing_audit_events add constraint signing_audit_events_proof_check check(
 (action='packet_prepared' and actor_id is not null and signing_event_id is null)
 or (action in ('scope_signed','special_order_signed','contract_signed') and signing_event_id is not null)
);

-- Keep exactly the previous scope payload for ordinary estimates and existing v7
-- packets. A project-specific special order is an explicit version-2 extension.
alter function private.hq_signing_scope_snapshot(uuid,uuid,integer) rename to hq_signing_scope_snapshot_v7;
create or replace function private.hq_signing_scope_snapshot(org uuid,estimate_id uuid,packet_version integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare source public.documents; scope jsonb;
begin
 scope:=private.hq_signing_scope_snapshot_v7(org,estimate_id,packet_version);
 select * into source from public.documents d where d.id=estimate_id and d.organization_id=org and d.kind='estimate';
 if source.special_order then
  scope:=scope||pg_catalog.jsonb_build_object('schema_version',2,'special_order',
   pg_catalog.jsonb_build_object('details',source.special_order_details,'maximum_amount',source.special_order_max_amount));
 end if;
 return scope;
end;
$$;
revoke all on function private.hq_signing_scope_snapshot(uuid,uuid,integer) from public,anon,authenticated,service_role;

create or replace function private.hq_prepare_signing_packet(org uuid,estimate_id uuid,contract_text text)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 v_version integer;
 scope jsonb;
 contract jsonb;
 special_snapshot jsonb;
 special_digest text;
 scope_digest text;
 packet_id uuid;
begin
 perform private.hq_require_signing_admin(org);
 perform private.hq_signing_lock_estimate(org,estimate_id);
 if contract_text is null or pg_catalog.length(pg_catalog.btrim(contract_text))=0 or pg_catalog.length(contract_text)>100000 then
  raise exception 'Provide the separately reviewed service contract text before preparing the packet.';
 end if;
 select coalesce(max(p.version),0)+1 into v_version from public.signing_packets p
  where p.estimate_id=$2 and p.organization_id=org;
 scope:=private.hq_signing_scope_snapshot(org,estimate_id,v_version);
 scope_digest:=private.hq_signing_hash(scope);
 contract:=pg_catalog.jsonb_build_object(
  'schema_version',1,'kind','service_contract','version',v_version,
  'estimate_id',estimate_id,'number',scope->>'number','organization_name',scope->>'organization_name',
  'customer_name',scope->>'customer_name','property',scope->'property',
  'recipient_email',scope->>'recipient_email','scope_hash',scope_digest,
  'contract_text',contract_text,
  'consent_text','I have reviewed this separate service contract and agree to its terms by electronic signature.'
 );
 if scope ? 'special_order' then
  special_snapshot:=pg_catalog.jsonb_build_object(
   'schema_version',1,'kind','special_order','version',v_version,
   'estimate_id',estimate_id,'number',scope->>'number','organization_name',scope->>'organization_name',
   'customer_name',scope->>'customer_name','property',scope->'property','recipient_email',scope->>'recipient_email',
   'scope_hash',scope_digest,'special_order',scope->'special_order',
   'acknowledgment_text','Special-order materials identified above may be custom-made or otherwise nonreturnable for this project. No statutory cancellation right is waived. After any applicable statutory cancellation period or right, if the customer cancels, any legally recoverable material charge is limited to the reasonable, actual, documented project-specific nonrecoverable loss caused by the cancellation, reduced by amounts recovered or reasonably recoverable from returns, resale, reuse, or scrap, and by any applicable disclosed maximum. There is no automatic forfeiture of a deposit or charge for the full estimate. Nothing here limits any nonwaivable rights or permits recovery otherwise prohibited by law.',
   'consent_text','I have reviewed the identified special-order materials and the separate material cancellation acknowledgment, understand that my applicable legal cancellation rights are not waived, and acknowledge it by electronic signature.'
  );
  special_digest:=private.hq_signing_hash(special_snapshot);
  contract:=contract||pg_catalog.jsonb_build_object('schema_version',2,'special_order_hash',special_digest);
 end if;
 insert into public.signing_packets(organization_id,estimate_id,version,recipient_email,scope_snapshot,scope_hash,
  contract_snapshot,contract_hash,special_order_snapshot,special_order_hash,created_by)
 values(org,estimate_id,v_version,scope->>'recipient_email',scope,scope_digest,
  contract,private.hq_signing_hash(contract),special_snapshot,special_digest,(select auth.uid()))
 returning id into packet_id;
 return packet_id;
end;
$$;
revoke all on function private.hq_prepare_signing_packet(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function private.hq_prepare_signing_packet(uuid,uuid,text) to authenticated;

-- Preserve independent evidence of the material acknowledgment alongside scope and contract.
create or replace function private.hq_append_signing_audit()
returns trigger language plpgsql security definer set search_path='' as $$
declare pkt public.signing_packets;
begin
 if tg_table_name='signing_packets' then
  insert into public.signing_audit_events(organization_id,packet_id,action,actor_id,scope_hash,contract_hash,special_order_hash)
  values(new.organization_id,new.id,'packet_prepared',new.created_by,new.scope_hash,new.contract_hash,new.special_order_hash);
 else
  select * into pkt from public.signing_packets p where p.id=new.packet_id and p.organization_id=new.organization_id;
  insert into public.signing_audit_events(organization_id,packet_id,signing_event_id,action,scope_hash,contract_hash,special_order_hash,occurred_at)
  values(new.organization_id,new.packet_id,new.id,new.kind||'_signed',pkt.scope_hash,pkt.contract_hash,pkt.special_order_hash,new.signed_at);
 end if;
 return new;
end;
$$;
revoke all on function private.hq_append_signing_audit() from public,anon,authenticated,service_role;

create or replace function private.hq_record_signing_event(packet_id uuid,kind text,snapshot_hash text,signer_name text,signer_email text,consent boolean,consent_text text,verification_ref text)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 pkt public.signing_packets;
 scope_event public.signing_events;
 special_event public.signing_events;
 expected_hash text;
 expected_text text;
 signed_id uuid;
begin
 if kind is null or kind not in ('scope','special_order','contract') then raise exception 'Choose scope, special-order acknowledgment or contract acceptance.'; end if;
 if consent is distinct from true then raise exception 'Explicit affirmative consent is required.'; end if;
 if signer_name is null or pg_catalog.length(pg_catalog.btrim(signer_name)) not between 2 and 160 then
  raise exception 'Enter the full name of the intended signer.';
 end if;
 if verification_ref is null or pg_catalog.length(pg_catalog.btrim(verification_ref)) not between 12 and 200 then
  raise exception 'A verified recipient assertion reference is required.';
 end if;
 select * into pkt from public.signing_packets p where p.id=packet_id;
 if not found then raise exception 'Signing packet is unavailable.'; end if;
 perform private.hq_signing_lock_estimate(pkt.organization_id,pkt.estimate_id);
 if exists(select 1 from public.signing_packets p where p.organization_id=pkt.organization_id and p.estimate_id=pkt.estimate_id and p.version>pkt.version) then
  raise exception 'This version has been superseded. Review the newest signing packet.';
 end if;
 if private.hq_signing_hash(private.hq_signing_scope_snapshot(pkt.organization_id,pkt.estimate_id,pkt.version))<>pkt.scope_hash then
  raise exception 'The estimate changed. Prepare a new signing packet.';
 end if;
 if signer_email is null or pg_catalog.lower(pg_catalog.btrim(signer_email))<>pkt.recipient_email then
  raise exception 'Verified recipient does not match the signing packet.';
 end if;
 if exists(select 1 from public.signing_events e where e.packet_id=$1 and e.kind=$2) then
  raise exception 'This signature has already been recorded; a duplicate is not allowed.';
 end if;
 if kind='scope' then
  if nullif(pkt.scope_snapshot->>'expiration_date','')::date < (pg_catalog.clock_timestamp() at time zone 'America/Detroit')::date then
   raise exception 'The estimate has expired. Prepare an updated version.';
  end if;
  expected_hash:=pkt.scope_hash;expected_text:=pkt.scope_snapshot->>'consent_text';
 else
  select * into scope_event from public.signing_events e where e.packet_id=pkt.id and e.kind='scope';
  if not found then raise exception 'The estimate scope must be accepted before the separate acknowledgment or contract.'; end if;
  if pg_catalog.lower(pg_catalog.btrim(scope_event.signer_name))<>pg_catalog.lower(pg_catalog.btrim(signer_name)) or scope_event.signer_email<>pkt.recipient_email then
   raise exception 'Signer must match the separately recorded scope signer.';
  end if;
  if kind='special_order' then
   if pkt.special_order_snapshot is null then raise exception 'No special-order material acknowledgment is required for this estimate.'; end if;
   expected_hash:=pkt.special_order_hash;expected_text:=pkt.special_order_snapshot->>'consent_text';
  else
   if pkt.special_order_snapshot is not null then
    select * into special_event from public.signing_events e where e.packet_id=pkt.id and e.kind='special_order';
    if not found then raise exception 'The separate special-order material acknowledgment must be signed before the contract.'; end if;
   end if;
   expected_hash:=pkt.contract_hash;expected_text:=pkt.contract_snapshot->>'consent_text';
  end if;
 end if;
 if snapshot_hash is distinct from expected_hash then raise exception 'The reviewed snapshot hash does not match this signing packet.'; end if;
 if consent_text is distinct from expected_text then raise exception 'The reviewed consent language does not match this signing packet.'; end if;
 insert into public.signing_events(organization_id,packet_id,kind,snapshot_hash,signer_name,signer_email,consent,consent_text,verification_ref)
 values(pkt.organization_id,pkt.id,kind,expected_hash,pg_catalog.btrim(signer_name),pkt.recipient_email,true,expected_text,pg_catalog.btrim(verification_ref))
 returning id into signed_id;
 return signed_id;
end;
$$;
revoke all on function private.hq_record_signing_event(uuid,text,text,text,text,boolean,text,text) from public,anon,authenticated,service_role;
grant execute on function private.hq_record_signing_event(uuid,text,text,text,text,boolean,text,text) to service_role;

commit;
