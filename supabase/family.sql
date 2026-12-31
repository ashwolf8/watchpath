-- Apply after profile-tools.sql and sync.sql. Family policy is never part of a
-- progress backup. A fresh login or a different profile needs a fresh grant.
create table watchpath_private.family_rules (
 owner_id uuid not null references auth.users(id) on delete cascade,
 slot text not null check(slot ~ '^(main|[a-f0-9]{12})$'),
 mode text not null check(mode in ('all','family','teen','older','only')),
 blocked jsonb not null default '[]', approved jsonb not null default '[]',
 -- Only Main uses this flag. Its PIN always protects changes to family rules.
 owner_view_lock boolean not null default true,
 revision uuid not null default gen_random_uuid(),
 primary key(owner_id,slot)
);
create table watchpath_private.view_grants (
 owner_id uuid not null references auth.users(id) on delete cascade,
 login_id uuid not null,
 ticket uuid primary key default gen_random_uuid(),
 slot text not null, expires timestamptz not null default now()+interval '2 hours'
);
create index wp_grants_owner on watchpath_private.view_grants(owner_id,slot);
alter table watchpath_private.family_rules enable row level security;
alter table watchpath_private.view_grants enable row level security;
revoke all on watchpath_private.family_rules,watchpath_private.view_grants from public,anon,authenticated;

-- Keep the original rate-limited verifier internal. Prevent older clients
-- from removing a supervised lock or using the old PIN editor as a shortcut.
alter function watchpath_private.tools(jsonb) rename to check_code;
revoke all on function watchpath_private.check_code(jsonb) from public,anon,authenticated;
create function watchpath_private.tools(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); answer jsonb;
begin
 if uid is null then return '{"status":"signin"}'; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,49));
 if payload->>'op' in ('set','remove') and exists(select from watchpath_private.family_rules where owner_id=uid) then
  return '{"status":"managed"}';
 end if;
 answer:=watchpath_private.check_code(payload);
 if answer->>'status'='ok' and payload->>'op' in ('set','remove') then
  delete from watchpath_private.view_grants where owner_id=uid and slot=payload->>'slot';
 end if;
 return answer;
end $$;
create or replace function public.watchpath_tools(payload jsonb) returns jsonb
language sql security invoker set search_path='' as $$select watchpath_private.tools(payload)$$;

create function watchpath_private.family(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); sid uuid:=(auth.jwt()->>'session_id')::uuid;
 action text:=payload->>'op'; target text:=payload->>'slot';
 item text:=payload->>'title'; choice text:=payload->>'mode';
 secret text:=coalesce(payload->>'pin',''); replacement text:=payload->>'replacement';
 denies jsonb:=payload->'blocked'; allows jsonb:=payload->'approved';
 rule watchpath_private.family_rules%rowtype; check_result jsonb;
 guarded boolean; digits smallint; locked boolean; root_lock boolean; proof uuid; first_setup boolean;
begin
 if uid is null or sid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
   or not exists(select from auth.sessions where id=sid and user_id=uid) then return '{"status":"signin"}';end if;
 if coalesce(target,'') !~ '^(main|[a-f0-9]{12})$' or octet_length(payload::text)>16000 then return '{"status":"invalid"}';end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,49));
 select exists(select from watchpath_private.family_rules where owner_id=uid and slot='main') into guarded;
 select pin_digits into digits from watchpath_private.profile_codes where owner_id=uid and slot=target;
 locked:=digits is not null;
 select exists(select from watchpath_private.profile_codes where owner_id=uid and slot='main') into root_lock;
 select * into rule from watchpath_private.family_rules where owner_id=uid and slot=target;
 if target='main' and rule.owner_view_lock is false then locked:=false;end if;
 if target<>'main' and not exists(select from public.watchpath_progress where owner=uid and data ? ('p:avatar:'||target)) then
  return '{"status":"missing"}';
 end if;
 if rule.mode is null then rule.mode:=case when guarded then 'only' else 'all' end; rule.blocked:='[]'; rule.approved:='[]'; end if;
 if action='family-info' then
  return jsonb_build_object('status','ok','guarded',guarded,'ownerLocked',root_lock,'locked',locked,'pinDigits',digits,
   'mode',rule.mode,'revision',rule.revision,'blocked',rule.blocked,'approved',rule.approved);
 end if;
 if action='family-save' then
  if payload ? 'ownerViewLock' and (target<>'main' or jsonb_typeof(payload->'ownerViewLock') is distinct from 'boolean')
   then return '{"status":"invalid"}';end if;
  if choice is null or choice not in ('family','teen','older','all','only') or
   (target='main' and choice<>'all') or jsonb_typeof(denies) is distinct from 'array' or jsonb_typeof(allows) is distinct from 'array'
   then return '{"status":"invalid"}';end if;
  if jsonb_array_length(denies)+jsonb_array_length(allows)>200 or
    exists(select from jsonb_array_elements_text(denies||allows) x where x is null or x !~ '^[mt][1-9][0-9]{0,8}$')
    or (target='main' and denies<>'[]') or (payload->>'revision') is distinct from rule.revision::text then return '{"status":"conflict"}';end if;
  first_setup:=not guarded and not root_lock;
  if (not root_lock and not first_setup) or (first_setup and (target<>'main' or coalesce(replacement,'') !~ '^[0-9]{4}$')) then return '{"status":"owner"}';end if;
  if replacement is not null and replacement !~ '^[0-9]{4}$' and not (target<>'main' and replacement='') then return '{"status":"invalid"}';end if;
  if not first_setup then
   check_result:=watchpath_private.check_code(jsonb_build_object('op','enter','slot','main','pin',secret));
   if check_result->>'status'<>'ok' then return check_result;end if;
  end if;
  if target<>'main' and (choice in ('teen','older') or (choice='all' and jsonb_array_length(denies)>0))
    and (replacement='' or (replacement is null and not locked)) then return '{"status":"lock"}';end if;
  if replacement is not null then
   if replacement='' then
    delete from watchpath_private.profile_codes where owner_id=uid and slot=target;
   else
    insert into watchpath_private.profile_codes(owner_id,slot,code_hash,pin_digits) values(uid,target,extensions.crypt(replacement,extensions.gen_salt('bf',11)),4)
    on conflict(owner_id,slot) do update set code_hash=excluded.code_hash,pin_digits=excluded.pin_digits,failures=0,retry_at=null;
   end if;
  end if;
  insert into watchpath_private.family_rules(owner_id,slot,mode) values(uid,'main','all') on conflict do nothing;
  insert into watchpath_private.family_rules(owner_id,slot,mode,blocked,approved,owner_view_lock)
    values(uid,target,choice,denies,allows,coalesce((payload->>'ownerViewLock')::boolean,rule.owner_view_lock,true))
    on conflict(owner_id,slot) do update set mode=excluded.mode,blocked=excluded.blocked,approved=excluded.approved,
     owner_view_lock=excluded.owner_view_lock,revision=gen_random_uuid();
  delete from watchpath_private.view_grants where owner_id=uid and (slot=target or not guarded);
  return '{"status":"ok"}';
 end if;
 if action='family-leave' then
  delete from watchpath_private.view_grants where owner_id=uid and login_id=sid and ticket::text=payload->>'ticket';
  return '{"status":"ok"}';
 end if;
 if action not in ('family-watch','family-enter') or action is null then return '{"status":"invalid"}';end if;
 if locked and not exists(select from watchpath_private.view_grants where owner_id=uid and login_id=sid and slot=target and ticket::text=payload->>'ticket' and expires>now()) then
  check_result:=watchpath_private.check_code(jsonb_build_object('op','enter','slot',target,'pin',secret));
  if check_result->>'status'<>'ok' then return check_result||jsonb_build_object('pinDigits',digits);end if;
  delete from watchpath_private.view_grants where owner_id=uid and (expires<=now() or login_id=sid);
  insert into watchpath_private.view_grants(owner_id,login_id,slot) values(uid,sid,target) returning ticket into proof;
 end if;
 if action='family-enter' then delete from watchpath_private.view_grants where owner_id=uid and login_id=sid and slot<>target; return jsonb_build_object('status','ok','ticket',proof);end if;
 if coalesce(item,'') !~ '^[mt][1-9][0-9]{0,8}$' then return '{"status":"invalid"}';end if;
 if rule.blocked ? item or (rule.mode='only' and not rule.approved ? item) then return '{"status":"blocked"}';end if;
 return jsonb_build_object('status','ok','mode',rule.mode,'ticket',proof);
end $$;
create function public.watchpath_family(payload jsonb) returns jsonb
language sql security invoker set search_path='' as $$select watchpath_private.family(payload)$$;
revoke all on function watchpath_private.tools(jsonb),watchpath_private.family(jsonb),public.watchpath_family(jsonb),public.watchpath_tools(jsonb) from public,anon;
grant execute on function watchpath_private.tools(jsonb),watchpath_private.family(jsonb),public.watchpath_family(jsonb),public.watchpath_tools(jsonb) to authenticated;
