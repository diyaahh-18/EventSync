-- Live projections are committed with the private snapshot in one row update.
alter table public.eventsync_boards
  add column if not exists live_hash text,
  add column if not exists live_details jsonb,
  add column if not exists archived boolean not null default false;
create unique index if not exists eventsync_live_lookup on public.eventsync_boards(live_hash) where live_hash is not null;

create table if not exists public.eventsync_demos (
  owner text not null check (owner ~ '^[0-9a-f]{64}$'),
  slot text not null check (slot in ('pulse','tech') or slot ~ '^[0-9a-f]{8}$'),
  id text not null check (id ~ '^[0-9a-f]{8}$'),
  revision integer not null check (revision > 0),
  snapshot jsonb not null check (snapshot->>'id' = id),
  expires_at timestamptz not null,
  live_hash text unique,
  live_details jsonb,
  primary key (owner, slot)
);
create index if not exists eventsync_demo_expiry on public.eventsync_demos(expires_at);
alter table public.eventsync_demos enable row level security;
revoke all on public.eventsync_demos from public, anon, authenticated;
grant select,insert,update,delete on public.eventsync_demos to service_role;
