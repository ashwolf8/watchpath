import {PGlite} from '@electric-sql/pglite'
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto'
import fs from 'node:fs'
import assert from 'node:assert/strict'
// Run npm ci and npm test here. All accounts, sessions and PINs exist only in memory.
async function test(old){
const db=new PGlite({extensions:{pgcrypto}})
const uid='22222222-2222-4222-8222-222222222222',sid='11111111-1111-4111-8111-111111111111',sid2='33333333-3333-4333-8333-333333333333'
try{
await db.exec(`create schema auth;create schema extensions;create extension pgcrypto schema extensions;
create role anon;create role authenticated;
create table auth.users(id uuid primary key);
create table auth.sessions(id uuid primary key,user_id uuid);
create function auth.uid()returns uuid language sql as $$ select '${uid}'::uuid $$;
create function auth.jwt()returns jsonb language sql as $$ select jsonb_build_object('session_id',current_setting('app.sid',true)) $$;
grant usage on schema auth to authenticated;
insert into auth.users values('${uid}');insert into auth.sessions values('${sid}','${uid}'),('${sid2}','${uid}');set app.sid='${sid}';`)
const read=f=>fs.readFileSync(new URL('../../'+f,import.meta.url),'utf8').replace(/^\uFEFF/,'')
for(const path of ['sync.sql','supabase/profile-tools.sql','supabase/family.sql'])await db.exec(read(path))
if(old){
 await db.exec(`insert into watchpath_private.profile_codes(owner_id,slot,code_hash)
  values('${uid}','main',extensions.crypt('823459',extensions.gen_salt('bf',11)));
  insert into watchpath_private.family_rules(owner_id,slot,mode) values('${uid}','main','all');`)
}
const slot='abcde1234567'
await db.exec(`set role authenticated; insert into public.watchpath_progress(data) values('{"p:avatar:${slot}":[1,"device","{}"]}');`)
const call=async (o,fn='family')=>(await db.query('select public.watchpath_'+fn+'($1) as response',[JSON.stringify(o)])).rows[0].response
const save={op:'family-save',slot:'main',mode:'all',blocked:[],approved:[],replacement:old?'823459':'0012'}
const info=async slot=>call({op:'family-info',slot})
const access=async (slot,pin)=>call({op:'family-enter',slot,pin})
if(!old){
 assert.notEqual((await call({...save,replacement:'345678'})).status,'ok')
 assert.equal((await call({op:'set',slot,replacement:'234567'},'tools')).status,'invalid')
 assert.equal((await call({op:'set',slot,replacement:'3030'},'tools')).status,'ok')
 assert.equal((await access(slot,'3030')).status,'ok')
 assert.equal((await call({op:'remove',slot,pin:'3030'},'tools')).status,'ok')
}
if(!old)assert.equal((await call(save)).status,'ok')
assert.equal((await access('main','')).pinDigits,old?6:4)
assert.equal((await access('main',save.replacement)).status,'ok')
assert.equal((await info(slot)).mode,'only')
const make={...save,slot,pin:save.replacement,replacement:null}
for(const limits of [{mode:'teen'},{mode:'older'},{blocked:['t2']}])
 assert.equal((await call({...make,...limits})).status,'lock')
assert.equal((await call({...make,ownerViewLock:false})).status,'invalid')
assert.equal((await call({...make,replacement:'121212'})).status,'invalid')
assert.equal((await call({...make,replacement:'1234',pin:'5555'})).status,'wrong')
assert.equal((await info(slot)).mode,'only')
assert.equal((await call(make)).status,'ok')
assert.equal((await access(slot,'')).status,'ok')
assert.equal((await call({op:'family-watch',slot,title:'t2'})).mode,'all')
const fresh={...make,revision:(await info(slot)).revision,replacement:'0123'}
assert.equal((await call(fresh)).status,'ok')
assert.equal((await call(fresh)).status,'conflict')
const current=await info(slot)
assert(current.locked&&current.mode==='all'&&current.pinDigits===4)
assert.equal((await access(slot,'')).pinDigits,4)
const grant=await access(slot,'0123')
assert(grant.ticket)
const play={op:'family-watch',slot,title:'m3',ticket:grant.ticket}
assert.equal((await call(play)).mode,'all')
await db.exec("set app.sid='"+sid2+"'")
assert.equal((await call(play)).status,'required')
assert.equal((await info(slot)).mode,'all')
const remove={...make,revision:current.revision,replacement:''}
assert.equal((await call({...remove,mode:'older'})).status,'lock')
assert.equal((await call({...remove,pin:''})).status,'required')
assert.equal((await call(remove)).status,'ok')
assert.equal((await access(slot,'')).status,'ok')
assert.equal((await call({...make,revision:(await info(slot)).revision,mode:'family'})).status,'ok')
assert.equal((await call(play)).mode,'family')
assert.equal((await info(slot)).locked,false)
const root=await info('main')
assert(root.locked&&root.ownerLocked)
const open={...save,revision:root.revision,pin:save.replacement,replacement:null,ownerViewLock:false}
assert.equal((await call({...open,ownerViewLock:'false'})).status,'invalid')
assert.equal((await call({...open,pin:''})).status,'required')
assert.equal((await call(open)).status,'ok')
const unlocked=await info('main')
assert(unlocked.ownerLocked&&!unlocked.locked)
assert.equal((await call(open)).status,'conflict')
assert.equal((await access('main','')).status,'ok')
assert.equal((await call({op:'family-watch',slot:'main',title:'t2'})).mode,'all')
const edit={...make,revision:(await info(slot)).revision}
assert.equal((await call({...edit,pin:''})).status,'required')
assert.equal((await call({...edit,pin:'9999'})).status,'wrong')
assert.equal((await info(slot)).mode,'family')
assert.equal((await call(edit)).status,'ok')
assert.equal((await call({op:'remove',slot:'main',pin:save.replacement},'tools')).status,'managed')
assert.equal((await call({...open,revision:unlocked.revision,replacement:''})).status,'invalid')
// A PIN change from an older client must preserve the viewing preference.
assert.equal((await call({...save,revision:unlocked.revision,pin:save.replacement,replacement:'0345'})).status,'ok')
assert.equal((await info('main')).locked,false)
const relock={...open,revision:(await info('main')).revision,ownerViewLock:true}
assert.equal((await call(relock)).status,'wrong')
assert.equal((await call({...relock,pin:'0345'})).status,'ok')
assert.equal((await call({op:'family-watch',slot:'main',title:'t2'})).status,'required')
assert.equal((await access('main','')).pinDigits,4)
assert.equal((await access('main','0345')).status,'ok')
for(let i=0;i<5;i++)assert.equal((await access('main','9999')).status,i===4?'cooldown':'wrong')
assert.equal((await access('main','0345')).status,'cooldown')
await db.exec('set role anon')
await assert.rejects(call(play))
console.log(old?'Legacy':'Fresh','PASS: optional viewing locks, required owner authorization, new PIN, restrictions, save, conflict, lock, cross-session access, cooldown, guest rejection')
}finally{await db.close()}
}
await test(false)
await test(true)
