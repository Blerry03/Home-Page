-- STAGED: customer conversation records. No SMS provider or customer-facing endpoint.
-- One thread is the pair (workspace, customer). Only existing authorized HQ owners
-- and workspace admins may read/write. Actual provider events require a separately
-- authenticated server integration; no authenticated browser role can claim delivery.
begin;
create table public.customer_messages (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete restrict,
 client_id uuid not null,
 kind text not null check(kind in ('internal_note','outbound_draft','inbound','outbound')),
 body text not null check(length(btrim(body)) between 1 and 4000),
 actor_id uuid default auth.uid(),
 created_at timestamptz not null default clock_timestamp(),
 provider_message_id text,
 foreign key(client_id,organization_id) references public.clients(id,organization_id) on delete restrict,
 check (
  (kind in ('internal_note','outbound_draft') and actor_id is not null and provider_message_id is null)
  or
  (kind in ('inbound','outbound') and provider_message_id is not null and length(btrim(provider_message_id)) between 1 and 250)
 )
);
create index customer_messages_thread_time on public.customer_messages(organization_id,client_id,created_at desc,id desc);
create unique index customer_messages_provider_identity on public.customer_messages(organization_id,provider_message_id) where provider_message_id is not null;
alter table public.customer_messages enable row level security;
revoke all on public.customer_messages from public,anon,authenticated,service_role;
grant select on public.customer_messages to authenticated;
-- A browser may only append immutable internal notes or unsent reply drafts.
-- It cannot set actor, timestamp, id, provider id, or any delivery field.
grant insert (organization_id,client_id,kind,body) on public.customer_messages to authenticated;
-- Reserve verified inbound/provider-accepted records for a future server integration.
-- Service-role credentials must never be exposed to browsers. No external sending is implemented here.
grant select,insert on public.customer_messages to service_role;
create policy customer_messages_read on public.customer_messages for select to authenticated
 using (exists(select 1 from public.organizations o where o.id=organization_id
   and (o.owner_id=(select auth.uid()) or public.hq_is_admin(o.id))));
create policy customer_messages_append_internal on public.customer_messages for insert to authenticated
 with check (actor_id=(select auth.uid()) and kind in ('internal_note','outbound_draft')
  and provider_message_id is null
  and exists(select 1 from public.organizations o where o.id=organization_id
   and (o.owner_id=(select auth.uid()) or public.hq_is_admin(o.id))));
-- hq_activity captures actor/time/record ID, not customer message body.
create trigger hq_log_activity after insert on public.customer_messages for each row execute function public.hq_log_activity();
commit;
