// Cache only external identifiers, not episode content or user data.
// TVmaze show index, adapted under CC BY-SA 4.0. https://www.tvmaze.com/api
import {writeFileSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import {pathToFileURL} from 'node:url'
export const indexPath='episode-index.json'

export function directory(snapshot,now=Date.now(),minimum=80000){
 if(!snapshot||snapshot.version!==1||!Number.isSafeInteger(snapshot.at)||snapshot.at>now+60000||
   now-snapshot.at>48*3600000||!Array.isArray(snapshot.rows)||snapshot.rows.length<minimum)throw Error('Incomplete or expired TVmaze index')
 const imdb=new Map(),tvdb=new Map(),ids=new Set()
 // A duplicate key must go through the live lookup instead of arbitrarily
 // assigning the first, or last, production that used the same identifier.
 const put=(map,key,row)=>{if(key!=null)map.set(key,map.has(key)?undefined:row)}
 for(const [id,im,tv] of snapshot.rows){
  if(!Number.isSafeInteger(id)||id<=0||ids.has(id))throw Error('Invalid TVmaze ID')
  ids.add(id)
  const row={id,externals:{imdb:im,thetvdb:tv}}
  put(imdb,im,row);put(tvdb,tv,row)
 }
 return show=>{
  const a=imdb.get(show.im),b=tvdb.get(show.tvdb)
  if(imdb.has(show.im)&&!a||tvdb.has(show.tvdb)&&!b||a&&b&&a!==b)return undefined
  return a||b||null
 }
}
async function build(){
 const at=Date.now()
 let next=0,resume=0
 async function request(path){
  for(let attempt=0;attempt<5;attempt++){
   const turn=Math.max(next,Date.now())
   next=turn+600
   await wait(turn-Date.now())
   if(Date.now()<resume){next=Math.max(next,resume);attempt--;continue}
   try{
    const r=await fetch('https://api.tvmaze.com/'+path,{signal:AbortSignal.timeout(30000),headers:{'User-Agent':'WatchPath series index (getwatchpath.com)'}})
    if(r.ok)return await r.json()
    await r.body?.cancel()
    if(r.status===429){
     resume=Date.now()+Math.max(15000,Number(r.headers.get('retry-after'))*1000||0)
    }else if(r.status<500)throw Error(path+' '+r.status)
   }catch(e){if(attempt===4)throw e}
   await wait(2000*(attempt+1))
  }
  throw Error('Failed to download '+path)
 }
 const ids=Object.keys(await request('updates/shows')).map(Number)
 const pages=Math.floor(ids.reduce((a,b)=>Math.max(a,b),0)/250)+1
 if(ids.length<80000||!Number.isSafeInteger(pages)||pages>1500)throw Error('Incomplete TVmaze update index')
 const rows=[]
 let page=0
 await Promise.all(Array.from({length:3},async()=>{
  while(page<pages){
   const n=page++,data=await request('shows?page='+n)
   if(!Array.isArray(data)||!data.length||data.some(s=>Math.floor(s.id/250)!==n))throw Error('Invalid index page '+n)
   for(const {id,externals} of data)rows.push([id,externals?.imdb||null,externals?.thetvdb||null])
   if(n%50===0)console.log('Fetched page',n+1,'of',pages)
  }
 }))
 const snapshot={version:1,at,rows:rows.sort((a,b)=>a[0]-b[0])}
 directory(snapshot)
 const seen=new Set(rows.map(r=>r[0]))
 if(ids.filter(id=>seen.has(id)).length<ids.length*.99)throw Error('Incomplete index, retaining previous cache')
 writeFileSync(indexPath,JSON.stringify(snapshot))
 console.log('Checked',pages,'pages and cached',rows.length,'series identifiers')
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await build()
