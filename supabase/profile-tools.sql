-- Private storage for profile switch codes and the site owner's issue inbox.
create schema if not exists watchpath_private;
revoke all on schema watchpath_private from public, anon, authenticated;
grant usage on schema watchpath_private to authenticated;
-- Existing locks use six digits. Both PIN writers explicitly set four on replacement.
create table watchpath_private.profile_codes (
 owner_id uuid not null references auth.users(id) on delete cascade,
 slot text not null, code_hash text not null, pin_digits smallint not null default 6 check(pin_digits in (4,6)), failures int not null default 0,
 retry_at timestamptz, primary key(owner_id,slot)
);
create table watchpath_private.problem_reports (
 ticket uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 reporter uuid references auth.users(id) on delete set null,
 ref text not null, title text not null, category text not null,
 episode text not null, details text not null, client text not null,
 status text not null default 'open'
);
create index report_rate on watchpath_private.problem_reports (reporter,created_at);
alter table watchpath_private.profile_codes enable row level security;
alter table watchpath_private.problem_reports enable row level security;
revoke all on all tables in schema watchpath_private from public, anon, authenticated;

create or replace function watchpath_private.tools(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid();
 op text:=payload->>'op';
 slot_id text:=payload->>'slot';
 pin text:=coalesce(payload->>'pin','');
 replacement text:=coalesce(payload->>'replacement','');
 rec watchpath_private.profile_codes%rowtype;
 rid uuid;
begin
 if uid is null or payload is null or octet_length(payload::text)>6000 then raise exception 'Invalid request';end if;
 if op='report' then
  if coalesce(payload->>'ref','') !~ '^([mt][1-9][0-9]{0,9}|path-[a-z0-9-]{1,150})$'
   or coalesce(payload->>'category','') not in ('Missing episode','Wrong information','Playback issue','Filler or recap label','Other')
   or coalesce(payload->>'client','') not in ('web','iphone')
   or length(trim(coalesce(payload->>'title',''))) not between 1 and 500
   or length(coalesce(payload->>'episode',''))>60
   or length(trim(coalesce(payload->>'details',''))) not between 3 and 800 then return '{"status":"invalid"}';end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,12));
  if (select count(*) from watchpath_private.problem_reports where reporter=uid and created_at>now()-interval '1 hour')>=12 then return '{"status":"limit"}';end if;
  insert into watchpath_private.problem_reports(reporter,ref,title,category,episode,details,client)
   values(uid,payload->>'ref',payload->>'title',payload->>'category',coalesce(payload->>'episode',''),trim(payload->>'details'),payload->>'client')
   returning ticket into rid;
  return jsonb_build_object('status','ok','ticket',rid);
 end if;
 if coalesce(slot_id,'') !~ '^(main|[a-f0-9]{12})$' or coalesce(op,'') not in ('enter','set','remove','status') then return '{"status":"invalid"}';end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text||slot_id,14));
 select * into rec from watchpath_private.profile_codes where owner_id=uid and slot=slot_id for update;
 if op='status' then return jsonb_build_object('status','ok','locked',rec.code_hash is not null);end if;
 if rec.code_hash is not null then
  if rec.retry_at>now() then return '{"status":"cooldown"}';end if;
  if pin='' then return '{"status":"required"}';end if;
  if pin !~ '^([0-9]{4}|[0-9]{6})$' or length(pin)<>rec.pin_digits or extensions.crypt(pin,rec.code_hash)<>rec.code_hash then
   update watchpath_private.profile_codes set failures=(failures+1)%5,retry_at=case when failures>=4 then now()+interval '15 minutes' end where owner_id=uid and slot=slot_id;
   return jsonb_build_object('status',case when rec.failures>=4 then 'cooldown' else 'wrong' end);
  end if;
 end if;
 if op='set' then
  if replacement !~ '^[0-9]{4}$' then return '{"status":"invalid"}';end if;
  if rec.code_hash is null and (select count(*) from watchpath_private.profile_codes where owner_id=uid)>=50 then return '{"status":"limit"}';end if;
  insert into watchpath_private.profile_codes(owner_id,slot,code_hash,pin_digits) values(uid,slot_id,extensions.crypt(replacement,extensions.gen_salt('bf',11)),4)
   on conflict (owner_id,slot) do update set code_hash=excluded.code_hash,pin_digits=excluded.pin_digits,failures=0,retry_at=null;
 elsif op='remove' then
  delete from watchpath_private.profile_codes where owner_id=uid and slot=slot_id;
 elsif rec.code_hash is not null then
  update watchpath_private.profile_codes set failures=0,retry_at=null where owner_id=uid and slot=slot_id;
 end if;
 return '{"status":"ok"}';
end $$;
create or replace function public.watchpath_tools(payload jsonb) returns jsonb
language sql security invoker set search_path='' as $$select watchpath_private.tools(payload)$$;
revoke all on function watchpath_private.tools(jsonb),public.watchpath_tools(jsonb) from public,anon;
grant execute on function watchpath_private.tools(jsonb),public.watchpath_tools(jsonb) to authenticated;
