import '../ios/Resources/Releases.js?v=3490'
// Save positions independently from watched flags. Never let the initial zero
// from a loading iframe erase the checkpoint before the seek is acknowledged.
function trackPosition(frame,origin,start,save,finish,status,source){
 let goal=!source?.handlesResume&&Number.isSafeInteger(start)&&start>0&&start<86400?start:0
 let sample=0,carry=0
 let playing=false,duration=0,tries=0,last=-1,marked=false,ended=false
 function seek(){
  if(!goal||!playing||!duration)return
  if(goal>=duration){goal=0;return}
  if(source)source.command('seek',goal)
  else frame.contentWindow.postMessage({source:'bingeapi_player_command',command:'seek',value:goal},origin)
  tries++
 }
 return (event,value)=>{
  if(event==='duration'&&Number.isFinite(value)&&value>0&&value<86400){
   duration=value;if(!tries)seek()
  }
  if(event==='play'){playing=true;ended=false;if(!tries)seek()}
  if(event==='pause'){playing=false;sample=0;save(null,true)}
  if(event==='ended'&&!ended&&duration&&!goal&&last>=duration*.9){
   ended=true;playing=false;save(0,true,duration);return true
  }
  if(event!=='time'||!playing||!duration||!Number.isFinite(value)||value<0||value>duration+1)return
  if(goal){
   if(Math.abs(value-goal)>5){
    if(tries<3)seek()
    else status('Could not resume automatically. Seek to '+formatClock(goal)+' to continue.')
    return
   }
   status(source?.name||"BingeAPI");goal=0
  }
  const sec=Math.floor(value)
  if(sec===last||sec===0)return
  // Credit elapsed playback, excluding pauses, large seeks and long gaps.
  const tick=Date.now(),wall=(tick-sample)/1000,step=sec-last
  if(sample&&wall>0&&wall<=30&&step>0&&step<=wall*2.25+1)carry+=Math.min(wall,step*2)
  const elapsed=Math.floor(carry)
  carry-=elapsed;sample=tick
  last=sec
  const complete=value>=duration*.9
  const nearEnd=duration-value<=Math.min(10,duration*.02)
  save(nearEnd?0:sec,nearEnd||(!marked&&complete),duration,elapsed)
  if(complete&&!marked){marked=true;finish()}
 }
}
function formatClock(n){
 return (n>=3600?Math.floor(n/3600)+':':'')+String(Math.floor(n/60)%60).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
}
// Full catalog sessions keep an independent checkpoint per TMDB season and episode.
const playerOrigin='https://bingeapi.st'
export function streamPath(id,s=0,n=0){
 if(typeof id!=='string'||!/^[mt][1-9]\d{0,9}$/.test(id))return ''
 if(id[0]==='m')return s===0&&n===0?'movie/'+id.slice(1):''
 return Number.isInteger(s)&&s>0&&s<10000&&Number.isInteger(n)&&n>0&&n<100000?'tv/'+id.slice(1)+'/'+s+'/'+n:''
}
export function playableDate(date){
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return false
 const stamp=Date.parse(date)
 return stamp<=Date.now()&&new Date(stamp).toISOString().slice(0,10)===date
}
export const playableEpisode=row=>playableDate(row.date)||(!row.date&&row.confirmed===true&&row.s>0&&row.n>0)
// The picker counts only regular episodes. Preserve TMDB's original s/n pair for
// metadata, links, checkpoints and playback, including shows that never reset n.
export function episodePlan(seasons){
 let total=0,specials=null
 const parts=[]
 for(const [s,,count] of [...seasons].sort((a,b)=>a[0]-b[0])){
  if(!Number.isInteger(count)||count<1)continue
  if(s===0){specials={s,count,before:0};continue}
  if(s>0){parts.push({s,count,before:total});total+=count}
 }
 const locate=number=>number>0?parts.find(p=>number<=p.before+p.count):undefined
 return {total,parts,specials,locate}
}
export function episodeQueue(episodes,season,seasons,tagged){
 const plan=episodePlan(seasons)
 const part=season===0?plan.specials:plan.parts.find(p=>p.s===season)
 const before=part?.before||0,first=episodes[0]?.[0]
 const offset=first===1?0:first===before+1?before:null
 // A full list can skip a source number. Every returned row still needs
 // one tile, while the player's actual source numbers must remain intact.
 const irregular=episodes.length===part?.count&&episodes.some(([n],i)=>n!==i+1+(offset||0))
 return episodes.map(([n,title,date,minutes,overview,still],index)=>{
  const local=season===0||irregular?index+1:offset!==null?n-offset:
   episodes.length===part?.count?index+1:n>before&&n<=before+(part?.count||0)?n-before:n
  return {s:season,n,number:before+local,title,date,minutes,overview,still,
   ...(episodes[index].confirmed===true&&!date?{confirmed:true}:{}),tag:offset===null||irregular?'':tagged?.(local)||''}
 })
}
export function subtitleParams(mode){
 return mode==='ara-os'?'&sub_lang=ara&sub_os=1':mode==='ara'?'&sub_lang=ara':''
}
export function makePlayer(send,subtitlePreference=()=> '',createControls){
 let marks=new Map(),progress=new Map()
 let viewer=null,delay=10,enabled=false,auto=false,cleanup=()=>{}
 const {key,get,summaries,parse}=globalThis.watchProgress
 const watched=(id,s,n)=>!!get(marks,id,s,n)?.done
 const label=(id,s,n)=>{
  const pos=get(marks,id,s,n)
  return pos?.done?'Replay':pos?.seconds?'Resume '+formatClock(pos.seconds):'Play'
 }
 function setup({player,autoplay,saved,countdown,viewer:who}){
  viewer=who
  delay=countdown||10
  enabled=player===true;auto=autoplay===true
  marks=parse(saved);progress=summaries(marks)
 }
 const hasMarks=(id,s)=>{
  for(const k of marks.keys())if(k.startsWith(id+'-'+s+'-'))return true
  return false
 }
 const details=new Map(),artwork=new Map()
 const artURL=p=>/^\/[\w-]+\.(jpg|png|webp)$/.test(p)?'https://image.tmdb.org/t/p/w500'+p:''
 function describe(item){
  if(item?.id)artwork.set(item.id,{art:artURL(item.backdrop)||artURL(item.poster),minutes:item.runtime})
  if(item?.id)details.set(item.id,{im:item.im,genreIds:item.genreIds?.slice(0,6),origin:item.origin?.slice(0,4)})
 }
 const summary=id=>progress.get(id)
 const last=id=>summary(id)?.target
 const hint=row=>row?{s:row.s,n:row.n,number:row.number}:null
 function publish(k){
  const value=JSON.stringify(marks.get(k))
  send({action:'save',id:k,value})
 }
 // One sync record per season, independent of how many episodes were marked.
 function manual(id,title,rows,bulk,total,next){
  const row=rows.at(-1)
  if(!row||!rows.every(v=>v.s>0&&v.n>0&&playableEpisode(v)))return false
  const done=bulk||!watched(id,row.s,row.n)
  const edits=new Map(),base={...details.get(id),title:String(title).slice(0,80),seconds:0,manual:true,done,total,next:done?hint(next):null}
  let at=Math.max(Date.now(),(summary(id)?.at||0)+1)
  if(!bulk)edits.set(key(id,row.s,row.n),{...base,at,number:row.number})
  else{
   const groups=new Map()
   for(const v of rows){
    if(!groups.has(v.s))groups.set(v.s,[])
    groups.get(v.s).push(v)
   }
   for(const [s,list] of groups){
    const k=key(id,s,0),ranges=[],end=list.at(-1)
    // Keep later marked episodes and respect individual unwatch overrides.
    const ids=new Set(list.map(v=>v.n))
    for(const [a,b] of marks.get(k)?.ranges||[]){
     for(let n=a;n<=b;n++)if(watched(id,s,n))ids.add(n)
    }
    for(const n of [...ids].sort((a,b)=>a-b)){
     const tail=ranges.at(-1)
     if(tail&&tail[1]+1===n)tail[1]=n
     else ranges.push([n,n])
    }
    edits.set(k,{...base,at:at++,ranges,end:end.n,number:end.number})
   }
  }
  if([...edits.values()].some(v=>JSON.stringify(v).length>1200))return false
  for(const [k,v] of edits)marks.set(k,v)
  progress=summaries(marks)
  for(const k of edits.keys())publish(k)
  return true
 }

 function button(text,fn){
  const b=document.createElement('button');b.textContent=text;b.onclick=fn;return b
 }
 function start(id,title,s,items,index,after,following,total=0){
  if(!enabled||!items[index])return
  const queue=items.filter(v=>streamPath(id,s,v.n)&&playableEpisode(v))
  if(!queue.includes(items[index]))return
  const d=document.createElement('dialog')
  d.className='catalog-player'
  const head=document.createElement('header'),name=document.createElement('strong'),stage=document.createElement('div'),foot=document.createElement('div')
  stage.className='catalog-stage';foot.className='catalog-controls'
  head.append(name,button('Close',()=>d.close()))
  d.append(head,stage,foot)
  d.setAttribute('aria-label','WatchPath player')
  document.body.append(d)
  d.showModal()
  let current
  const controls=(createControls||watchControls)(()=>d.close(),delay,v=>{delay=v;send({action:'save',id:'delay',value:String(v)})})
  const gate=viewer?watchGate(viewer.request):null
  if(gate)d.addEventListener('close',gate.cancel)
  async function show(i,automatic=false,restart=false){
   cleanup()
   controls.loading?.()
   if(gate){
    foot.textContent='Checking profile…'
    if(!await gate.check(id,viewer.slot,()=>d.close())||!d.open)return
   }
   current=queue[i]
   const v=queue[i],season=v.s??s,k=key(id,season,v.n),prior=get(marks,id,season,v.n)
   name.textContent=title+(season?' · Episode '+(v.number??v.n)+(v.tag?' · '+v.tag:''):'')
   const iframe=document.createElement('iframe'),status=document.createElement('span')
   const countdown=nextCountdown(controls),retry=button('Retry',()=>show(i))
   let nextIndex=i+1,next,finished=false,ended=false
   const findNext=()=>{
    while(queue[nextIndex]&&watched(id,queue[nextIndex].s??s,queue[nextIndex].n))nextIndex++
    next=queue[nextIndex]
   }
   findNext()
   status.setAttribute('role','status')
   retry.hidden=true
   status.textContent='Connecting to BingeAPI…'
   foot.replaceChildren(status,retry)
   controls.attach(stage,iframe,i>0?()=>show(i-1):null,!!season,automatic,(retry=false,fromStart=false)=>show(i,retry,fromStart))
   function showNext(){
    foot.append(button('Next · E'+(next.number??next.n)+(next.tag?' · '+next.tag:''),()=>show(nextIndex)))
   }
   if(next)showNext()
   else if(following)loadNext().catch(()=>{})
   async function loadNext(){
    const more=await following(queue.at(-1))
    if(!d.open||!iframe.isConnected||!more?.length)return
    const available=more.filter(r=>streamPath(id,r.s,r.n)&&playableEpisode(r))
    if(available[0]!==more[0])return
    queue.push(...available)
    findNext()
    if(!next)return loadNext()
    showNext()
    if(ended)upNext()
    if(finished){marks.get(k).next=hint(next);dirty=true;flush()}
   }
   let stamp=0,dirty=false,secondsPlayed=0
   function flush(){
    if(!dirty)return
    progress=summaries(marks);publish(k)
    if(secondsPlayed){
     send({action:'save',id:'elapsed-'+id,value:String(secondsPlayed)})
     secondsPlayed=0
    }
    stamp=Date.now();dirty=false
   }
   function save(sec,force,duration,elapsed=0){
    secondsPlayed+=elapsed
    if(sec!==null){
     marks.set(k,{...details.get(id),timed:true,title:String(title).slice(0,80),seconds:finished?0:sec,done:finished,
      at:Math.max(Date.now(),(summary(id)?.at||0)+1),duration:Math.floor(duration||0),
      total,number:v.number,next:finished?hint(next):null})
     dirty=true
    }
    if(force||Date.now()-stamp>10000)flush()
   }
   function finish(){
    const p=marks.get(k)
    finished=true
    if(p){p.done=true;p.seconds=0;p.next=hint(next);dirty=true;flush()}
    status.textContent='Watched'
   }
   const resumeAt=restart||prior?.done?0:prior?.seconds||0
   const source=controls.source?.(id,season,v.n,resumeAt)
   const track=trackPosition(iframe,playerOrigin,resumeAt,save,finish,msg=>status.textContent=msg,source)
   function upNext(){
    if(!auto||!next||!d.open)return
    const fallback=artwork.get(id)
    const v=next,index=nextIndex
    countdown.start(status,()=>{if(d.open)show(index)},stage,{
     title:v.title||title,label:['Episode '+(v.number||v.n),v.tag].filter(Boolean).join(' · '),
     minutes:v.minutes||fallback?.minutes,art:artURL(v.still)||fallback?.art
    })
   }
   const fail=message=>{
    ended=false
    countdown.stop()
    status.textContent=controls.failure?.(message)||'Playback unavailable or delayed. Try another server or retry.'
    retry.hidden=false
   }
   let timer
   if(controls.monitor)controls.monitor(fail,automatic)
   else timer=setTimeout(fail,25000)
   function receive(e){
    if(e.origin!==playerOrigin||!iframe.contentWindow||e.source!==iframe.contentWindow||e.data?.source!=='bingeapi_player')return
    handle(e.data.event,e.data.info)
   }
   function handle(event,info){
    controls.event(event,info,()=>show(i,true))
    if(event==='error'){clearTimeout(timer);fail(info);return}
    if(event==='play'){
     ended=false;clearTimeout(timer);retry.hidden=true;countdown.stop();status.textContent=source?.name||'BingeAPI'
    }
    if(track(event,info)){ended=true;upNext()}
   }
   if(source)source.connect(iframe,handle)
   else window.addEventListener('message',receive)
   window.addEventListener('pagehide',flush)
   document.addEventListener('visibilitychange',flush)
   cleanup=()=>{
    flush();clearTimeout(timer);countdown.stop()
    window.removeEventListener('pagehide',flush)
    document.removeEventListener('visibilitychange',flush)
    source?.clear()
    window.removeEventListener('message',receive)
    iframe.remove()
   }
   iframe.title=name.textContent
   iframe.allow='autoplay; fullscreen; picture-in-picture; encrypted-media'
   iframe.allowFullscreen=true
   iframe.referrerPolicy='strict-origin'
   iframe.setAttribute('sandbox','allow-scripts allow-same-origin allow-presentation')
   iframe.src=source?.url||playerOrigin+'/embed/'+streamPath(id,season,v.n)+'?color=c1fa65&autoplay=1&resume=0&episodes=0&next=0&autonext=0'+subtitleParams(subtitlePreference())
   controls.configure?.(iframe)
   stage.replaceChildren(iframe)
  }
  d.onclose=()=>{controls.clear();cleanup();cleanup=()=>{};d.remove();after?.(current)}
  show(queue.indexOf(items[index]))
 }
 return {setup,describe,start,label,last,summary,manual,watched,hasMarks,enabled:()=>enabled}
}
