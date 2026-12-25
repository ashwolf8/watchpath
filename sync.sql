create table public.watchpath_progress (
 owner uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 data jsonb not null default '{}'::jsonb check (jsonb_typeof(data)='object' and octet_length(data::text)<=2000000)
);
alter table public.watchpath_progress enable row level security;
revoke all on public.watchpath_progress from public, anon, authenticated;
grant select,insert,update on public.watchpath_progress to authenticated;
create policy own_progress on public.watchpath_progress for all to authenticated
 using (owner=(select auth.uid())) with check (owner=(select auth.uid()));

create function public.sync_watchpath(changes jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare result jsonb; delta jsonb;
begin
 if auth.uid() is null or jsonb_typeof(changes) is distinct from 'object' then raise exception 'Invalid request'; end if;
 if changes='{}' then
   select data into result from public.watchpath_progress where owner=auth.uid();
   return coalesce(result,'{}');
 end if;
 insert into public.watchpath_progress(owner) values(auth.uid()) on conflict do nothing;
 select data into result from public.watchpath_progress where owner=auth.uid() for update;
 select jsonb_object_agg(k,v) into delta from jsonb_each(changes) as entry(k,v)
 where k ~ '^[pewrs]:' and length(k)<256 and jsonb_array_length(v)=3
 and jsonb_typeof(v->0)='number' and jsonb_typeof(v->1)='string'
 and jsonb_typeof(v->2) in ('boolean','number','string')
 and (not result ? k or (v->0,v->>1) > (result->k->0,result->k->>1));
 if delta is not null then
  result:=result||delta;
  update public.watchpath_progress set data=result where owner=auth.uid();
 end if;
 return result;
end $$;
revoke all on function public.sync_watchpath(jsonb) from public,anon;
grant execute on function public.sync_watchpath(jsonb) to authenticated;
