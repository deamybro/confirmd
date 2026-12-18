-- Confirmd initial schema, RLS policies, append-only ledger guards, and private storage bucket.
-- All monetary amounts are stored as integer kobo (bigint).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  business_name text not null default '',
  whatsapp_number text,
  created_at timestamptz not null default now()
);

create table if not exists public.catalog_items (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) > 0),
  price_kobo bigint not null check (price_kobo >= 0),
  created_at timestamptz not null default now()
);

create index if not exists catalog_items_seller_idx
  on public.catalog_items (seller_id, name);

create table if not exists public.deals (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles(id) on delete cascade,
  public_token text not null unique check (char_length(public_token) >= 22),
  buyer_name text not null default '' ,
  status text not null default 'DEAL_CREATED' check (
    status in (
      'DEAL_CREATED',
      'TERMS_CONFIRMED',
      'PAYMENT_REPORTED',
      'PAYMENT_VERIFIED',
      'PAYMENT_NOT_FOUND',
      'PAYMENT_SUSPICIOUS',
      'DISPATCHED',
      'DELIVERED'
    )
  ),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  delivery_fee_kobo bigint not null default 0 check (delivery_fee_kobo >= 0),
  total_kobo bigint not null check (total_kobo >= 0),
  delivery_location text,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists deals_seller_created_idx
  on public.deals (seller_id, created_at desc);

create index if not exists deals_seller_status_idx
  on public.deals (seller_id, status);

create table if not exists public.deal_events (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals(id) on delete cascade,
  seq integer not null check (seq >= 1),
  type text not null check (char_length(btrim(type)) > 0),
  actor text not null check (actor in ('seller', 'buyer', 'system')),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  evidence_path text,
  evidence_hash text,
  prev_hash text not null,
  hash text not null,
  created_at timestamptz not null default now(),
  unique (deal_id, seq)
);

create index if not exists deal_events_deal_seq_idx
  on public.deal_events (deal_id, seq asc);

create table if not exists public.alerts (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles(id) on delete cascade,
  raw_text text not null check (char_length(btrim(raw_text)) > 0),
  parsed jsonb not null default '{}'::jsonb check (jsonb_typeof(parsed) = 'object'),
  used_by_deal_id uuid references public.deals(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists alerts_seller_created_idx
  on public.alerts (seller_id, created_at desc);

create index if not exists alerts_seller_ref_idx
  on public.alerts (seller_id, lower(btrim(parsed->>'reference')))
  where nullif(btrim(parsed->>'reference'), '') is not null;

create table if not exists public.screenshots (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals(id) on delete cascade,
  storage_path text not null,
  file_sha256 text,
  extracted jsonb not null default '{}'::jsonb check (jsonb_typeof(extracted) = 'object'),
  created_at timestamptz not null default now()
);

create index if not exists screenshots_deal_created_idx
  on public.screenshots (deal_id, created_at desc);

create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null unique references public.deals(id) on delete cascade,
  public_token text not null unique check (char_length(public_token) >= 22),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. Triggers (profile bootstrap + append-only event ledger guard)
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, business_name)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data->>'business_name'), ''), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.prevent_deal_events_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'deal_events is append-only; % is not permitted', tg_op
    using errcode = '42501';
end;
$$;

drop trigger if exists deal_events_no_update on public.deal_events;
create trigger deal_events_no_update
  before update on public.deal_events
  for each row execute function public.prevent_deal_events_mutation();

drop trigger if exists deal_events_no_delete on public.deal_events;
create trigger deal_events_no_delete
  before delete on public.deal_events
  for each row execute function public.prevent_deal_events_mutation();

-- ---------------------------------------------------------------------------
-- 3. Explicit Grants + Row Level Security (RLS)
-- Sellers can only access their own rows.
-- Buyers have NO direct table access; public links go through server routes
-- that validate public_token using the service role key.
-- Explicit grants ensure tables work even if "Grant API access to new tables
-- automatically" was left unchecked during project creation.
-- ---------------------------------------------------------------------------

grant usage on schema public to authenticated, service_role;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.catalog_items to authenticated;
grant select, insert, update, delete on public.deals to authenticated;
grant select on public.deal_events to authenticated;
grant select, insert, update on public.alerts to authenticated;
grant select, insert on public.screenshots to authenticated;
grant select, insert on public.receipts to authenticated;

grant all on public.profiles,
  public.catalog_items,
  public.deals,
  public.deal_events,
  public.alerts,
  public.screenshots,
  public.receipts
  to service_role;

alter table public.profiles enable row level security;
alter table public.catalog_items enable row level security;
alter table public.deals enable row level security;
alter table public.deal_events enable row level security;
alter table public.alerts enable row level security;
alter table public.screenshots enable row level security;
alter table public.receipts enable row level security;

-- profiles
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- catalog_items
drop policy if exists "catalog_items_select_own" on public.catalog_items;
create policy "catalog_items_select_own"
  on public.catalog_items for select
  to authenticated
  using (auth.uid() = seller_id);

drop policy if exists "catalog_items_insert_own" on public.catalog_items;
create policy "catalog_items_insert_own"
  on public.catalog_items for insert
  to authenticated
  with check (auth.uid() = seller_id);

drop policy if exists "catalog_items_update_own" on public.catalog_items;
create policy "catalog_items_update_own"
  on public.catalog_items for update
  to authenticated
  using (auth.uid() = seller_id)
  with check (auth.uid() = seller_id);

drop policy if exists "catalog_items_delete_own" on public.catalog_items;
create policy "catalog_items_delete_own"
  on public.catalog_items for delete
  to authenticated
  using (auth.uid() = seller_id);

-- deals
drop policy if exists "deals_select_own" on public.deals;
create policy "deals_select_own"
  on public.deals for select
  to authenticated
  using (auth.uid() = seller_id);

drop policy if exists "deals_insert_own" on public.deals;
create policy "deals_insert_own"
  on public.deals for insert
  to authenticated
  with check (auth.uid() = seller_id);

drop policy if exists "deals_update_own" on public.deals;
create policy "deals_update_own"
  on public.deals for update
  to authenticated
  using (auth.uid() = seller_id)
  with check (auth.uid() = seller_id);

drop policy if exists "deals_delete_own" on public.deals;
create policy "deals_delete_own"
  on public.deals for delete
  to authenticated
  using (auth.uid() = seller_id);

-- deal_events (append-only: SELECT only for sellers; no UPDATE/DELETE policy)
-- Writes go exclusively through the server-side ledger transaction using the service role.
drop policy if exists "deal_events_select_own" on public.deal_events;
create policy "deal_events_select_own"
  on public.deal_events for select
  to authenticated
  using (
    exists (
      select 1 from public.deals d
      where d.id = deal_events.deal_id
        and d.seller_id = auth.uid()
    )
  );

-- alerts
drop policy if exists "alerts_select_own" on public.alerts;
create policy "alerts_select_own"
  on public.alerts for select
  to authenticated
  using (auth.uid() = seller_id);

drop policy if exists "alerts_insert_own" on public.alerts;
create policy "alerts_insert_own"
  on public.alerts for insert
  to authenticated
  with check (
    auth.uid() = seller_id
    and (
      used_by_deal_id is null
      or exists (
        select 1 from public.deals d
        where d.id = alerts.used_by_deal_id
          and d.seller_id = auth.uid()
      )
    )
  );

drop policy if exists "alerts_update_own" on public.alerts;
create policy "alerts_update_own"
  on public.alerts for update
  to authenticated
  using (auth.uid() = seller_id)
  with check (
    auth.uid() = seller_id
    and (
      used_by_deal_id is null
      or exists (
        select 1 from public.deals d
        where d.id = alerts.used_by_deal_id
          and d.seller_id = auth.uid()
      )
    )
  );

-- screenshots
drop policy if exists "screenshots_select_own" on public.screenshots;
create policy "screenshots_select_own"
  on public.screenshots for select
  to authenticated
  using (
    exists (
      select 1 from public.deals d
      where d.id = screenshots.deal_id
        and d.seller_id = auth.uid()
    )
  );

drop policy if exists "screenshots_insert_own" on public.screenshots;
create policy "screenshots_insert_own"
  on public.screenshots for insert
  to authenticated
  with check (
    exists (
      select 1 from public.deals d
      where d.id = screenshots.deal_id
        and d.seller_id = auth.uid()
    )
  );

-- receipts
drop policy if exists "receipts_select_own" on public.receipts;
create policy "receipts_select_own"
  on public.receipts for select
  to authenticated
  using (
    exists (
      select 1 from public.deals d
      where d.id = receipts.deal_id
        and d.seller_id = auth.uid()
    )
  );

drop policy if exists "receipts_insert_own" on public.receipts;
create policy "receipts_insert_own"
  on public.receipts for insert
  to authenticated
  with check (
    exists (
      select 1 from public.deals d
      where d.id = receipts.deal_id
        and d.seller_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- 4. Private Storage Bucket for payment screenshots
-- Objects are stored under "<deal_id>/<uuid>.<ext>".
-- No public/anon access; uploads go through validated server routes (5MB max).
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'payment-screenshots',
  'payment-screenshots',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "payment_screenshots_seller_read" on storage.objects;
create policy "payment_screenshots_seller_read"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'payment-screenshots'
    and exists (
      select 1 from public.deals d
      where d.id::text = split_part(storage.objects.name, '/', 1)
        and d.seller_id = auth.uid()
    )
  );
