begin;
create table if not exists public.hq_business_gmail_connections (
 organization_id uuid primary key references public.organizations(id) on delete cascade,
 connected_by uuid references auth.users(id) on delete set null,
 sender_email text not null check (sender_email = 'justtheguyguttersandexterior@gmail.com'),
 refresh_token_ciphertext text not null,
 connected_at timestamptz not null default now()
);
alter table public.hq_business_gmail_connections enable row level security;
revoke all on public.hq_business_gmail_connections from public, anon, authenticated;
grant select, insert, update on public.hq_business_gmail_connections to service_role;
commit;
