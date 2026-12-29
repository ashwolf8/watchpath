// Public metadata only. The client supplies identifiers, never notification text or URLs.
export function library(input) {
 const ids=(list,re)=>{
  if(!Array.isArray(list)||list.length>500||list.some(v=>typeof v!=='string'||!re.test(v)))throw Error('ids')
  return [...new Set(list)].sort()
 }
 const zone=input.zone
 if(typeof zone!=='string'||zone.length>80)throw Error('zone')
 new Intl.DateTimeFormat('en',{timeZone:zone})
 const extra={}
 if(input.movies?.length)extra.movies=ids(input.movies,/^m[1-9]\d{0,8}$/)
 if(input.muted?.length)extra.muted=ids(input.muted,/^(?:[mt][1-9]\d{0,8}|tt\d{5,10})$/)
 if([15,60,1440].includes(input.lead))extra.lead=input.lead
 if(Array.isArray(input.quiet)&&input.quiet.length===2&&input.quiet.every(n=>Number.isInteger(n)&&n>=0&&n<24)&&input.quiet[0]!==input.quiet[1])extra.quiet=input.quiet
 return {...extra,tv:ids(input.tv,/^t[1-9]\d{0,8}$/),paths:ids(input.paths,/^tt\d{5,10}$/),zone}
}
export function reminder(day,zone,hour=9){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return 0
 const target=Date.parse(day+'T'+String(hour).padStart(2,'0')+':00:00Z')
 if(!target||new Date(target).toISOString().slice(0,10)!==day)return 0
 const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
 let at=target
 for(let i=0;i<3;i++){
  const parts=Object.fromEntries(fmt.formatToParts(at).map(p=>[p.type,p.value]))
  const local=Date.UTC(+parts.year,+parts.month-1,+parts.day,+parts.hour,+parts.minute)
  if(local===target)return at
  at+=target-local
 }
 return 0
}
export function alertTime(lib,release){
 const requested=release-(lib.lead||0)*60000
 if(!lib.quiet)return requested
 const [from,to]=lib.quiet
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:lib.zone,hour:'2-digit',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(requested)
 const {year,month,day,hour}=Object.fromEntries(parts.map(v=>[v.type,v.value]))
 if(from<to?(+hour<from||+hour>=to):(+hour<from&&+hour>=to))return requested
 const next=Date.UTC(+year,month-1,+day+Number(from>to&&+hour>=from))
 const date=new Date(next).toISOString().slice(0,10)
 return reminder(date,lib.zone,to)||reminder(date,lib.zone,to+1)
}
export function notices(lib,series,feed,after,until){
 const watched=new Set(lib.paths),byIm=new Map(),byTvdb=new Map(),events=new Map()
 for(const item of series){
  if(item.im)byIm.set(item.im,item)
  if(item.tvdb)byTvdb.set(item.tvdb,item)
 }
 const days=new Map()
 function add(show,s,n,day,stamp){
  if(lib.muted?.includes(show.id)||lib.muted?.includes(show.im))return
  if(!Number.isInteger(s)||!Number.isInteger(n)||s<1||n<1||!day)return
  const id=(show.im||show.id)+'-'+s+'-'+n
  if(events.get(id)?.exact)return
  const exact=Number.isSafeInteger(stamp)&&stamp>0
  if(!exact&&!days.has(day))days.set(day,reminder(day,lib.zone))
  const at=exact?stamp:days.get(day)
  if(at)events.set(id,{id,at,exact,title:show.title.slice(0,100),s,n})
 }
 for(const [key,s,n,,day,stamp] of feed.rows){
  const src=feed.shows[key]
  if(!src)continue
  const match=byTvdb.get(src.tvdb)
  const item=byIm.get(src.im)||(!src.im||!match?.im?match:null)
  if(item||watched.has(src.im))add(item||src,s,n,day,stamp)
 }
 for(const item of series)for(const e of item.episodes||[])if(e)add(item,e[3],e[0],e[2],null)
 const groups=new Map()
 for(const v of events.values()){
  v.release=v.at;v.at=alertTime(lib,v.at)
  if(v.at<=after||v.at>until)continue
  const k=v.id.split('-')[0]+'-'+v.at+'-'+v.exact
  if(!groups.has(k))groups.set(k,[])
  groups.get(k).push(v)
 }
 const movies=series.filter(v=>v.id?.startsWith('m')&&v.date&&!lib.muted?.includes(v.id)).map(v=>({
  id:v.id+'-film',at:alertTime(lib,reminder(v.date,lib.zone)),title:v.title.slice(0,100),body:'Movie release · '+v.date+' · Availability varies by region'
 })).filter(v=>v.at>after&&v.at<=until)
 return movies.concat([...groups.values()].map(group=>{
  group.sort((a,b)=>a.s-b.s||a.n-b.n)
  const {id,at,title,exact,s,n}=group[0]
  const episode=group.length===1?'S'+s+' E'+n:group.length+' episodes'
  if(lib.lead||lib.quiet){
   const release=group[0].release
   const when=new Intl.DateTimeFormat('en',{timeZone:lib.zone,month:'short',day:'numeric',...(exact?{hour:'numeric',minute:'2-digit'}:{})}).format(release)
   return {id,at,title,body:episode+' · Scheduled '+when+(exact?'':' · Airtime unconfirmed')}
  }
  return {id,at,title,body:episode+(exact?' · Scheduled premiere now':' · Scheduled today. Airtime unconfirmed.')}
 })).sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id))
}
export function subscription(value){
 const u=new URL(value.endpoint)
 if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||u.pathname.length<8||u.href.length>2200||
 !/^(?:fcm\.googleapis\.com|(?:[a-z0-9-]+\.)?push\.apple\.com|updates\.push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)?notify\.windows\.com)$/.test(u.hostname))throw Error('provider')
 const {auth,p256dh}=value.keys
 if(!/^[\w-]{22}$/.test(auth)||!/^[\w-]{87}$/.test(p256dh))throw Error('keys')
 return {endpoint:u.href,keys:{auth,p256dh}}
}
