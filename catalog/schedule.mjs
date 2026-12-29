// Calendar dates without a clock belong to the broadcaster's calendar.
// Only offset-aware times are converted to the viewer's time zone.
export function localDay(date){
 const two=n=>String(n).padStart(2,'0')
 return [date.getFullYear(),two(date.getMonth()+1),two(date.getDate())].join('-')
}
function validDay(day){
 return /^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day
}
export function inRange(rows,days,now=new Date()){
 const start=localDay(now),end=new Date(now)
 end.setDate(end.getDate()+days)
 return rows.filter(row=>row.day>=start&&(!days||row.day<localDay(end)))
}
export function combineSchedule(paths,series,feed,now=new Date()){
 const today=localDay(now),events=new Map(),followed=new Set(paths)
 const imdb=new Map(),tvdb=new Map()
 for(const item of series){
  if(item.im)imdb.set(item.im,item)
  if(item.tvdb)tvdb.set(item.tvdb,item)
 }
 const add=(item,s,n,name,date,time,source)=>{
  if(!validDay(date)||!Number.isInteger(s)||!Number.isInteger(n)||s<=0||n<=0)return
  const day=time?localDay(new Date(time)):date
  const key=[item.id||item.im,s,n].join('-')
  const prev=events.get(key)
  if(prev&&prev.source===source)return
  const row={...item,s,n,name:name||prev?.name,date,day,time,source}
  if(prev&&!prev.name)prev.name=name
  if(prev&&prev.date!==date&&prev.day!==day){
   const keep=prev.time?prev:row,other=prev.time?row:prev
   keep.alternate={date:other.date,source:other.source}
   events.set(key,keep)
  }else if(!prev||!prev.time)events.set(key,row)
 }
 for(const [key,s,n,name,date,stamp] of feed?.rows||[]){
  const show=feed.shows[key]
  if(!show)continue
  const byNumber=tvdb.get(show.tvdb)
  const match=imdb.get(show.im)||(!show.im||!byNumber?.im?byNumber:null)
  if(!match&&(!show.im||!followed.has(show.im)))continue
  const item=match||{im:show.im,title:show.title,poster:show.poster}
  add(item,s,n,name,date,Number.isSafeInteger(stamp)&&stamp>0?stamp:null,'TVmaze')
 }
 for(const item of series){
  const {seasons,episodes,next,last,...info}=item
  for(const e of [next,last,...(episodes||[])]){
   if(e)add(info,e[3],e[0],e[1],e[2],null,'TMDB')
  }
 }
 return [...events.values()].filter(v=>v.day>=today).sort((a,b)=>a.day.localeCompare(b.day)||
  (a.time||Infinity)-(b.time||Infinity)||a.title.localeCompare(b.title)||a.s-b.s||a.n-b.n)
}
export async function loadSchedule({store,paths,lang,metadata,json,active,report}){
 const ids=Object.keys(store).filter(id=>/^t[1-9]\d{0,8}$/.test(id))
 const series=[],today=localDay(new Date())
 let feed=null,errors=0,done=0
 const emit=(complete=false)=>{
  if(!active())return
  const rows=combineSchedule(paths,series,feed),missing=[]
  if(complete){
   const scheduled=new Set(rows.map(r=>r.id)),byId=new Map(series.map(r=>[r.id,r]))
   for(const id of ids){
    if(scheduled.has(id))continue
    const item=byId.get(id)
    const group=!item||item.partial?'Could not check':finished(item)?'Finished series':'Awaiting a date'
    missing.push({id,title:item?.title||store[id]?.title||id,poster:item?.poster||store[id]?.poster,group,status:item?.status,last:item?.last})
   }
  }
  report({rows,missing,feed,errors,done,total:ids.length,complete})
 }
 const finished=show=>['Ended','Canceled'].includes(show.status)
 const broadcasts=json('premieres.json?v='+Math.floor(Date.now()/3600000)).then(data=>{
  if(!data?.checked||!Array.isArray(data.rows)||!data.shows)throw Error('Invalid schedule')
  feed=data
 }).catch(()=>{errors++}).then(()=>emit())
 const queue=ids.slice()
 async function worker(){
  while(queue.length&&active()){
   const id=queue.shift()
   try{
    const show=await metadata('schedule',{id},lang)
    if(!active())return
    const item={...show,id,title:show.title||store[id]?.title||id,episodes:[]}
    series.push(item)
    const seasons=(show.seasons||[]).filter(r=>r[0]>0).sort((a,b)=>b[0]-a[0])
    const wanted=new Set([show.next?.[3]])
    for(const [num,date] of seasons)if(date>=today)wanted.add(num)
    if(!finished(show)){
     wanted.add(seasons.find(r=>r[1]&&r[1]<=today)?.[0])
     // Anime seasons sometimes have dated episodes before a season start is listed.
     if(!seasons[0]?.[1])wanted.add(seasons[0]?.[0])
     if(show.last?.[3]&&show.last[3]>0)wanted.add(show.last[3])
    }
    for(const season of wanted){
     if(!season||!active())continue
     try{
      const data=await metadata('season',{id,season},lang)
      for(const [n,name,date] of data.episodes)if(date>=today)item.episodes.push([n,name,date,season])
     }catch{item.partial=true;errors++}
    }
   }catch{errors++}
   done++
   if(done===ids.length||done%4===0)emit()
  }
 }
 await Promise.all([broadcasts,worker(),worker()])
 emit(true)
}
export function scheduleView({box,store,paths,lang,metadata,json,active,el,btn,picture,select,refresh,range,setRange}){
 const today=localDay(new Date()),tomorrow=new Date()
 tomorrow.setDate(tomorrow.getDate()+1)
 const dateLabel=day=>new Date(day+'T12:00:00').toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',...(day.slice(0,4)!==today.slice(0,4)?{year:'numeric'}:{})})
 const clock=stamp=>new Date(stamp).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})
 const tools=el('div',null,'calendar-tools')
 const results=el('div'),status=el('p','Checking episode dates…','hint')
 status.setAttribute('role','status')
 const zone=Intl.DateTimeFormat().resolvedOptions().timeZone?.replaceAll('_',' ')||'local time'
 const note=el('p','Times shown in '+zone+'. Dates without a time follow the original listing. Streaming availability may vary.','hint')
 const tabs=[[0,'All upcoming'],[-1,'Undated'],[1,'Today'],[7,'Next 7 days']]
 let data
 const filters=tabs.map(([days,label])=>{
  const b=btn(label,()=>{range=days;setRange(days);paint()})
  b.setAttribute('aria-pressed',String(range===days))
  return b
 })
 tools.append(...filters,btn('Refresh',refresh,'cal-refresh'))
 box.replaceChildren(tools,note,status,results)
 function paint(){
  if(!data||!active())return
  const {rows,missing,feed,errors,done,total,complete}=data
  const visible=range<0?[]:inRange(rows,range)
  filters.forEach((b,i)=>b.setAttribute('aria-pressed',String(range===tabs[i][0])))
  status.textContent=complete?visible.length+' episode'+(visible.length===1?'':'s')+' · '+new Set(visible.map(e=>e.id||e.im)).size+' series':'Checking saved shows · '+done+' / '+total
  if(complete&&range<=0){
   const extra=missing.length+' saved series without a date'
   status.textContent=range<0||!visible.length&&missing.length?extra:status.textContent+(missing.length?' · '+extra:'')
  }
  results.replaceChildren()
  if(errors&&complete)results.append(el('p','Some listings could not load. Refresh to try again.','cal-warning'))
  if(!visible.length&&complete&&range<0&&!missing.length){
   results.append(el('p','No saved series without dates.','hint'))
  }else if(!visible.length&&complete&&range>=0&&(range||!missing.length)){
   const empty=el('div',null,'cal-empty')
   empty.append(el('h2',range?'No premieres in this period':'No premieres announced yet'),
    el('p',range?'Choose All upcoming to see later dates.':'Save a TV show or anime, or follow a watch path. Episodes appear here automatically when dates are announced.','hint'))
   results.append(empty)
  }
  let previous=''
  for(const v of visible){
   if(v.day!==previous){
    const prefix=v.day===today?'Today · ':v.day===localDay(tomorrow)?'Tomorrow · ':''
    results.append(el('h2',prefix+dateLabel(v.day),'cal-date'))
    previous=v.day
   }
   const row=btn('',()=>select(v),'cal-row')
   const time=el('span',v.time?clock(v.time):'Time TBA','cal-time')
   time.append(el('small',v.time&&v.time<=Date.now()?'Earlier today':v.source))
   const image=picture(v.poster,'w185')||(/^https:\/\/static\.tvmaze\.com\//.test(v.poster)?v.poster:'')
   const art=el('span',null,'cal-art')
   if(image){const img=el('img');img.alt='';img.loading='lazy';img.src=image;art.append(img)}
   const words=el('span',null,'cal-info')
   const title=el('b',v.title);title.dir='auto'
   const ep=el('span','S'+v.s+' E'+v.n+(v.name&&!/^(TBA|Episode \d+)$/i.test(v.name)?' · '+v.name:''))
   words.append(title,ep)
   if(v.alternate)words.append(el('small',v.alternate.source+' lists '+dateLabel(v.alternate.date),'cal-warning'))
   row.append(time,art,words,el('span','›','cal-open'))
   results.append(row)
  }
  if(complete&&range<=0){
   for(const group of ['Awaiting a date','Could not check','Finished series']){
    const items=missing.filter(v=>v.group===group).sort((a,b)=>a.title.localeCompare(b.title))
    if(!items.length)continue
    results.append(el('h2',group+' · '+items.length,'cal-date'))
    if(group==='Awaiting a date')results.append(el('p','These saved shows will move into the calendar when a premiere date is listed.','hint'))
    for(const v of items){
     const row=btn('',()=>select(v),'cal-row')
     const art=el('span',null,'cal-art'),image=picture(v.poster,'w185')
     if(image){const img=el('img');img.alt='';img.loading='lazy';img.src=image;art.append(img)}
     const title=el('b',v.title);title.dir='auto'
     const info=el('span',null,'cal-info')
     const last=v.last?.[3]>0&&validDay(v.last[2])?'Last aired · S'+v.last[3]+' E'+v.last[0]+' · '+dateLabel(v.last[2]):''
     info.append(title,el('span',group==='Could not check'?'Refresh to check episode dates':last||v.status||'Next date unknown'))
     row.append(el('span',group==='Could not check'?'Retry':group==='Finished series'?v.status:'Date TBA','cal-time'),art,info,el('span','›','cal-open'))
     results.append(row)
    }
   }
  }
  if(complete&&feed?.checked)results.append(el('p','Broadcast schedule from TVmaze · Updated '+new Date(feed.checked).toLocaleDateString(),'hint'))
 }
 return loadSchedule({store,paths,lang,metadata,json,active,report:value=>{data=value;paint()}})
}
