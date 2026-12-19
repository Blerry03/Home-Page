-- Retain all existing records, links and financial history. Existing tenant RLS
-- and the billing integrity trigger still apply to all archive/restore updates.
alter table public.clients add column if not exists archived_at timestamptz;
alter table public.jobs add column if not exists archived_at timestamptz;
alter table public.documents add column if not exists archived_at timestamptz;
