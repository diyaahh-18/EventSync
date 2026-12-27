-- Apply once in the EventSync Supabase project's SQL Editor.
begin;
create table public.eventsync_boards (
  id text primary key check (id ~ '^[0-9a-f]{8}$'),
  owner uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 50),
  revision integer not null check (revision > 0),
  snapshot jsonb not null check (snapshot->>'id' = id),
  poster text,
  updated_at timestamptz not null default now()
);
create index eventsync_by_owner on public.eventsync_boards(owner,updated_at desc);
alter table public.eventsync_boards enable row level security;
-- Only the server may access MCP snapshots, including for signed-in users.
revoke all on public.eventsync_boards from public, anon, authenticated;
grant select,insert,update on public.eventsync_boards to service_role;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('eventsync-posters','eventsync-posters',false,2097152,array['image/webp']);
commit;
