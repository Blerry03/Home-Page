-- STAGED ONLY: apply after v5 in the verified test project. Never use public URLs.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('hq-property-photos','hq-property-photos',false,10485760,array['image/jpeg','image/png','image/webp']);

create table public.property_photos (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 property_id uuid not null,
 name text not null check(length(btrim(name)) between 1 and 240),
 mime_type text not null check(mime_type in ('image/jpeg','image/png','image/webp')),
 size_bytes integer not null check(size_bytes between 1 and 10485760),
 caption text not null default '' check(length(caption)<=300),
 state text not null default 'pending' check(state in ('pending','ready','archived')),
 created_at timestamptz not null default now(),
 created_by uuid references auth.users(id) on delete set null,
 foreign key(property_id,organization_id) references public.properties(id,organization_id) on delete restrict
);
create index property_photos_lookup on public.property_photos(organization_id,property_id,created_at);
alter table public.property_photos enable row level security;
revoke all on public.property_photos from public,anon,authenticated;
grant select,insert,update on public.property_photos to authenticated;
create policy property_photos_admin on public.property_photos for all to authenticated
 using (exists(select 1 from public.organizations o where o.id=organization_id and (o.owner_id=(select auth.uid()) or public.hq_is_admin(o.id))))
 with check (exists(select 1 from public.organizations o where o.id=organization_id and (o.owner_id=(select auth.uid()) or public.hq_is_admin(o.id))));

-- A matching authorized metadata record must exist before writing any bytes.
-- No public/private-by-link exposure, overwrite, object move or deletion policies.
create policy hq_property_photos_upload on storage.objects for insert to authenticated
 with check(bucket_id='hq-property-photos' and exists(select 1 from public.property_photos f where f.state='pending' and storage.objects.name=f.organization_id::text||'/'||f.property_id::text||'/'||f.id::text));
create policy hq_property_photos_read on storage.objects for select to authenticated
 using(bucket_id='hq-property-photos' and exists(select 1 from public.property_photos f where f.state='ready' and storage.objects.name=f.organization_id::text||'/'||f.property_id::text||'/'||f.id::text));

-- Restrictive policies also prevent unrelated permissive policies from broadening this bucket.
create policy hq_property_photos_upload_guard on storage.objects as restrictive for insert to authenticated
 with check(bucket_id<>'hq-property-photos' or exists(select 1 from public.property_photos f where f.state='pending' and storage.objects.name=f.organization_id::text||'/'||f.property_id::text||'/'||f.id::text));
create policy hq_property_photos_read_guard on storage.objects as restrictive for select to authenticated
 using(bucket_id<>'hq-property-photos' or exists(select 1 from public.property_photos f where f.state='ready' and storage.objects.name=f.organization_id::text||'/'||f.property_id::text||'/'||f.id::text));
create policy hq_property_photos_no_move on storage.objects as restrictive for update to authenticated,anon
 using(bucket_id<>'hq-property-photos') with check(bucket_id<>'hq-property-photos');
create policy hq_property_photos_no_delete on storage.objects as restrictive for delete to authenticated,anon
 using(bucket_id<>'hq-property-photos');

create policy hq_property_photos_anon_read on storage.objects as restrictive for select to anon using(bucket_id<>'hq-property-photos');
create policy hq_property_photos_anon_upload on storage.objects as restrictive for insert to anon with check(bucket_id<>'hq-property-photos');

create function public.hq_guard_property_photo() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.state<>'pending' then raise exception 'Initialize a pending file before upload.';end if;
  new.created_by:=(select auth.uid());new.created_at:=now();
 else
  if (new.id,new.organization_id,new.property_id,new.name,new.mime_type,new.size_bytes,new.created_at,new.created_by) is distinct from (old.id,old.organization_id,old.property_id,old.name,old.mime_type,old.size_bytes,old.created_at,old.created_by) then raise exception 'File identity cannot be changed.';end if;
  if old.state='archived' and new.state<>'archived' then raise exception 'Archived files cannot be reactivated here.';end if;
  if old.state='ready' and new.state='pending' then raise exception 'Ready files cannot be overwritten.';end if;
  if old.state='pending' and new.state='ready' and not exists(select 1 from storage.objects s where s.bucket_id='hq-property-photos' and s.name=new.organization_id::text||'/'||new.property_id::text||'/'||new.id::text) then raise exception 'Uploaded object is missing.';end if;
 end if;
 return new;
end;
$$;
revoke all on function public.hq_guard_property_photo() from public,anon,authenticated;
create trigger hq_guard_property_photo before insert or update on public.property_photos for each row execute function public.hq_guard_property_photo();
create trigger hq_log_activity after insert or update on public.property_photos for each row execute function public.hq_log_activity();
commit;
