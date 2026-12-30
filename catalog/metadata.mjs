// Only the project's public client identifier is used here. TMDB auth is server-side.
const endpoint='https://apyhjqyeltqkddwlwyfg.supabase.co/functions/v1/watchpath-metadata'
const apikey='sb_publishable_S2f52nRIijmElyHEtIivNg_rPWYcDXR'
const cache=new Map(),requests=new Map(),cards=new Map()
const ttl=30*60*1000
// Reuse card details across the browse and detail frames. No searches,
// playback data or account identifiers are written to this cache.
const cardShelf='wp-public-cards:1'
try{
 const saved=JSON.parse(sessionStorage.getItem(cardShelf)||'[]')
 for(const [k,hit] of saved.slice(-90))if(hit.expires>Date.now()&&hit.data?.id===k.slice(2))cards.set(k,hit)
}catch{}
let persist
function rememberCards(){
 clearTimeout(persist)
 persist=setTimeout(()=>{
  try{sessionStorage.setItem(cardShelf,JSON.stringify([...cards].slice(-90)))}catch{}
 },180)
}
export const picture=(path,width='w342')=>/^\/[\w-]+\.(jpg|png|webp)$/.test(path)?'https://image.tmdb.org/t/p/'+width+path:''
export const rating=m=>m?.votes>0&&m.rating>0?'★ '+m.rating.toFixed(1):''
export const runtime=n=>n>0?[n>=60?Math.floor(n/60)+'h':'',n%60?n%60+'m':''].filter(Boolean).join(' '):''
function remember(map,key,data,max){
 if(map.size>=max)map.delete(map.keys().next().value)
 map.set(key,{data,expires:Date.now()+ttl})
}
function cacheLookup(map,key){
 const hit=map.get(key)
 return hit?.expires>Date.now()?hit.data:null
}
export const cardData=(id,lang)=>cacheLookup(cards,lang+id)
export async function metadata(op,args,lang){
 const query=new URLSearchParams({op,...args,lang}).toString()
 const hit=cacheLookup(cache,query)
 if(hit)return hit
 if(requests.has(query))return requests.get(query)
 const shelf='wp-releases:'+query
 if(op==='soon')try{
  const saved=JSON.parse(sessionStorage.getItem(shelf))
  if(saved?.expires>Date.now()&&Array.isArray(saved.data?.items))return saved.data
 }catch{}
 const task=(async()=>{
  const res=await fetch(endpoint+'?'+query,{headers:{apikey},credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)})
  if(!res.ok)throw Error(String(res.status))
  const data=await res.json()
  if(!data||data.error)throw Error('Unavailable')
  if(op!=='cards')remember(cache,query,data,70)
  if(op==='soon'&&Number(args.page)===1)try{
   sessionStorage.setItem(shelf,JSON.stringify({expires:Date.now()+900000,data}))
  }catch{}
  // Compact cast and collection credits have no synopsis or backdrop.
  // Do not replace richer metadata cached from the full record.
  for(const item of data.items||[data]){
   if(['collection','person','similar','related'].includes(op)&&cardData(item.id,lang))continue
   if(/^[mt][1-9]\d{0,8}$/.test(item.id))remember(cards,lang+item.id,item,240)
  }
  if(typeof window!=='undefined'&&(data.items?.length||data.poster))rememberCards()
  return data
 })().finally(()=>requests.delete(query))
 requests.set(query,task)
 return task
}
// Keep the visible titles responsive without queuing lookups for discarded searches.
let nextBatch=0
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
export async function hydrate(rows,lang,active,paint){
 const ids=rows.map(r=>r[0]).filter(id=>!cardData(id,lang))
 for(let i=0;i<ids.length&&active();i+=6){
  const part=ids.slice(i,i+6)
  const start=Math.max(nextBatch,Date.now())
  nextBatch=start+315
  if(start>Date.now())await wait(start-Date.now())
  if(!active())break
  try{
   const data=await metadata('cards',{ids:part.join(',')},lang)
   if(active())for(const item of data.items)paint(item)
  }catch(e){
   if(e.message==='429')await wait(1400)
   if(!['404','429'].includes(e.message))break
  }
 }
}


export function clearScheduleCache(){
 for(const key of cache.keys())if(/^op=(schedule|season)&/.test(key))cache.delete(key)
}
