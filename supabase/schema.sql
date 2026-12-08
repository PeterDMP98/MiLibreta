-- ============================================================================
-- MiLibreta — Supabase PostgreSQL Schema, Triggers, RLS Policies & Storage
-- Run this script in the Supabase SQL Editor for your project.
-- ============================================================================

-- 1. Helper trigger function to maintain server_updated_at on every INSERT/UPDATE
-- Used exclusively as the incremental Pull cursor to avoid client clock skew bugs.
create or replace function public.set_server_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.server_updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 2. Table: businesses (one shared ledger per authenticated owner account)
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'MiLibreta',
  created_at timestamptz not null default timezone('utc', now()),
  unique (owner_id)
);

-- 3. Table: debtors
create table if not exists public.debtors (
  id uuid primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  nickname text,
  phone text,
  notes text,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  server_updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index if not exists idx_debtors_business_server_updated
  on public.debtors (business_id, server_updated_at asc);

create index if not exists idx_debtors_business_deleted
  on public.debtors (business_id, deleted_at);

drop trigger if exists trg_debtors_server_updated_at on public.debtors;
create trigger trg_debtors_server_updated_at
before insert or update on public.debtors
for each row execute function public.set_server_updated_at();

-- 4. Table: transactions (amounts stored as positive BIGINT in centésimas = value * 100)
create table if not exists public.transactions (
  id uuid primary key,
  debtor_id uuid not null references public.debtors(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  type text not null check (type in ('debt', 'payment')),
  amount bigint not null check (amount > 0),
  detail text not null,
  photo_remote_path text,
  occurred_at timestamptz not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  server_updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index if not exists idx_transactions_business_server_updated
  on public.transactions (business_id, server_updated_at asc);

create index if not exists idx_transactions_debtor_occurred
  on public.transactions (debtor_id, occurred_at desc);

drop trigger if exists trg_transactions_server_updated_at on public.transactions;
create trigger trg_transactions_server_updated_at
before insert or update on public.transactions
for each row execute function public.set_server_updated_at();

-- ============================================================================
-- 5. Row Level Security (RLS)
-- ============================================================================

alter table public.businesses enable row level security;
alter table public.debtors enable row level security;
alter table public.transactions enable row level security;

-- Helper check: whether a business_id belongs to the authenticated user
create or replace function public.owns_business(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.businesses b
    where b.id = target_business_id
      and b.owner_id = auth.uid()
  );
$$;

-- Businesses policies
drop policy if exists "businesses_select_own" on public.businesses;
create policy "businesses_select_own" on public.businesses
  for select using (owner_id = auth.uid());

drop policy if exists "businesses_insert_own" on public.businesses;
create policy "businesses_insert_own" on public.businesses
  for insert with check (owner_id = auth.uid());

drop policy if exists "businesses_update_own" on public.businesses;
create policy "businesses_update_own" on public.businesses
  for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "businesses_delete_own" on public.businesses;
create policy "businesses_delete_own" on public.businesses
  for delete using (owner_id = auth.uid());

-- Debtors policies
drop policy if exists "debtors_select_own" on public.debtors;
create policy "debtors_select_own" on public.debtors
  for select using (public.owns_business(business_id));

drop policy if exists "debtors_insert_own" on public.debtors;
create policy "debtors_insert_own" on public.debtors
  for insert with check (public.owns_business(business_id));

drop policy if exists "debtors_update_own" on public.debtors;
create policy "debtors_update_own" on public.debtors
  for update using (public.owns_business(business_id))
  with check (public.owns_business(business_id));

drop policy if exists "debtors_delete_own" on public.debtors;
create policy "debtors_delete_own" on public.debtors
  for delete using (public.owns_business(business_id));

-- Transactions policies
drop policy if exists "transactions_select_own" on public.transactions;
create policy "transactions_select_own" on public.transactions
  for select using (public.owns_business(business_id));

drop policy if exists "transactions_insert_own" on public.transactions;
create policy "transactions_insert_own" on public.transactions
  for insert with check (public.owns_business(business_id));

drop policy if exists "transactions_update_own" on public.transactions;
create policy "transactions_update_own" on public.transactions
  for update using (public.owns_business(business_id))
  with check (public.owns_business(business_id));

drop policy if exists "transactions_delete_own" on public.transactions;
create policy "transactions_delete_own" on public.transactions
  for delete using (public.owns_business(business_id));

-- ============================================================================
-- 6. Private Storage Bucket: evidence-photos ({business_id}/{transaction_id}.jpg)
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'evidence-photos',
  'evidence-photos',
  false,
  2097152, -- 2 MB max per compressed evidence photo
  array['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

drop policy if exists "evidence_select_own" on storage.objects;
create policy "evidence_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'evidence-photos'
    and (storage.foldername(name))[1] is not null
    and public.owns_business(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "evidence_insert_own" on storage.objects;
create policy "evidence_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'evidence-photos'
    and (storage.foldername(name))[1] is not null
    and public.owns_business(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "evidence_update_own" on storage.objects;
create policy "evidence_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'evidence-photos'
    and (storage.foldername(name))[1] is not null
    and public.owns_business(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "evidence_delete_own" on storage.objects;
create policy "evidence_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'evidence-photos'
    and (storage.foldername(name))[1] is not null
    and public.owns_business(((storage.foldername(name))[1])::uuid)
  );
