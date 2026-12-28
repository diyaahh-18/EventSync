-- Service-only rate counters. Keys are HMACs, never email addresses or IPs.
create table if not exists public.eventsync_limits (
  bucket text primary key,
  started timestamptz not null,
  hits integer not null
);
alter table public.eventsync_limits enable row level security;
revoke all on public.eventsync_limits from public, anon, authenticated;
create index if not exists eventsync_limits_expiry on public.eventsync_limits(started);

create or replace function public.eventsync_guard(buckets jsonb, sid uuid, uid uuid, recovery boolean)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  item record;
  n integer;
  t timestamptz := statement_timestamp();
begin
  if sid is not null or uid is not null or recovery then
    if not exists (
      select 1 from auth.sessions s join auth.users u on u.id=s.user_id
      where s.id=sid and s.user_id=uid and (s.not_after is null or s.not_after>t)
        and (not recovery or (s.created_at > t - interval '15 minutes'
          and u.recovery_sent_at between s.created_at - interval '1 hour' and s.created_at))
    ) then return 401; end if;
  end if;
  if random()<0.02 then
    delete from public.eventsync_limits where started < t - interval '1 hour';
  end if;
  for item in select * from jsonb_to_recordset(buckets) as b(key text, cap int) order by key loop
    insert into public.eventsync_limits as l values (item.key,t,1)
    on conflict(bucket) do update set
      hits=case when l.started<=t-interval '60 seconds' then 1 else l.hits+1 end,
      started=case when l.started<=t-interval '60 seconds' then t else l.started end
    returning hits into n;
    if n>item.cap then return 429; end if;
  end loop;
  return 200;
end;
$$;
revoke all on function public.eventsync_guard(jsonb,uuid,uuid,boolean) from public, anon, authenticated;
grant execute on function public.eventsync_guard(jsonb,uuid,uuid,boolean) to service_role;
