-- Device-specific subscriptions are accessible only to the notification worker.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create table if not exists public.wp_alert_config (
 id boolean primary key default true check(id),
 dispatch uuid not null default gen_random_uuid(),
 vapid jsonb
);
create table if not exists public.wp_alert_devices (
 id text primary key check(length(id)=64),
 target text not null unique,
 subscription jsonb not null,
 library jsonb not null,
 pending jsonb not null default '[]',
 sent jsonb not null default '{}',
 revision uuid not null default gen_random_uuid(),
 refresh_at bigint not null default 0,
 run_at bigint not null default 0,
 since_ms bigint not null,
 touched bigint not null
);
alter table public.wp_alert_config enable row level security;
alter table public.wp_alert_devices enable row level security;
revoke all on public.wp_alert_config,public.wp_alert_devices from public,anon,authenticated;
grant select,insert,update,delete on public.wp_alert_config,public.wp_alert_devices to service_role;
insert into public.wp_alert_config(id) values(true) on conflict do nothing;
create index if not exists wp_alert_devices_due on public.wp_alert_devices(run_at);
-- pg_net was installed for this feature. The queue contains an internal invocation credential.
revoke all on schema net from public,anon,authenticated;
revoke all on all tables in schema net from public,anon,authenticated;
revoke all on all sequences in schema net from public,anon,authenticated;
revoke execute on all functions in schema net from public,anon,authenticated;
select cron.schedule('watchpath-episode-alerts','*/5 * * * *',$job$
 select net.http_post(
   url:='https://apyhjqyeltqkddwlwyfg.supabase.co/functions/v1/watchpath-alerts',
   headers:=jsonb_build_object('Content-Type','application/json','x-watchpath-dispatch',c.dispatch::text),
   body:='{}'::jsonb,timeout_milliseconds:=75000
 ) from public.wp_alert_config c where exists(
   select 1 from public.wp_alert_devices where run_at <= extract(epoch from now())*1000
 );
$job$);
