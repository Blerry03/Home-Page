-- Staged after inquiry v10. Older rows keep their original address status.
begin;
alter table public.website_inquiries add column if not exists service_address text
 check(service_address is null or length(btrim(service_address)) between 1 and 300);

-- Keep original idempotency, authorization and matching; address assignment is
-- in the same transaction. The guarded update handles concurrent exact retries.
create or replace function private.hq_ingest_complete_website_inquiry(org uuid,source text,external_id text,first_name text,last_name text,email text,phone text,service_address text,message text,submitted_at text)
returns uuid language plpgsql security definer set search_path='' as $$
declare result_id uuid;address text:=btrim(service_address);
begin
 if nullif(btrim(email),'') is null or nullif(btrim(phone),'') is null then raise exception 'Email and phone are required.'; end if;
 if address is null or length(address) not between 1 and 300 or address ~ '[[:cntrl:]]' then raise exception 'A service address is required.'; end if;
 result_id:=private.hq_ingest_website_inquiry(org,source,external_id,first_name,last_name,email,phone,message,submitted_at);
 update public.website_inquiries q set service_address=address
 where q.id=result_id and q.organization_id=org and (q.service_address is null or q.service_address=address);
 if not found then raise exception 'Submission ID already exists for a different service address.'; end if;
 return result_id;
end;
$$;
revoke all on function private.hq_ingest_complete_website_inquiry(uuid,text,text,text,text,text,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function private.hq_ingest_complete_website_inquiry(uuid,text,text,text,text,text,text,text,text,text) to service_role;

create or replace function public.hq_ingest_complete_website_inquiry(org uuid,source text,external_id text,first_name text,last_name text,email text,phone text,service_address text,message text,submitted_at text)
returns uuid language sql security invoker set search_path='' as $$
 select private.hq_ingest_complete_website_inquiry(org,source,external_id,first_name,last_name,email,phone,service_address,message,submitted_at);
$$;
revoke all on function public.hq_ingest_complete_website_inquiry(uuid,text,text,text,text,text,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.hq_ingest_complete_website_inquiry(uuid,text,text,text,text,text,text,text,text,text) to service_role;
notify pgrst,'reload schema';
commit;
