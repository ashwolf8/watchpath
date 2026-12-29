import {pathIds} from './path-ids.mjs'
import {recentIds,recentSeries,releasedRows} from './recent.mjs'
import webpush from 'npm:web-push@3.6.7'
import {createECDH,randomBytes} from 'node:crypto'
import {library,notices,subscription} from './plan.mjs'

const origin='https://getwatchpath.com'
const env=(k:string)=>Deno.env.get(k)||''
const service=env('SUPABASE_SERVICE_ROLE_KEY')
const published=Object.values(JSON.parse(env('SUPABASE_PUBLISHABLE_KEYS')||'{}'))
const apikey='sb_publishable_S2f52nRIijmElyHEtIivNg_rPWYcDXR'
const metadata=env('SUPABASE_URL')+'/functions/v1/watchpath-metadata?'
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'content-type,apikey','Access-Control-Allow-Methods':'POST, GET, OPTIONS','Cache-Control':'no-store'}
const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:cors})
const minute=60000,hour=60*minute,day=24*hour
async function hash(s:string){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))
 return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('')
}
async function db(route:string,method='GET',data?:any){
 const r=await fetch(env('SUPABASE_URL')+'/rest/v1/wp_alert_'+route,{
  method,headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json',Prefer:'return=representation'},
  body:data?JSON.stringify(data):undefined,redirect:'error',signal:AbortSignal.timeout(8000)})
 if(!r.ok){await r.body?.cancel();throw Error('store '+r.status)}
 return r.json()
}
async function config(){
 const [c]=await db('config?id=eq.true')
 if(!c.vapid){
  await db('config?id=eq.true&vapid=is.null','PATCH',{vapid:webpush.generateVAPIDKeys()})
  return (await db('config?id=eq.true'))[0]
 }
 return c
}
function packet(vapid:any,sub:any,item:any){
 return webpush.generateRequestDetails(sub,JSON.stringify({id:item.id,title:item.title,body:item.body}),{
  TTL:3600,urgency:'normal',vapidDetails:{...vapid,subject:origin+'/'} })
}
// Encrypt a synthetic message in memory to verify runtime/library compatibility. No network delivery.
function check(vapid:any){
 const pair=createECDH('prime256v1')
 const keys={auth:randomBytes(16).toString('base64url'),p256dh:pair.generateKeys().toString('base64url')}
 const p=packet(vapid,{endpoint:'https://fcm.googleapis.com/fcm/send/selftest',keys},{id:'test',title:'Test',body:'Test'})
 return !!p.body?.length
}
const cache=new Map<string,any>()
async function get(key:string){
 const hit=cache.get(key)
 if(hit?.until>Date.now())return hit.data
 const r=await fetch(key==='feed'?origin+'/catalog/premieres.json':key==='recent'?origin+'/catalog/recent.json':metadata+key,{
  headers:key==='feed'?{}:{apikey},redirect:'error',signal:AbortSignal.timeout(10000)})
 if(!r.ok){await r.body?.cancel();throw Error('schedule '+r.status)}
 const data=await r.json()
 if(cache.size>=150)cache.delete(cache.keys().next().value!)
 if(key!=='feed'&&data.episodes)data.episodes=data.episodes.map((r:any)=>r.slice(0,3))
 cache.set(key,{until:Date.now()+20*minute,data})
 return data
}
async function inbox(lib:any){
 const now=Date.now()
 const [feed,index]=await Promise.all([
  get('feed').catch(()=>null),
  get('recent').catch(()=>null)
 ])
 const series:any[]=[],queue:string[]=[]
 const active=new Set<string>()
 for(const [k,, , ,date,at] of feed?.rows||[]){
  const im=feed.shows[k]?.im
  if(im&&pathIds[im]&&(!at||at<=now)&&date>=new Date(now-2*day).toISOString().slice(0,10))active.add(pathIds[im])
 }
 const goodIndex=index?.checked>now-36*hour
 for(const id of recentIds(lib)){
  const cached=goodIndex?index.shows?.[id]:undefined
  if(cached===undefined||active.has(id)||lib.tv.includes(id))queue.push(id)
  else if(cached)series.push(cached)
 }
 let partial=!feed
 async function worker(){
  while(queue.length){
   if(Date.now()-now>34000){partial=true;return}
   const id=queue.shift()!
   try{
    const row=await recentSeries(id,get,now)
    if(row.partial)partial=true
    series.push(row)
   }catch{
    if(index?.shows?.[id])series.push(index.shows[id])
    partial=true
   }
   await new Promise(r=>setTimeout(r,180))
  }
 }
 await Promise.all([worker(),worker(),worker()])
 return {items:releasedRows(series,feed,now),partial}
}
async function plan(lib:any,after:number){
 let partial=false
 const feed=await get('feed').catch(()=>{partial=true;return {rows:[],shows:{}}})
 if(!feed.checked)partial=true
 const queue=lib.tv.concat(lib.movies||[]),series:any[]=[]
 const start=Date.now()
 const dates=new Date(start-day).toISOString().slice(0,10)
 const end=new Date(start+61*day).toISOString().slice(0,10)
 async function worker(){
  while(queue.length){
   if(Date.now()-start>33000){partial=true;return}
   const id=queue.shift()
   try{
    if(id.startsWith('m')){
     const film=await get('op=detail&id='+id+'&lang=en')
     series.push({id,date:film.date,title:film.title})
     await new Promise(r=>setTimeout(r,210))
     continue
    }
    const s=await get('op=schedule&id='+id+'&lang=en')
    const item={...s,id,episodes:[s.next,s.last]}
    series.push(item)
    const seasons=new Set<number>(s.seasons.filter((v:any)=>v[1]>=dates&&v[1]<=end).map((v:any)=>v[0]))
    if(s.next)seasons.add(s.next[3])
    if(!s.next&&s.last&&!['Ended','Canceled'].includes(s.status))seasons.add(s.last[3])
    for(const season of seasons){
     const data=await get('op=season&id='+id+'&season='+season+'&lang=en')
     for(const [n,name,date] of data.episodes)if(date>=dates&&date<=end)item.episodes.push([n,name,date,season])
    }
   }catch{partial=true}
   await new Promise(r=>setTimeout(r,210))
  }
 }
 await Promise.all([worker(),worker()])
 return {items:notices(lib,series,feed,after,start+60*day),partial}
}
async function deliver(c:any,d:any,now:number){
 // Reserve a device before sending. A library change invalidates the old revision.
 const where='devices?id=eq.'+d.id+'&revision=eq.'+d.revision
 const lease=now+4*minute
 if(!(await db(where+'&run_at=lte.'+now,'PATCH',{run_at:lease})).length)return
 const locked=where+'&run_at=eq.'+lease
 if(d.touched<now-90*day){await db(locked,'DELETE');return}
 if(now>=d.refresh_at){
  const result=await plan(d.library,Math.max(d.since_ms,now-hour))
  d.refresh_at=now+(result.partial?20*minute:6*hour)
  const jobs=new Map()
  if(result.partial)for(const item of d.pending)jobs.set(item.id,item)
  for(const item of result.items)jobs.set(item.id,item)
  d.pending=[...jobs.values()]
 }
 const pending=[]
 for(const [id,t] of Object.entries(d.sent))if(Number(t)<now-30*day)delete d.sent[id]
 for(const item of d.pending){
  if(d.sent[item.id]||item.at<=d.since_ms||item.at<=now-hour)continue
  if(item.at>now){pending.push(item);continue}
  if(!(await db(locked+'&select=id')).length)return
  try{
   const sub=subscription(d.subscription)
   const p=packet(c.vapid,sub,item)
   const r=await fetch(sub.endpoint,{method:'POST',headers:p.headers,body:p.body,redirect:'error',signal:AbortSignal.timeout(8000)})
   await r.body?.cancel()
   if([404,410].includes(r.status)){await db(locked,'DELETE');return}
   if(r.ok)d.sent[item.id]=now
   else pending.push(item)
  }catch{pending.push(item)}
 }
 const run_at=pending.reduce((t:number,i:any)=>Math.min(t,Math.max(now+minute,i.at)),d.refresh_at)
 await db(locked,'PATCH',{run_at,refresh_at:d.refresh_at,sent:d.sent,pending})
}
Deno.serve(async req=>{
 const from=req.headers.get('origin')
 if(from&&from!==origin)return reply({},403)
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors})
 try{
  const now=Date.now()
  if(req.method==='POST'&&req.headers.has('x-watchpath-dispatch')){
   const code=req.headers.get('x-watchpath-dispatch')||''
   if(!/^[a-f0-9-]{36}$/.test(code))return reply({},403)
   const [c]=await db('config?id=eq.true&dispatch=eq.'+code+'&expires_ms=gt.'+now,'PATCH',{dispatch:crypto.randomUUID(),expires_ms:0})
   if(!c?.vapid)return reply({},403)
   const due=await db('devices?run_at=lte.'+now+'&order=run_at.asc&limit=6')
   await Promise.all(due.map((d:any)=>deliver(c,d,now)))
   return reply({processed:due.length})
  }
  if(!published.includes(req.headers.get('apikey')||''))return reply({},401)
  if(req.method==='GET'){
   const c=await config()
   if(new URL(req.url).searchParams.has('check'))return reply({ready:check(c.vapid)})
   return reply({key:c.vapid.publicKey})
  }
  if(req.method!=='POST')return reply({},405)
  const text=await req.text()
  if(text.length>24000)return reply({},413)
  const input=JSON.parse(text)
  if(input.action==='inbox')return reply(await inbox(library(input)))
  if(input.action==='plan'){
   const lib=library(input)
   const result=await plan(lib,now)
   return reply({items:result.items.slice(0,60),partial:result.partial})
  }
  if(from!==origin||typeof input.secret!=='string'||!/^([a-f0-9-]{36}){2}$/.test(input.secret))return reply({},403)
  const id=await hash(input.secret)
  const where='devices?id=eq.'+id
  if(input.action==='remove'){await db(where,'DELETE');return reply({ok:true})}
  if(input.action!=='subscribe')return reply({},400)
  const sub=subscription(input.subscription)
  const lib=library(input)
  const c=await config()
  packet(c.vapid,sub,{id:'validation',title:'WatchPath',body:'Episode alerts'})
  const target=await hash(sub.endpoint)
  const [old]=await db(where+'&select=library,target,revision')
  const row={subscription:sub,library:lib,target,touched:now}
  if(!old)await db('devices','POST',{...row,id,since_ms:now})
  else if(old.target!==target||['lead','quiet','movies','muted'].some(k=>String(old.library[k])!==String((lib as any)[k]))||old.library.zone!==lib.zone||String(old.library.tv)!==String(lib.tv)||String(old.library.paths)!==String(lib.paths)){
   await db(where,'PATCH',{...row,pending:[],run_at:0,refresh_at:0,revision:crypto.randomUUID(),since_ms:now})
  }else await db(where,'PATCH',{touched:now})
  return reply({ok:true})
 }catch(e){
  const reason=e instanceof Error?e.message:'error'
  if(['ids','zone','provider','keys'].includes(reason)||e instanceof SyntaxError||e instanceof RangeError)return reply({error:'invalid request'},400)
  console.warn('WatchPath alerts',/^(store|schedule) \d+$/.test(reason)?reason:e?.constructor?.name)
  return reply({error:'unavailable'},503)
 }
})
