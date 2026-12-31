// Access decisions for signed-in WatchPath sessions. Only a verified user
// token reaches the RPC. The caller cannot supply a rating or a policy.
const cors={'Access-Control-Allow-Origin':'https://getwatchpath.com','Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
const reply=(body:unknown)=>Response.json(body,{headers: cors})
const base=Deno.env.get('SUPABASE_URL')!
const token=(Deno.env.get('TMDB_READ_TOKEN')||'').trim().replace(/^Bearer\s+/i,'')
const cache=new Map<string,{until:number,data:any}>()
async function lookup(path:string){
 const hit=cache.get(path)
 if(hit&&hit.until>Date.now())return hit.data
 const res=await fetch('https://api.themoviedb.org/3/'+path,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(6500)})
 if(!res.ok)throw Error('metadata')
 const data=await res.json()
 if(cache.size>600)cache.clear()
 cache.set(path,{data,until:Date.now()+1800000})
 return data
}
async function resolve(title:string){
 if(/^[mt][1-9]\d{0,8}$/.test(title))return title
 const m=/^(movie|tv)\/(tt\d{5,10})$/.exec(title)
 if(!m)return ''
 const data=await lookup('find/'+m[2]+'?external_source=imdb_id')
 const hits=data[m[1]+'_results']
 if(hits?.length!==1||!Number.isSafeInteger(hits[0].id))return ''
 return (m[1]==='movie'?'m':'t')+hits[0].id
}
async function age(id:string){
 const movie=id[0]==='m'
 const info=await lookup((movie?'movie/':'tv/')+id.slice(1)+(movie?'/release_dates':'/content_ratings'))
 const ratings:Record<string,number>={'G':7,'TV-Y':7,'TV-Y7':7,'TV-G':7,'TV-Y7-FV':7,'PG':13,'TV-PG':13,'PG-13':13,'TV-14':16}
 const us=info.results.filter((r:any)=>r.iso_3166_1==='US')
 const values:string[]=us.flatMap((r:any)=>movie?r.release_dates.map((v:any)=>v.certification):[r.rating]).filter(Boolean)
 return values.length?Math.max(...values.map(v=>Object.hasOwn(ratings,v)?ratings[v]:99)):99
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors})
 const auth=req.headers.get('authorization')||'',key=req.headers.get('apikey')||''
 if(req.method!=='POST'||!auth.startsWith('Bearer ')||!key)return reply({status:'signin'})
 try{
  const input=await req.json()
  const rpc=async (op:string,title='')=>{
   const r=await fetch(base+'/rest/v1/rpc/watchpath_family',{method:'POST',headers:{apikey:key,Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({payload:{op,slot:input.slot,ticket:input.ticket,title}}),redirect:'error',signal:AbortSignal.timeout(5500)})
   if(!r.ok)return {status:r.status===401?'signin':'offline'}
   return await r.json()
  }
  if(input.op==='family-list'){
   const ids=input.ids
   if(!Array.isArray(ids)||ids.length>10||ids.some(id=>typeof id!=='string'||!/^([mt])[1-9]\d{0,8}$/.test(id)))return reply({status:'invalid'})
   const r=await rpc('family-info')
   if(r.status!=='ok')return reply({status:r.status})
   const limits:Record<string,number>={family:7,teen:13,older:16}
   const matches=await Promise.all(ids.map(async id=>{
    if(r.blocked.includes(id))return null
    if(r.mode==='all'||(r.mode==='only'&&r.approved.includes(id)))return id
    return Object.hasOwn(limits,r.mode)&&(await age(id).catch(()=>99))<=limits[r.mode]?id:null
   }))
   return reply({status:'ok',ids:matches.filter(Boolean)})
  }
  if(typeof input.title!=='string'||input.title.length>24)return reply({status:'invalid'})
  if(input.title.includes('/')){
   const info=await rpc('family-info')
   if(info.status!=='ok')return reply({status:info.status})
  }
  const id=await resolve(input.title)
  if(!id)return reply({status:'blocked'})
  const r=await rpc('family-watch',id)
  if(r.status!=='ok')return reply({status:r.status||'offline'})
  const limits:Record<string,number>={family:7,teen:13,older:16}
  const permitted=['only','all'].includes(r.mode)||(Object.hasOwn(limits,r.mode)&&await age(id)<=limits[r.mode])
  return reply({status:permitted?'ok':'blocked',permitted,id})
 }catch{return reply({status:'offline'})}
})
