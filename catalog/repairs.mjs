import {archiveGuides} from './archive-guides.mjs'
import {reviewedDates} from './reviewed-dates.mjs'
// Positive additions only. A live episode or an explicit future date wins
// over an older guide. Never create episodes from a reported total.
export const dayOK=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
export const num=n=>Number.isSafeInteger(n)&&n>0&&n<100000
export function validFix(f,now=Date.now()){
 if(!f||!Number.isSafeInteger(f.at)||f.at>now+300000||now-f.at>100*86400000||!Array.isArray(f.parts))return false
 if(f.maze!=null&&!(Number.isSafeInteger(f.maze)&&f.maze>0&&f.maze<10000000))return false
 const seen=new Set(),today=new Date(now).toISOString().slice(0,10)
 return f.parts.length>0&&f.parts.length<=1000&&f.parts.every(p=>{
  if(!p||!Number.isInteger(p.base)||p.base<0||p.base>p.count||!num(p.s)||p.s>=10000||seen.has(p.s)||!num(p.count)||!Array.isArray(p.rows)||!p.rows.length||!Array.isArray(p.anchors))return false
  seen.add(p.s)
  const unique=new Set()
  return p.rows.every(e=>{
   if(!Array.isArray(e)||!num(e[0])||e[0]>p.count||unique.has(e[0])||!dayOK(e[1])||e[1]>today)return false
   unique.add(e[0])
   return e[2]==null||typeof e[2]==='string'&&e[2].length<=160
  })&&p.anchors.every(e=>Array.isArray(e)&&num(e[0])&&dayOK(e[1]))
 })
}
// Historical exceptions verified against separate broadcast guides.
// Apply them only to the exact incomplete TMDB layout we reviewed.
// Fresh TMDB rows and newer automatic repairs always take priority.
function reviewedGuide(item){
 if(!Array.isArray(item.seasons))return item
 if(item.id==='t284640'&&item.im==='tt35822586'&&item.episodes===6&&item.date==='2025-02-22'){
  // Kanal D lists the sixth episode as the finale. The summary still says 7.
  return {...item,seasons:item.seasons.map(p=>p[0]===1&&p[2]===7?[1,p[1],6,p[3]]:p)}
 }
 const guide=reviewedDates[item.id]
 if(!guide||guide.im!==item.im||guide.date!==item.date||guide.original!==item.original)return item
 const seasons=item.seasons.map(p=>p.slice()),parts=[...(item.fix?.parts||[])]
 const today=new Date().toISOString().slice(0,10)
 let used=false
 for(const p of guide.parts){
  if(parts.some(v=>v.s===p.s))continue
  const part=seasons.find(row=>row[0]===p.s)
  if((part?.[2]??0)!==p.base||(part?.[3]||null)!==p.start)continue
  if(!part&&!(item.id==='t315496'&&p.s===2&&seasons.some(row=>row[0]===1&&row[2]===34)))continue
  const dates=p.dates.split(' ')
  if(dates.some((d,i)=>!dayOK(d)||d>today||i&&d<=dates[i-1]))continue
  const count=dates.length
  const rows=dates.map((d,i)=>[p.first+i,d])
  if(part){part[2]=count;part[3]||=dates[0]}
  else seasons.push([p.s,'Season '+p.s,count,dates[0]])
  parts.push({s:p.s,base:p.base,count,anchors:p.anchors,rows,reviewed:true,first:p.first})
  used=true
 }
 if(!used)return item
 const episodes=seasons.reduce((sum,[n,,count])=>sum+(n>0?count:0),0)
 return {...item,seasons:seasons.sort((a,b)=>a[0]-b[0]),episodes,
  fix:{...item.fix,parts,maze:guide.maze||item.fix?.maze}}
}
// Apply a broadcast archive only to the layout that was inspected. Changes
// upstream and active daily corrections take priority over this snapshot.
function archiveGuide(item){
 const guide=archiveGuides[item.id]
 if(!guide||item.fix?.parts?.length||!Array.isArray(item.seasons)||
    (item.im||null)!==guide.im||item.date!==guide.date||item.original!==guide.original)return item
 const seasons=item.seasons.map(row=>row.slice())
 const regular=seasons.filter(([s])=>s>0)
 if(regular.length!==guide.layout.length||guide.layout.some(([s,count,start],i)=>
  regular[i][0]!==s||regular[i][2]!==count||(regular[i][3]||null)!==start))return item
 const today=new Date().toISOString().slice(0,10),parts=[]
 for(const {s,rows,patch,order} of guide.parts){
  const season=seasons.find(v=>v[0]===s),base=season?.[2]||0
  if(!rows.length||rows.some(([n,d],i)=>!num(n)||(!patch&&n!==i+1)||
     (d!==''&&(!dayOK(d)||d>today))))return item
  if(patch){
   if(!base||rows.some(([,d])=>!d))return item
  }else{
   if(base>rows.length||(!rows[0][1]&&(!season||s===1)))return item
   if(season)season[2]=rows.length
   else seasons.push([s,'Season '+s,rows.length,rows[0][1]])
  }
  parts.push({s,base,count:patch?base:rows.length,rows,order,patch,reviewed:true,
   archive:true,first:1,anchors:patch?rows:rows.slice(0,base)})
 }
 const episodes=seasons.reduce((sum,[s,,count])=>s>0?sum+count:sum,0)
 return {...item,seasons,episodes,fix:{parts,source:guide.source}}
}
export function withRepairs(item,fix){
 return archiveGuide(reviewedGuide(automaticRepairs(item,fix)))
}
function automaticRepairs(item,fix){
 if(!validFix(fix))return item
 const seasons=(item.seasons||[]).map(s=>s.slice()),parts=[]
 for(const p of fix.parts){
  const part=seasons.find(r=>r[0]===p.s)
  if(!p.internal&&p.count>(part?.[2]||0)&&seasons.some(r=>r[0]>p.s))continue
  if(!part&&p.rows.length!==p.count)continue
  if(part&&part[2]<p.base)continue
  parts.push(p)
  if(part)part[2]=Math.max(part[2]||0,p.count)
  else if(p.rows.length===p.count)seasons.push([p.s,'Season '+p.s,p.count,p.rows[0][1]])
 }
 return parts.length?{...item,seasons:seasons.sort((a,b)=>a[0]-b[0]),fix:{...fix,parts}}:item
}
export function mergeRows(original,part){
 if(!part)return original
 // A date patch can only enrich existing keys. Keep the original playback
 // key even when a single absolute number interrupts local numbering.
 if(part.patch){
  const live=new Map(original.map(row=>[row[0],row]))
  if(live.size!==part.base||original.length!==live.size||
     part.rows.some(([n,d])=>!live.has(n)||(live.get(n)[2]&&live.get(n)[2]!==d)))return original
  const order=part.order||[...live.keys()]
  if(order.length!==live.size||new Set(order).size!==live.size||order.some(n=>!live.has(n)))return original
  for(const [n,d] of part.rows){
   const row=live.get(n)
   if(!row[2])live.set(n,[n,row[1],d,...row.slice(3)])
  }
  return order.map(n=>live.get(n))
 }
 // Don't apply a historical correction to a different cut, or turn
 // absolute episode IDs into new positions if the live season is renumbered.
 if(part.reviewed&&original.length&&(original.length<part.base||
    original.some(([n])=>n<part.first||n>=part.first+part.count)))return original
 const byN=new Map(original.map(e=>[e[0],e]))
 if(part.internal&&original.at(-1)?.[0]!==part.count)return original
 if(byN.size!==original.length||part.anchors.some(([n,d])=>byN.get(n)?.[2]&&byN.get(n)[2]!==d))return original
 for(const [n,date,title] of part.rows){
  const old=byN.get(n)
  if(!old){
   const row=[n,title||'Episode '+n,date]
   if(part.archive&&!date)row.confirmed=true
   byN.set(n,row)
  }
  else if(!old[2]&&date)byN.set(n,[n,old[1]||title,date,...old.slice(3)])
 }
 return [...byN.values()].sort((a,b)=>a[0]-b[0])
}
const shards=new Map()
export async function lookupRepair(id){
 if(!/^t[1-9]\d{0,8}$/.test(id))return
 const key=Number(id.slice(1))%64,now=Date.now()
 let hit=shards.get(key)
 if(!hit||hit.until<now){
  const url='https://raw.githubusercontent.com/ashwolf8/watchpath/episode-live/fix-'+key+'.json'
  const task=fetch(url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(3000)})
   .then(r=>{if(!r.ok)throw Error();return r.json()})
   .then(data=>{if(data.version!==1||!data.shows)throw Error();return data.shows})
   .catch(()=>{shards.delete(key);return {}})
  hit={until:now+3600000,task}
  if(shards.size>=12)shards.delete(shards.keys().next().value)
  shards.set(key,hit)
 }
 const fix=(await hit.task)[id]
 if(validFix(fix))return fix
}
