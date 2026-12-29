import {pathIds} from './path-ids.mjs'
const day=86400000
const date=t=>new Date(t).toISOString().slice(0,10)
export function recentIds(lib){
 return [...new Set([...lib.tv,...lib.paths.map(im=>pathIds[im]).filter(Boolean)])]
}
// Use the last aired episode as the upper bound for day-only listings. Never
// convert a date-only reminder into a release just because 9 AM has passed.
export async function recentSeries(id,get,now){
 const show=await get('op=schedule&id='+id+'&lang=en')
 if(show.id!==id)throw Error('Mismatched show')
 const {title,last,next,seasons,poster,im,tvdb}=show
 const start=date(now-31*day),end=date(now+2*day)
 const result={id,title,poster,im,tvdb,episodes:[]}
 if(!last||last[2]<start){
  if(!next||next[2]>end)return result
 }
 const wanted=new Set()
 if(last&&last[2]>=start)wanted.add(last[3])
 if(next&&next[2]<=end)wanted.add(next[3])
 const regular=seasons.filter(v=>v[0]>0&&v[1]&&v[1]<=end).sort((a,b)=>b[0]-a[0])
 for(const [s,first] of regular){
  wanted.add(s)
  if(first<start)break
 }
 const episodes=new Map()
 function add(e){
  if(!e)return
  const [n,name,d,s]=e
  if(!(n>0&&s>0&&d>=start&&d<=end))return
  const confirmed=!!(last&&(s<last[3]||s===last[3]&&n<=last[0]))
  episodes.set(s+'-'+n,[s,n,name,d,confirmed])
 }
 add(last);add(next)
 for(const s of wanted){
  try{
   const detail=await get('op=season&id='+id+'&season='+s+'&lang=en')
   for(const [n,name,d] of detail.episodes)add([n,name,d,s])
  }catch{result.partial=true}
 }
 result.episodes=[...episodes.values()]
 return result
}
export function releasedRows(series,feed,now){
 const times=new Map(),seen=new Map()
 for(const [key,s,n,,d,at] of feed?.rows||[]){
  if(!Number.isSafeInteger(at)||!feed.shows[key])continue
  const {im,tvdb}=feed.shows[key]
  for(const alias of [im,tvdb,im&&pathIds[im]])if(alias)times.set(alias+'-'+s+'-'+n,{at,d})
 }
 const today=date(now),start=date(now-29*day)
 for(const item of series){
  const {id,title,poster,im,tvdb}=item
  for(const [s,n,name,d,confirmed] of item.episodes){
   const suffix='-'+s+'-'+n,key=id+suffix
   const exact=times.get(id+suffix)||times.get(im+suffix)||times.get(tvdb+suffix)
   const time=exact&&Math.abs(Date.parse(exact.d)-Date.parse(d))<=day?exact.at:null
   if(time?time>now||time<now-30*day:!confirmed||d<start||d>today)continue
   seen.set(key,{id,s,n,title,poster,name,day:d,time,key})
  }
 }
 return [...seen.values()].sort((a,b)=>(b.time||Date.parse(b.day))-(a.time||Date.parse(a.day))||b.n-a.n||a.title.localeCompare(b.title))
}
