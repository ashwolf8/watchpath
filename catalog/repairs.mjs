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
export function withRepairs(item,fix){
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
 const byN=new Map(original.map(e=>[e[0],e]))
 if(part.internal&&original.at(-1)?.[0]!==part.count)return original
 if(byN.size!==original.length||part.anchors.some(([n,d])=>byN.get(n)?.[2]&&byN.get(n)[2]!==d))return original
 for(const [n,date,title] of part.rows){
  const old=byN.get(n)
  if(!old)byN.set(n,[n,title||'Episode '+n,date])
  else if(!old[2])byN.set(n,[n,old[1]||title,date,...old.slice(3)])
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
