-- STAGED ONLY: website inquiry inbox, authenticated server-to-server ingestion.
-- Use only after isolated v9 test. Does not send messages, add appointments, charge
-- money or auto-merge/create CRM customers from unverified public form submissions.
begin;
create table public.website_inquiries(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete restrict,
 source text not null check(source in ('duda_contact','website_relay')),
 external_id text not null check(length(external_id) between 1 and 160),
 first_name text not null check(length(btrim(first_name)) between 1 and 100),
 last_name text not null default '' check(length(last_name)<=100),
 email text check(length(email)<=320),
 phone text check(length(phone)<=50),
 message text not null check(length(btrim(message)) between 1 and 5000),
 provider_submitted_at text not null check(length(btrim(provider_submitted_at)) between 1 and 100),
 received_at timestamptz not null default clock_timestamp(),
 payload_hash text not null check(payload_hash ~ '^[a-f0-9]{64}$'),
 match_state text not null check(match_state in ('unmatched','possible_match','ambiguous')),
 suggested_client_id uuid,
 linked_client_id uuid,
 status text not null default 'new' check(status in ('new','reviewed','linked','closed')),
 reviewed_at timestamptz, reviewed_by uuid,
 constraint website_inquiries_provider_key unique(organization_id,source,external_id),
 foreign key(suggested_client_id,organization_id) references public.clients(id,organization_id) on delete set null (suggested_client_id),
 foreign key(linked_client_id,organization_id) references public.clients(id,organization_id) on delete restrict,
 check(email is not null or phone is not null),
 check(status<>'linked' or linked_client_id is not null)
);
create index website_inquiries_org_received on public.website_inquiries(organization_id,received_at desc);
create index website_inquiries_org_status on public.website_inquiries(organization_id,status);
create index website_inquiries_org_linked on public.website_inquiries(organization_id,linked_client_id);
alter table public.website_inquiries enable row level security;
revoke all on public.website_inquiries from public,anon,authenticated,service_role;
grant select on public.website_inquiries to authenticated,service_role;
create policy website_inquiries_admin_read on public.website_inquiries for select to authenticated using(
 exists(select 1 from public.organizations o where o.id=organization_id and (o.owner_id=(select auth.uid()) or public.hq_is_admin(o.id)))
);

create or replace function private.hq_inquiry_phone(value text) returns text
language sql immutable security invoker set search_path='' as $$
 select case when length(d)=11 and left(d,1)='1' then substring(d from 2) else d end
 from (select regexp_replace(coalesce(value,''),'[^0-9]','','g') d) digits;
$$;
revoke all on function private.hq_inquiry_phone(text) from public,anon,authenticated,service_role;

-- Name is never sufficient for an automatic match. An exact normalized email or
-- phone match is only a review suggestion (the public form is not identity proof).
create or replace function private.hq_inquiry_customer_matches(org uuid,email text,phone text)
returns uuid[] language sql stable security invoker set search_path='' as $$
 select coalesce(array_agg(distinct customer_id order by customer_id),'{}'::uuid[])
 from (
  select c.id customer_id from public.clients c
  where c.organization_id=org and length(private.hq_inquiry_phone($3))>=7
    and private.hq_inquiry_phone(c.phone)=private.hq_inquiry_phone($3)
  union
  select c.client_id customer_id from public.contacts c
  where c.organization_id=org and (
   (nullif(lower(btrim($2)),'') is not null and lower(btrim(c.email))=lower(btrim($2)))
   or (length(private.hq_inquiry_phone($3))>=7 and private.hq_inquiry_phone(c.phone)=private.hq_inquiry_phone($3))
  )
 ) matches;
$$;
revoke all on function private.hq_inquiry_customer_matches(uuid,text,text) from public,anon,authenticated,service_role;

create or replace function private.hq_ingest_website_inquiry(org uuid,source text,external_id text,first_name text,last_name text,email text,phone text,message text,submitted_at text)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 name1 text:=btrim(first_name);name2 text:=btrim(coalesce(last_name,''));
 mail text:=nullif(lower(btrim(email)),'');number text:=nullif(btrim(phone),'');
 body text:=btrim(message);submitted text:=btrim(submitted_at);
 provider text:=btrim(external_id);digest text;
 digits text;matches uuid[];existing public.website_inquiries;new_id uuid;
begin
 if org is null or not exists(select 1 from public.organizations o where o.id=org) then raise exception 'Invalid intake workspace.'; end if;
 if source is null or source not in ('duda_contact','website_relay') then raise exception 'Invalid intake source.'; end if;
 if provider is null or length(provider) not between 1 and 160 or provider !~ '^[a-zA-Z0-9._:@-]+$' then raise exception 'Invalid submission ID.'; end if;
 if name1 is null or length(name1) not between 1 and 100 or length(name2)>100 then raise exception 'Invalid contact name.'; end if;
 if mail is not null and (length(mail)>320 or mail !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') then raise exception 'Invalid email.'; end if;
 digits:=private.hq_inquiry_phone(number);
 if number is not null and (length(number)>50 or length(digits) not between 7 and 15 or number !~ '^[+]?[0-9[:space:]().-]+$') then raise exception 'Invalid phone.'; end if;
 if mail is null and number is null then raise exception 'Email or phone required.'; end if;
 if body is null or length(body) not between 1 and 5000 or submitted is null or length(submitted) not between 1 and 100 then raise exception 'Invalid message or submission timestamp.'; end if;
 digest:=encode(sha256(convert_to(jsonb_build_array(name1,name2,mail,number,body,submitted)::text,'UTF8')),'hex');
 matches:=private.hq_inquiry_customer_matches(org,mail,number);
 insert into public.website_inquiries(organization_id,source,external_id,first_name,last_name,email,phone,message,provider_submitted_at,payload_hash,match_state,suggested_client_id)
 values(org,source,provider,name1,name2,mail,number,body,submitted,digest,
  case cardinality(matches) when 0 then 'unmatched' when 1 then 'possible_match' else 'ambiguous' end,
  case when cardinality(matches)=1 then matches[1] else null end)
 on conflict on constraint website_inquiries_provider_key do nothing returning id into new_id;
 if found then return new_id; end if;
 select * into existing from public.website_inquiries q where q.organization_id=org and q.source=$2 and q.external_id=provider;
 if not found or existing.payload_hash<>digest then raise exception 'Submission ID already exists for a different payload.'; end if;
 return existing.id;
end;
$$;
revoke all on function private.hq_ingest_website_inquiry(uuid,text,text,text,text,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function private.hq_ingest_website_inquiry(uuid,text,text,text,text,text,text,text,text) to service_role;
create or replace function public.hq_ingest_website_inquiry(org uuid,source text,external_id text,first_name text,last_name text,email text,phone text,message text,submitted_at text)
returns uuid language sql security invoker set search_path='' as $$
 select private.hq_ingest_website_inquiry(org,source,external_id,first_name,last_name,email,phone,message,submitted_at);
$$;
revoke all on function public.hq_ingest_website_inquiry(uuid,text,text,text,text,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.hq_ingest_website_inquiry(uuid,text,text,text,text,text,text,text,text) to service_role;

create or replace function private.hq_require_inquiry_admin(org uuid)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if (select auth.uid()) is null or not exists(select 1 from public.organizations o where o.id=org and (o.owner_id=(select auth.uid()) or public.hq_is_admin(org))) then
  raise exception 'Not authorized for this workspace.';
 end if;
end;
$$;
revoke all on function private.hq_require_inquiry_admin(uuid) from public,anon,authenticated,service_role;

-- Only an office user's explicit action may link/create a CRM customer.
-- Recheck normalized matches at conversion time; stale suggestions cannot create duplicates.
create or replace function private.hq_link_website_inquiry(org uuid,inquiry_id uuid,client_id uuid default null,create_customer boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare inquiry public.website_inquiries;new_client uuid;display_name text;matches uuid[];
begin
 perform private.hq_require_inquiry_admin(org);
 if create_customer is null or (create_customer and client_id is not null) or (not create_customer and client_id is null) then
  raise exception 'Choose an existing customer or create one, not both.';
 end if;
 -- Serialize all inquiry-to-customer conversions in the organization.
 perform 1 from public.organizations o where o.id=org for update;
 select * into inquiry from public.website_inquiries q where q.organization_id=org and q.id=inquiry_id for update;
 if not found then raise exception 'Inquiry is unavailable.'; end if;
 if inquiry.linked_client_id is not null then
  if create_customer or inquiry.linked_client_id=client_id then return inquiry.linked_client_id; end if;
  raise exception 'This inquiry is already linked to another customer.';
 end if;
 if create_customer then
  matches:=private.hq_inquiry_customer_matches(org,inquiry.email,inquiry.phone);
  if cardinality(matches)>0 then raise exception 'Matching CRM contact exists. Review and link that customer instead.'; end if;
  display_name:=btrim(inquiry.first_name||' '||inquiry.last_name);
  insert into public.clients(organization_id,name,type,phone) values(org,display_name,'residential',inquiry.phone) returning id into new_client;
  insert into public.contacts(organization_id,client_id,name,email,phone,role)
   values(org,new_client,display_name,inquiry.email,inquiry.phone,'primary');
 else
  select c.id into new_client from public.clients c where c.organization_id=org and c.id=client_id;
  if not found then raise exception 'Choose a customer in this workspace.'; end if;
 end if;
 update public.website_inquiries q set linked_client_id=new_client,status='linked',reviewed_at=clock_timestamp(),reviewed_by=(select auth.uid())
 where q.organization_id=org and q.id=inquiry_id;
 return new_client;
end;
$$;
revoke all on function private.hq_link_website_inquiry(uuid,uuid,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function private.hq_link_website_inquiry(uuid,uuid,uuid,boolean) to authenticated;
create or replace function public.hq_link_website_inquiry(org uuid,inquiry_id uuid,client_id uuid default null,create_customer boolean default false)
returns uuid language sql security invoker set search_path='' as $$
 select private.hq_link_website_inquiry(org,inquiry_id,client_id,create_customer);
$$;
revoke all on function public.hq_link_website_inquiry(uuid,uuid,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.hq_link_website_inquiry(uuid,uuid,uuid,boolean) to authenticated;

create or replace function private.hq_set_website_inquiry_status(org uuid,inquiry_id uuid,new_status text)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform private.hq_require_inquiry_admin(org);
 if new_status is null or new_status not in ('new','reviewed','closed') then raise exception 'Invalid inquiry status.'; end if;
 update public.website_inquiries q set status=case when q.linked_client_id is not null and new_status<>'closed' then 'linked' else new_status end,
 reviewed_at=case when new_status='new' and q.linked_client_id is null then null else clock_timestamp() end,
 reviewed_by=case when new_status='new' and q.linked_client_id is null then null else (select auth.uid()) end
 where q.organization_id=org and q.id=inquiry_id;
 if not found then raise exception 'Inquiry is unavailable.'; end if;
end;
$$;
revoke all on function private.hq_set_website_inquiry_status(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function private.hq_set_website_inquiry_status(uuid,uuid,text) to authenticated;
create or replace function public.hq_set_website_inquiry_status(org uuid,inquiry_id uuid,new_status text)
returns void language sql security invoker set search_path='' as $$
 select private.hq_set_website_inquiry_status(org,inquiry_id,new_status);
$$;
revoke all on function public.hq_set_website_inquiry_status(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.hq_set_website_inquiry_status(uuid,uuid,text) to authenticated;

create trigger hq_website_inquiry_audit after insert or update on public.website_inquiries for each row execute function public.hq_log_activity();
commit;
