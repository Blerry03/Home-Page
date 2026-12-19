-- Staged only. No outbound sends or carrier changes are enabled by this migration.
begin;
create table public.customer_sms_attempts(
 organization_id uuid not null references public.organizations(id) on delete restrict,
 request_id uuid not null,
 client_id uuid not null,
 actor_id uuid not null references auth.users(id) on delete restrict,
 recipient text not null check(recipient ~ '^[+]1[0-9]{10}$'),
 created_at timestamptz not null default clock_timestamp(),
 primary key(organization_id,request_id),
 foreign key(client_id,organization_id) references public.clients(id,organization_id) on delete restrict
);
create table public.customer_sms_opt_outs(
 organization_id uuid not null references public.organizations(id) on delete restrict,
 phone text not null check(phone ~ '^[+]1[0-9]{10}$'),
 opted_out_at timestamptz not null default clock_timestamp(),
 primary key(organization_id,phone)
);
alter table public.customer_sms_attempts enable row level security;
alter table public.customer_sms_opt_outs enable row level security;
revoke all on public.customer_sms_attempts,public.customer_sms_opt_outs from public,anon,authenticated,service_role;
grant select,insert on public.customer_sms_attempts to service_role;
grant select,insert on public.customer_sms_opt_outs to service_role;
-- Only match the exact primary number of a single customer in this workspace.
create or replace function public.hq_sms_customer_match(org uuid,digits text)
returns uuid language sql stable security invoker set search_path='' as $$
 select case when count(*)=1 then (array_agg(c.id))[1] else null end
 from public.clients c
 where c.organization_id=org and length(digits)=10 and case
  when length(regexp_replace(coalesce(c.phone,''),'[^0-9]','','g'))=11 and left(regexp_replace(c.phone,'[^0-9]','','g'),1)='1'
   then substr(regexp_replace(c.phone,'[^0-9]','','g'),2)
  else regexp_replace(coalesce(c.phone,''),'[^0-9]','','g')
 end=digits;
$$;
revoke all on function public.hq_sms_customer_match(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.hq_sms_customer_match(uuid,text) to service_role;
grant select (id,organization_id,phone) on public.clients to service_role;
notify pgrst,'reload schema';
commit;
