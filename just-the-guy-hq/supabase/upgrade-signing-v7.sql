-- STAGED ONLY: separate estimate-scope acceptance and service-contract signatures.
-- This is an evidence/retention foundation, not a public signing endpoint or a legal template.
-- Never deploy with a service key in the browser. The signature RPC must only be called
-- after the server independently authenticates the intended signer and records verification.
begin;

create table public.estimate_contract_drafts (
 organization_id uuid not null,
 estimate_id uuid not null,
 contract_text text not null check(length(contract_text)<=100000),
 updated_at timestamptz not null default clock_timestamp(),
 updated_by uuid not null,
 primary key(organization_id,estimate_id),
 foreign key(estimate_id,organization_id) references public.documents(id,organization_id) on delete cascade
);
create table public.signing_packets (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete restrict,
 estimate_id uuid not null,
 version integer not null check(version>0),
 recipient_email text not null,
 scope_snapshot jsonb not null,
 scope_hash text not null check(scope_hash=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(scope_snapshot::text,'UTF8')),'hex')),
 contract_snapshot jsonb not null,
 contract_hash text not null check(contract_hash=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(contract_snapshot::text,'UTF8')),'hex')),
 created_at timestamptz not null default clock_timestamp(),
 created_by uuid not null,
 foreign key(estimate_id,organization_id) references public.documents(id,organization_id) on delete restrict,
 unique(organization_id,estimate_id,version),
 unique(id,organization_id),
 check(contract_snapshot->>'scope_hash'=scope_hash)
);
create index signing_packets_estimate_versions on public.signing_packets(organization_id,estimate_id,version desc);
create table public.signing_events (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 packet_id uuid not null,
 kind text not null check(kind in ('scope','contract')),
 snapshot_hash text not null check(snapshot_hash ~ '^[0-9a-f]{64}$'),
 signer_name text not null check(length(btrim(signer_name)) between 2 and 160),
 signer_email text not null,
 consent boolean not null default true check(consent),
 consent_text text not null check(length(btrim(consent_text))>0),
 signed_at timestamptz not null default clock_timestamp(),
 -- ID of independently verified server assertion, never an OTP, token or secret.
 verification_ref text not null check(length(btrim(verification_ref)) between 12 and 200),
 foreign key(packet_id,organization_id) references public.signing_packets(id,organization_id) on delete restrict,
 unique(packet_id,kind),
 unique(organization_id,verification_ref),
 unique(id,organization_id)
);
create index signing_events_org_packet on public.signing_events(organization_id,packet_id);
create table public.signing_audit_events (
 id bigint generated always as identity primary key,
 organization_id uuid not null,
 packet_id uuid not null,
 signing_event_id uuid,
 action text not null check(action in ('packet_prepared','scope_signed','contract_signed')),
 actor_id uuid,
 scope_hash text not null,
 contract_hash text not null,
 occurred_at timestamptz not null default clock_timestamp(),
 foreign key(packet_id,organization_id) references public.signing_packets(id,organization_id) on delete restrict,
 foreign key(signing_event_id,organization_id) references public.signing_events(id,organization_id) on delete restrict,
 unique(packet_id,action),
 check((action='packet_prepared' and actor_id is not null and signing_event_id is null) or
       (action in ('scope_signed','contract_signed') and signing_event_id is not null))
);
create index signing_audit_org_packet on public.signing_audit_events(organization_id,packet_id,occurred_at);

-- Admins may see their own workspace's drafts, packets and evidence. No authenticated
-- client can write packet/audit/signature rows directly, including the workspace owner.
do $$
declare t text;
begin
 foreach t in array array['estimate_contract_drafts','signing_packets','signing_events','signing_audit_events'] loop
  execute pg_catalog.format('alter table public.%I enable row level security',t);
  execute pg_catalog.format('revoke all on public.%I from public, anon, authenticated, service_role',t);
  execute pg_catalog.format('grant select on public.%I to authenticated, service_role',t);
  execute pg_catalog.format('create policy signing_admin_read on public.%I for select to authenticated using
    (exists(select 1 from public.organizations o where o.id=organization_id and (o.owner_id=(select auth.uid()) or public.hq_is_admin(o.id))))',t);
 end loop;
end $$;

create or replace function private.hq_signing_hash(payload jsonb)
returns text language sql immutable strict security invoker set search_path='' as $$
 select pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(payload::text,'UTF8')),'hex');
$$;
revoke all on function private.hq_signing_hash(jsonb) from public,anon,authenticated,service_role;

-- Construct the exact public-facing scope. Never copy internal notes, cost, margin,
-- catalog IDs, measurement snapshots, payment history or secret storage paths.
create or replace function private.hq_signing_scope_snapshot(org uuid,estimate_id uuid,packet_version integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 source public.documents;
 org_name text;
 customer_name text;
 property_address jsonb;
 lines jsonb;
 subtotal numeric;
 discount numeric;
 tax numeric;
 amount numeric;
begin
 select * into source from public.documents d where d.id=estimate_id and d.organization_id=org and d.kind='estimate';
 if not found or source.status not in ('draft','sent','approved') or source.archived_at is not null then
  raise exception 'Choose an active estimate for this workspace.';
 end if;
 if nullif(pg_catalog.btrim(source.recipient_email),'') is null or
    pg_catalog.length(source.recipient_email)>320 or
    source.recipient_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
  raise exception 'Add a valid intended recipient email to the estimate.';
 end if;
 select o.name into org_name from public.organizations o where o.id=org;
 select c.name into customer_name from public.clients c where c.id=source.client_id and c.organization_id=org;
 if not found then raise exception 'Estimate customer is unavailable.'; end if;
 if source.property_id is not null then
  select pg_catalog.jsonb_build_object('address_line1',p.address_line1,'city',p.city,'state',p.state,'postal_code',p.postal_code)
  into property_address from public.properties p where p.id=source.property_id and p.organization_id=org and p.client_id=source.client_id;
  if not found then raise exception 'Estimate service address is unavailable.'; end if;
 end if;
 with amounts as (
   select i.*,pg_catalog.round(i.quantity*i.unit_price,2) as base from public.document_items i
   where i.document_id=source.id and i.organization_id=org
 ), discounts as (
   select a.*,least(a.base,case when a.discount_type='percent' then pg_catalog.round(a.base*a.discount_value/100,2) else a.discount_value end) as discount
   from amounts a
 ), taxes as (
   select d.*,pg_catalog.round((d.base-d.discount)*d.tax_rate/100,2) as tax from discounts d
 )
 select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
   'item_name',coalesce(t.item_name,t.description),'description',t.description,
   'quantity',t.quantity,'unit',t.unit,'unit_price',t.unit_price,
   'discount_type',t.discount_type,'discount_value',t.discount_value,'tax_rate',t.tax_rate,
   'subtotal',t.base,'discount',t.discount,'tax',t.tax,'amount',t.base-t.discount+t.tax
 ) order by t.sort_order,t.created_at,t.id),
 pg_catalog.sum(t.base),pg_catalog.sum(t.discount),pg_catalog.sum(t.tax),pg_catalog.sum(t.base-t.discount+t.tax)
 into lines, subtotal, discount,tax,amount from taxes t;
 if lines is null then raise exception 'Save at least one scope line item on this estimate.'; end if;
 if (source.amount,source.subtotal_amount,source.discount_amount,source.tax_amount)
    is distinct from (amount,subtotal,discount,tax) then
  raise exception 'Estimate pricing totals do not match its saved line items. Review and resave before preparing a signature packet.';
 end if;
 return pg_catalog.jsonb_build_object(
  'schema_version',1,'kind','estimate_scope','version',packet_version,
  'estimate_id',source.id,'number',source.number,'title',source.title,
  'organization_name',org_name,'customer_name',customer_name,'property',property_address,
  'recipient_email',pg_catalog.lower(pg_catalog.btrim(source.recipient_email)),
  'issue_date',source.issue_date,'expiration_date',coalesce(source.expiration_date,source.due_date),
  'purchase_order',source.purchase_order,'scope_terms',coalesce(source.contract_terms,''),
  'subtotal',subtotal,'discount',discount,'tax',tax,'amount',amount,
  'deposit_required',source.deposit_required,'items',lines,
  'consent_text','I have reviewed this estimate and approve its described scope and amount by electronic signature.'
 );
end;
$$;
revoke all on function private.hq_signing_scope_snapshot(uuid,uuid,integer) from public,anon,authenticated,service_role;

create or replace function private.hq_signing_lock_estimate(org uuid,estimate_id uuid)
returns void language plpgsql security invoker set search_path='' as $$
begin
 perform 1 from public.documents d where d.id=estimate_id and d.organization_id=org and d.kind='estimate'
 and d.status in ('draft','sent','approved') and d.archived_at is null for update;
 if not found then raise exception 'Choose an active estimate for this workspace.'; end if;
end;
$$;
revoke all on function private.hq_signing_lock_estimate(uuid,uuid) from public,anon,authenticated,service_role;

create or replace function private.hq_require_signing_admin(org uuid)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if (select auth.uid()) is null or not exists(
  select 1 from public.organizations o where o.id=org and (o.owner_id=(select auth.uid()) or public.hq_is_admin(org))
 ) then raise exception 'Not authorized for this workspace.'; end if;
end;
$$;
revoke all on function private.hq_require_signing_admin(uuid) from public,anon,authenticated,service_role;

create or replace function private.hq_save_contract_draft(org uuid,estimate_id uuid,contract_text text)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform private.hq_require_signing_admin(org);
 perform private.hq_signing_lock_estimate(org,estimate_id);
 if contract_text is null or pg_catalog.length(contract_text)>100000 then raise exception 'Contract text must be 100,000 characters or fewer.'; end if;
 insert into public.estimate_contract_drafts(organization_id,estimate_id,contract_text,updated_at,updated_by)
 values (org,estimate_id,contract_text,pg_catalog.clock_timestamp(),(select auth.uid()))
 on conflict on constraint estimate_contract_drafts_pkey
 do update set contract_text=excluded.contract_text,updated_at=excluded.updated_at,updated_by=excluded.updated_by;
end;
$$;
revoke all on function private.hq_save_contract_draft(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function private.hq_save_contract_draft(uuid,uuid,text) to authenticated;
create or replace function public.hq_save_contract_draft(org uuid,estimate_id uuid,contract_text text)
returns void language sql security invoker set search_path='' as $$
 select private.hq_save_contract_draft(org,estimate_id,contract_text);
$$;
revoke all on function public.hq_save_contract_draft(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.hq_save_contract_draft(uuid,uuid,text) to authenticated;

create or replace function private.hq_prepare_signing_packet(org uuid,estimate_id uuid,contract_text text)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 v_version integer;
 scope jsonb;
 contract jsonb;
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
 insert into public.signing_packets(organization_id,estimate_id,version,recipient_email,scope_snapshot,scope_hash,contract_snapshot,contract_hash,created_by)
 values(org,estimate_id,v_version,scope->>'recipient_email',scope,scope_digest,contract,private.hq_signing_hash(contract),(select auth.uid()))
 returning id into packet_id;
 return packet_id;
end;
$$;
revoke all on function private.hq_prepare_signing_packet(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function private.hq_prepare_signing_packet(uuid,uuid,text) to authenticated;
create or replace function public.hq_prepare_signing_packet(org uuid,estimate_id uuid,contract_text text)
returns uuid language sql security invoker set search_path='' as $$
 select private.hq_prepare_signing_packet(org,estimate_id,contract_text);
$$;
revoke all on function public.hq_prepare_signing_packet(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.hq_prepare_signing_packet(uuid,uuid,text) to authenticated;

-- Snapshots, signatures and audit rows cannot be changed/deleted even accidentally
-- by a maintenance role. Database owner migration/backup governance still matters.
create or replace function private.hq_immutable_signing_record()
returns trigger language plpgsql security invoker set search_path='' as $$
begin raise exception 'Signing packets, signatures and evidence are append-only; prepare a new version instead.'; end;
$$;
revoke all on function private.hq_immutable_signing_record() from public,anon,authenticated,service_role;
create trigger signing_packets_immutable before update or delete on public.signing_packets for each row execute function private.hq_immutable_signing_record();
create trigger signing_events_immutable before update or delete on public.signing_events for each row execute function private.hq_immutable_signing_record();
create trigger signing_audit_immutable before update or delete on public.signing_audit_events for each row execute function private.hq_immutable_signing_record();

create or replace function private.hq_append_signing_audit()
returns trigger language plpgsql security definer set search_path='' as $$
declare pkt public.signing_packets;
begin
 if tg_table_name='signing_packets' then
  insert into public.signing_audit_events(organization_id,packet_id,action,actor_id,scope_hash,contract_hash)
  values(new.organization_id,new.id,'packet_prepared',new.created_by,new.scope_hash,new.contract_hash);
 else
  select * into pkt from public.signing_packets p where p.id=new.packet_id and p.organization_id=new.organization_id;
  insert into public.signing_audit_events(organization_id,packet_id,signing_event_id,action,scope_hash,contract_hash,occurred_at)
  values(new.organization_id,new.packet_id,new.id,new.kind||'_signed',pkt.scope_hash,pkt.contract_hash,new.signed_at);
 end if;
 return new;
end;
$$;
revoke all on function private.hq_append_signing_audit() from public,anon,authenticated,service_role;
create trigger signing_packet_audit after insert on public.signing_packets for each row execute function private.hq_append_signing_audit();
create trigger signing_event_audit after insert on public.signing_events for each row execute function private.hq_append_signing_audit();

-- The service-role caller must independently verify the signer (email OTP or an
-- equally validated recipient session) and issue a unique, durable event proof
-- reference before this RPC. It does not prove identity by itself. The typed name
-- and checkbox are evidence of intent only. Do not expose this RPC to browsers.
create or replace function private.hq_record_signing_event(packet_id uuid,kind text,snapshot_hash text,signer_name text,signer_email text,consent boolean,consent_text text,verification_ref text)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 pkt public.signing_packets;
 scope_event public.signing_events;
 expected_hash text;
 expected_text text;
 signed_id uuid;
begin
 if kind is null or kind not in ('scope','contract') then raise exception 'Choose scope or contract acceptance.'; end if;
 if consent is distinct from true then raise exception 'Explicit affirmative consent is required.'; end if;
 if signer_name is null or pg_catalog.length(pg_catalog.btrim(signer_name)) not between 2 and 160 then
  raise exception 'Enter the full name of the intended signer.';
 end if;
 if verification_ref is null or pg_catalog.length(pg_catalog.btrim(verification_ref)) not between 12 and 200 then
  raise exception 'A verified recipient assertion reference is required.';
 end if;
 select * into pkt from public.signing_packets p where p.id=packet_id;
 if not found then raise exception 'Signing packet is unavailable.'; end if;
 -- Serializes signing with packet version creation and any scope-changing edit.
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
  if not found then raise exception 'The estimate scope must be accepted before the separate contract.'; end if;
  if pg_catalog.lower(pg_catalog.btrim(scope_event.signer_name))<>pg_catalog.lower(pg_catalog.btrim(signer_name)) or scope_event.signer_email<>pkt.recipient_email then
   raise exception 'Contract signer must match the separately recorded scope signer.';
  end if;
  expected_hash:=pkt.contract_hash;expected_text:=pkt.contract_snapshot->>'consent_text';
 end if;
 if snapshot_hash is distinct from expected_hash then raise exception 'The reviewed snapshot hash does not match this signing packet.'; end if;
 if consent_text is distinct from expected_text then raise exception 'The reviewed consent language does not match this signing packet.'; end if;
 insert into public.signing_events(organization_id,packet_id,kind,snapshot_hash,signer_name,signer_email,consent,consent_text,verification_ref)
 values(pkt.organization_id,pkt.id,kind,expected_hash,pg_catalog.btrim(signer_name),pkt.recipient_email,true,expected_text,pg_catalog.btrim(verification_ref))
 returning id into signed_id;
 -- Explicitly no mutation of documents.status, jobs, invoices or payments.
 return signed_id;
end;
$$;
revoke all on function private.hq_record_signing_event(uuid,text,text,text,text,boolean,text,text) from public,anon,authenticated,service_role;
grant usage on schema private to service_role;
grant execute on function private.hq_record_signing_event(uuid,text,text,text,text,boolean,text,text) to service_role;
create or replace function public.hq_record_signing_event(packet_id uuid,kind text,snapshot_hash text,signer_name text,signer_email text,consent boolean,consent_text text,verification_ref text)
returns uuid language sql security invoker set search_path='' as $$
 select private.hq_record_signing_event(packet_id,kind,snapshot_hash,signer_name,signer_email,consent,consent_text,verification_ref);
$$;
revoke all on function public.hq_record_signing_event(uuid,text,text,text,text,boolean,text,text) from public,anon,authenticated,service_role;
grant execute on function public.hq_record_signing_event(uuid,text,text,text,text,boolean,text,text) to service_role;

commit;
