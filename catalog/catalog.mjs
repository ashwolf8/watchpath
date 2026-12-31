import {lookupRepair,withRepairs,mergeRows} from './repairs.mjs?v=3503'
import {seriesId,seriesRow,seriesRows,seriesTitle,titleMatches,confirmAired} from './series.mjs?v=3502'
import {regions,regionalPage} from './origins.mjs?v=3502'
import {privateRequest} from './account-tools.mjs?v=3504'
import {editors} from './personal.mjs?v=3504'
import {surprise} from './surprise.mjs?v=3502'
import {comingSoon} from './coming.mjs?v=3490'
import {moodPage} from './moods.mjs?v=3490'
let panels,personalInfo,redrawSoon,offlineCopy
function skeleton(grid,n=12){
 const placeholders=[]
 for(let i=0;i<n;i++){
  const ghost=el('div',null,'wp-ghost')
  ghost.setAttribute('aria-hidden','true')
  ghost.append(el('div'),el('i'),el('i'))
  placeholders.push(ghost)
 }
 grid.replaceChildren(...placeholders)
}
import {scheduleView} from './schedule.mjs?v=3490'
import {makePlayer,playableDate,playableEpisode,episodeQueue,episodePlan} from './playback.mjs?v=3503'
import {metadata,clearScheduleCache,cardData,hydrate,rating,runtime,picture} from './metadata.mjs?v=3490'
import {normal,words,bucket,rank,typo,matchesFilters} from './search.mjs?v=3490'
const $=s=>document.querySelector(s),dlg=$('#detail'),q=$('#q')
const app=window.webkit?.messageHandlers?.catalog,frame=parent!==window
const valid=id=>/^[mt][1-9]\d{0,9}$/.test(id)
const modes={movie:'movies',tv:'TV shows',anime:'anime titles',saved:'saved titles',schedule:'premieres'}
const params=new URLSearchParams(location.search)
const inline=frame&&['movie','tv','anime'].includes(params.get('browse'))
const titleOnly=frame&&params.get('detail')==='1'
let selection=null
let lang='en',sort='popular'
try{if(localStorage.getItem('wp:lang')==='ar')lang='ar'}catch{}
function language(code){
 lang=code
 try{localStorage.setItem('wp:lang',lang)}catch{}
 $('#lang').value=lang
}
language(lang)
$('#lang').onchange=e=>{language(e.target.value);page=0;display()}
$('#sort').onchange=e=>{sort=e.target.value;page=0;display()}
const pageSize=24,store={},cached=new Map()
let mode='movie',page=0,meta,anime={},generation=0,delay,focused='',guideSeq=0
function el(tag,txt,cls){
 const node=document.createElement(tag)
 if(txt!=null)node.textContent=txt
 if(cls)node.className=cls
 return node
}
function btn(label,fn,cls){
 const b=el('button',label,cls);b.onclick=fn;return b
}
function link(label,url){
 const a=el('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a
}
function send(data){
 if(app)app.postMessage(JSON.stringify(data))
 else if(frame)parent.postMessage(data,location.origin)
}
const savedKeys=new Map()
function load(record){
 savedKeys.clear()
 for(const [id,v] of Object.entries(record||{})){
  if(!valid(id))continue
  if(!v){delete store[id];continue}
  try{
   const r=JSON.parse(v)
   if(typeof r.title==='string'&&r.title.length<=500&&[1,2].includes(r.state)){
    const key=seriesId(id)
    if(!savedKeys.has(key))savedKeys.set(key,new Set())
    savedKeys.get(key).add(id)
    if(key===id||!store[key])store[key]=r
   }
  }catch{}
 }
}
function change(id,obj){
 if(obj)obj.addedAt=store[id]?store[id].addedAt||store[id].listAt||store[id].watchedAt:Date.now()
 if(obj)store[id]=obj;else delete store[id]
 const value=obj?JSON.stringify(obj):''
 // Keep existing library keys intact. Never translate a fragment's playback
 // checkpoint into an unrelated episode in the complete series.
 const keys=savedKeys.get(id)||new Set([id])
 for(const key of keys)send({action:'save',id:key,value})
 if(!obj)savedKeys.delete(id)

}
let pathSeries=[],calendarRange=0
async function showPremiere(event){
 const seq=generation
 if(event.id){open([event.id,event.title],event.n?event:undefined);return}
 try{
  const item=await metadata('find',{kind:'tv',imdb:event.im},lang)
  if(seq===generation&&!dlg.open)open([item.id,item.title||event.title],event)
 }catch{
  if(seq!==generation||dlg.open)return
  const article=$('article')
  article.replaceChildren(el('h2',event.title),el('p','S'+event.s+' E'+event.n+' · '+(event.name||'Episode')),el('p','TMDB details are unavailable. The broadcast is still listed by TVmaze.'))
  dlg.showModal()
 }
}
function showSchedule(seq){
 const active=()=>seq===generation&&mode==='schedule'
 $('#summary').textContent='Upcoming movies and episodes from your library and watch paths.'
 return scheduleView({box:$('#calendar'),panels,change,store,paths:pathSeries,lang,metadata,json,active,el,btn,picture,
  select:showPremiere,refresh:()=>{if(active()){clearScheduleCache();display()}},
  range:calendarRange,setRange:n=>calendarRange=n})
}
let refreshTitleButtons
const playback=makePlayer(data=>{
 send(data)
 if(data.id==='delay'||data.id.startsWith('elapsed-'))return
 const id=data.id.split('-')[0]
 const b=store[id],mark=JSON.parse(data.value)
 if(!b)return
 if(!libraryStatus.paused(b.list)&&(b.state===2||b.listAt&&mark.at>b.listAt)){
  change(id,{...b,state:1,list:undefined,listAt:undefined,watchedAt:undefined})
 }
 if(focused===id)refreshTitleButtons?.()
})
let directory=null,pathView=false,lastTitles=null
function setupDirectory(data){
 if(!app||!Array.isArray(data?.groups)||!Array.isArray(data?.titles))return
 directory=data
 document.body.classList.add('app-browse')
 if($('#browseChoice'))return
 const choice=el('div')
 choice.id='browseChoice';choice.setAttribute('role','group');choice.setAttribute('aria-label','Browse mode')
 function toggle(value){
  if(pathView===value)return
  if(value){
   lastTitles={term:q.value,page,sort}
   q.value='';page=0
  }else{
   q.value=lastTitles.term;page=lastTitles.page;sort=lastTitles.sort
  }
  pathView=value
  display()
 }
 choice.append(btn('Titles',()=>toggle(false)),btn('Watch paths',()=>toggle(true)))
 $('nav').after(choice)
}
function appBrowseControls(){
 const choice=$('#browseChoice')
 if(!choice)return
 const titles=['movie','tv','anime'].includes(mode)
 choice.hidden=!titles
 if(!titles)pathView=false
 choice.firstChild.setAttribute('aria-pressed',String(!pathView))
 choice.lastChild.setAttribute('aria-pressed',String(pathView))
 q.placeholder=pathView?'Search paths and titles':'Search '+modes[mode]
 document.body.classList.toggle('path-view',pathView)
 if(titles)$('h1').textContent=({movie:'Movies',tv:'TV Shows',anime:'Anime'})[mode]
}
function appPathList(term){
 const entries=directory.titles.filter(([,kind])=>mode==='anime'||kind===mode)
 const found=directory.groups.filter(g=>{
  if(mode==='anime'&&!g.anime)return false
  const titles=entries.filter(r=>r[3].includes(g.key))
  return titles.length&&(!term||normal(g.name).includes(term)||titles.some(r=>normal(r[2]).includes(term)))
 })
 $('#sort').hidden=true
 $('#status').textContent=found.length?found.length+' watch paths':'No matching paths'
 for(const group of found){
  $('#list').append(btn(group.name+'  ›',()=>send({action:'watchPath',id:group.key}),'app-path'))
 }
}
function appCandidates(row){
 const names=[row[1],selection?.title,cardData(row[0],lang)?.title,anime[row[0]]?.title].filter(Boolean).map(normal)
 const candidates=new Map()
 for(const [imdb,kind,title,keys] of directory.titles){
  if(kind!==type(row[0]))continue
  if(!names.includes(normal(title.replace(/\s+[·—–-]\s*(?:Season\s*\d+|E\d+).*$/i,''))))continue
  const entry=candidates.get(imdb)||{imdb,groups:[]}
  entry.groups.push(...directory.groups.filter(g=>keys.includes(g.key)))
  candidates.set(imdb,entry)
 }
 return [...candidates.values()].slice(0,4)
}
function setup({saved,kind,personal,offline,accent,recents:recentTerms,player,autoplay,countdown,animeLabels,animeFeed,paths,browse,selected,directory:pathsData}){
 recents=Array.isArray(recentTerms)?recentTerms.filter(x=>typeof x==='string'&&x.length<=120).slice(0,8):[]
 const color=personal?.people?.[personal.current]?.color||accent
 if(libraryTools.colors.includes(color))document.documentElement.style.setProperty('--accent',color)
 offlineCopy=offline
 setupDirectory(pathsData)
 if(inline){
  mode=params.get('browse')
  playback.setup({saved});load(saved)
  // The input can be used before the parent finishes the start handshake.
  // Restore a prior browse session only when the field is still untouched.
  if(!q.value&&!q.dataset.edited){
   q.value=browse?.query||''
   region=Object.hasOwn(regions,browse?.region)?browse.region:''
   regionYear=region&&/^\d{4}$/.test(browse?.regionYear)?browse.regionYear:''
   page=browse?.page||0;sort=browse?.sort||'popular'
  }
  if(meta)display()
  return
 }
 pathSeries=Array.isArray(paths)?paths:[]
 personalInfo=personal||profiles.info({})
 personalInfo.enabled=!!personal
 panels=editors({el,btn,send,app,personal:personalInfo})
 if(kind==='reminders'||kind==='history'||kind==='profiles'||kind==='reviews'||personal?.path){
  direct=true;document.body.classList.add('title-only')
  if(kind==='reminders')panels.preferences(true)
  else if(kind==='history')panels.history()
  else if(kind==='profiles')panels.accounts()
  else if(kind==='reviews')panels.reviews()
  else panels.review(personal.path.id,personal.path.title,()=>{},personal.path,true)
  return
 }
 playback.setup({saved,player,autoplay,countdown,viewer:personalInfo.connected?{request:v=>privateRequest(send,v),slot:personalInfo.current}:null});episodeTypes.update(animeLabels);episodeTypes.install(animeFeed)
 load(saved)
 if(kind==='lists'||kind==='surprise'){
  document.body.classList.add('title-only')
  redrawSoon=kind==='lists'?panels.customLists(open,picture,store):surprise({choices:personalInfo.choices,el,btn,send,store,change,open,lang})
  return
 }
 if(kind==='moods'){
  document.body.classList.add('title-only')
  redrawSoon=moodPage({el,btn,metadata,picture,lang,store,playback,personal:personalInfo,open,send,skeleton})
  return
 }
 if(kind==='soon'){
  document.body.classList.add('title-only');mode='soon'
  redrawSoon=comingSoon({el,btn,metadata,picture,lang,store,change,open,send,panels,skeleton})
  return
 }
 if(/^trailer:[\w-]{11}$/.test(kind)){
  direct=true
  showTrailer(kind.slice(8)).addEventListener('close',()=>send({action:'exit'}))
  return
 }
 if((titleOnly||app)&&selected&&valid(selected.row?.[0])){
  selection=selected;mode=kind;direct=true
  if(selected.alias)anime[selected.row[0]]=selected.alias
  open(selected.row)
  return
 }
 const episode=/^episode:(t[1-9]\d{0,8}):(\d{1,4}):(\d{1,5})$/.exec(kind)
 if(episode){
  mode='tv';direct=true
  open([episode[1],'Episode details'],{s:+episode[2],n:+episode[3],released:true})
  return
 }
 const handoff=/^(movie|tv):(tt[0-9]{5,10})$/.exec(kind)
 if(handoff){mode=handoff[1];directOpen(handoff[1],handoff[2]);return}
 if(Object.hasOwn(modes,kind))mode=kind
 if(meta||directory||mode==='saved'||mode==='schedule')display()
 if(app&&!meta&&mode!=='schedule')init()
}
window.receiveCatalog=setup
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==parent)return
 if(e.data?.action==='start')setup(e.data)
 if(inline&&e.data?.action==='saved'){
  for(const id of Object.keys(store))delete store[id]
  playback.setup({saved:e.data.saved});load(e.data.saved)
  for(const card of document.querySelectorAll('#list .row')){
   const art=card.querySelector('.art'),entry=store[card.dataset.titleId]
   art.querySelector('.saved')?.remove()
   posterProgress(art,card.dataset.titleId)
   if(entry)art.append(el('span',libraryStatus.of(entry,playback.summary(card.dataset.titleId))==='completed'?'✓':'★','saved'))
  }
 }
})
$('#back').onclick=()=>frame||app?send({action:'exit'}):location.assign('/')
$('.close').onclick=()=>dlg.close()
dlg.onclose=()=>{trail.length=0;currentTitle=null;focused='';detailSeq++;guideSeq++;if(direct)send({action:'exit'});else if(redrawSoon)redrawSoon();else display()}
function current(){return meta?.day||''}
async function json(url){
 const r=await fetch(url,{signal:AbortSignal.timeout(20000),credentials:'omit',cache:'no-cache'})
 if(!r.ok)throw Error('Data unavailable')
 return r.json()
}
async function part(key){
 if(cached.has(key))return cached.get(key)
 const request=json('data/'+key+'.json?v='+current())
 if(cached.size>=12)cached.delete(cached.keys().next().value)
 cached.set(key,request)
 try{return await request}
 catch(error){if(cached.get(key)===request)cached.delete(key);throw error}
}
const type=id=>id.startsWith('t')?'tv':'movie'
const label=id=>type(id)==='tv'?'TV series':'Film'
const name=([id,title])=>anime[id]?.title||title
function filter(row){
 const [id]=row
 return mode==='saved'?!!store[id]:mode==='anime'?!!anime[id]:mode===type(id)
}
function localText(tag,txt,cls){
 const e=el(tag,txt,cls);e.dir='auto';return e
}
function mediaImage(url,cls){
 const img=el('img',null,cls)
 img.alt='';img.decoding='async';img.loading=cls==='backdrop'?'eager':'lazy';img.referrerPolicy='no-referrer'
 img.onerror=()=>{
  if(!img.dataset.retried&&url.includes('/w342/')){
   img.dataset.retried='1';img.src=url.replace('/w342/','/w185/');return
  }
  img.remove()
 }
 img.src=url
 return img
}
function posterProgress(art,id){
 art.querySelector('.poster-progress')?.remove()
 const pct=playback.summary(id)?.pct
 if(!pct)return
 const meter=el('progress',null,'poster-progress')
 meter.max=100;meter.value=pct;meter.setAttribute('aria-label',pct+'% watched')
 art.append(meter)
}
function drawCard(b,row,item){
 const [id]=row,a=anime[id],entry=store[id]
 const art=el('span',null,'art '+type(id))
 const src=picture(item?.poster)||a?.poster
 const displayName=seriesTitle(id,item?.title||name(row),lang)
 const fallback=localText('span',displayName,'fallback')
 fallback.setAttribute('aria-hidden','true');art.append(fallback)
 if(src)art.append(mediaImage(src,'poster'))
 const note=[a?'Anime':null,label(id),item?.date?.slice(0,4)||a?.year].filter(Boolean)
 if(!inline&&note.length===1)note.push('#'+id.slice(1))
 if(rating(item))art.append(el('span',rating(item),'score'))
 if(entry)art.append(el('span',libraryStatus.of(entry,playback.summary(id))==='completed'?'✓':'★','saved'))
 posterProgress(art,id)
 b.replaceChildren(art,localText('b',displayName),el('span',note.join(' · '),'meta'))
 b.title=item?.overview||displayName
}
function card(row){
 const b=btn('',()=>{
  rememberQuery()
  if(inline)send({action:'title',row,alias:anime[row[0]],display:cardData(row[0],lang)?.title||name(row)})
  else open(row)
 },'row')
 b.dataset.titleId=row[0]
 drawCard(b,row,cardData(row[0],lang))
 return b
}
function showCards(list,seq){
 list=seriesRows(list)
 const rows=list.map(card)
 $('#list').replaceChildren(...rows)
 const byId=new Map(list.map((r,i)=>[r[0],i]))
 hydrate(list,lang,()=>seq===generation,item=>{
  const i=byId.get(item.id)
  if(i!=null)drawCard(rows[i],list[i],item)
 }).then(()=>{
  if(seq!==generation||!list.length||list.some(row=>cardData(row[0],lang)))return
  $('#status').textContent+=' · Details unavailable'
  $('#retry').hidden=false
 })
}
function tagKey(){
 const key=el('div',null,'key')
 key.append(el('span','Filler','Filler'),el('span','Recap','Recap'))
 return key
}
function mediaAction(row,item,guide){
 if(!playback.enabled())return null
 const id=row[0]
 if(type(id)==='movie'){
  if(!playableDate(item.date))return el('span',item.date?'Upcoming release':'Release date pending','hint')
  const b=btn('',()=>playback.start(id,item.title,0,[{n:0,date:item.date}],0,refresh),'play primary')
  function refresh(){b.textContent='▶ '+playback.label(id,0,0)}
  refresh();return b
 }
 return guide?.action
}
async function seasonQueue(id,num,seasons,fix){
 const part=fix?.parts.find(p=>p.s===num)
 let data
 try{data=await metadata('season',{id,season:num},lang)}
 catch(e){
  if(!part||part.rows.length!==part.count)throw e
  data={episodes:[]}
 }
 const episodes=mergeRows(data.episodes,part)
 const tagged=episodeTypes.season(id,num,seasons)
 const rows=episodeQueue(episodes,num,seasons,tagged)
 if(num>0&&rows.some(r=>!r.date)){
  const show=await metadata('schedule',{id},lang).catch(()=>null)
  confirmAired(id,rows,episodePlan(seasons),show,playableDate)
 }
 return rows
}
// Existing app installs may not pass a catalog feed yet. Refresh in the
// shared catalog too when needed, without delaying details or playback.
let labelRequest
function labelFeed(){
 if(episodeTypes.feed&&Date.now()-episodeTypes.feed.checked<3600000)return Promise.resolve(false)
 if(!labelRequest)labelRequest=fetch(episodeTypes.url,{cache:'no-cache',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)})
  .then(r=>r.ok?r.text():null).then(text=>episodeTypes.install(text)).catch(()=>false)
  .finally(()=>{labelRequest=null})
 return labelRequest
}
const episodePageSize=100
function guideTMDB(id,item,event){
 const seasons=item.seasons.map(r=>r.slice()),title=item.title
 let plan=episodePlan(seasons)
 const box=el('section',null,'episodes')
 const heading=el('div',null,'episode-heading')
 const label=el('h3','Episodes')
 heading.append(label);box.append(heading)
 if(!plan.total&&!plan.specials){
  box.append(el('p','No episodes listed yet.','hint'))
  return {box}
 }
 const size=episodePageSize,loaded=new Map(),tags=new Map()
 const grid=el('div',null,'episode-grid'),panel=el('div',null,'episode-preview')
 grid.setAttribute('role','group')
 panel.setAttribute('aria-live','polite')
 const jump=el('form',null,'episode-jump'),input=el('input')
 input.placeholder='Episode #';input.inputMode='numeric';input.autocomplete='off';input.maxLength=6
 input.setAttribute('aria-label','Jump to episode');input.enterKeyHint='go'
 const submit=el('button','Go');submit.type='submit'
 jump.append(input,submit);heading.append(jump)
 const error=el('div',null,'episode-error');error.setAttribute('role','alert')
 const nav=el('div',null,'episode-nav'),range=el('span')
 const action=playback.enabled()&&plan.total?btn('',()=>panel.querySelector('.play-ep')?.click(),'play primary'):null
 let special=!plan.total,number=1,start=1,request=0,regular=1
 const total=()=>special?plan.specials.count:plan.total
 const locate=n=>special?plan.specials:plan.locate(n)
 const word=()=>special?'Special':'Episode'
 const lastPage=()=>Math.floor((total()-1)/size)*size+1
 function move(text,name,target){
  const b=btn(text,()=>select(target()))
  b.setAttribute('aria-label',name)
  return b
 }
 const first=move('«','First episodes',()=>1),prev=move('‹','Previous episodes',()=>start-size)
 const next=move('›','Next episodes',()=>start+size),last=move('»','Last episodes',()=>lastPage())
 nav.append(first,prev,range,next,last)
 const toggle=btn('Specials',()=>{
  if(!special)regular=number
  special=!special
  select(special?1:regular)
 },'special-toggle')
 const tools=el('div',null,'episode-tools'),key=tagKey()
 if(plan.specials&&plan.total)tools.append(toggle)
 tools.append(key)
 const status=el('div',null,'episode-progress'),bar=el('progress'),counter=el('span')
 bar.setAttribute('aria-label','Episodes watched')
 status.append(counter,bar)
 box.append(status,panel,error,nav,tools,grid)
 jump.onsubmit=e=>{
  e.preventDefault()
  const raw=input.value.trim().replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632))
  if(!/^\d+$/.test(raw)||+raw<1||+raw>total()){
   error.textContent='Enter a number from 1 to '+total().toLocaleString()+'.'
   input.setAttribute('aria-invalid','true');return
  }
  input.blur();select(+raw)
  const active=grid.querySelector('[aria-pressed=true]')
  active?.focus({preventScroll:true})
  active?.scrollIntoView?.({block:'center'})
 }
 function rowsFor(s){
  if(loaded.has(s))return Promise.resolve(loaded.get(s))
  return seasonQueue(id,s,seasons,item.fix).then(rows=>{
   const part=seasons.find(r=>r[0]===s)
   // A season response may already include new episodes while the cached
   // series summary still has yesterday's count. Never pad from a headline.
   if(part&&rows.length>part[2]){
    part[2]=rows.length
    plan=episodePlan(seasons)
    tags.clear();loaded.clear()
    if(!special&&s!==0){
     const count=box.closest('article')?.querySelector('.intro .copy .hint')
     if(count)count.textContent=count.textContent.replace(/\d+ episodes?$/,plan.total+' episodes')
    }
    return rowsFor(s)
   }
   loaded.set(s,rows)
   if(s>0&&rows.length&&box.isConnected&&dlg.open){
    send({action:'save',id:'offline-guide',value:JSON.stringify({id,s,rows:rows.map(r=>[r.n,r.title?.slice(0,100),r.date,r.minutes,r.tag])})})
   }
   return rows
  })
 }
 // Resolve the next source group only at a playback boundary.
 async function following(row){
  const part=plan.locate(row.number+1)
  if(!part||part.s===row.s)return []
  const rows=await rowsFor(part.s)
  return rows[0]?.number===row.number+1?rows:[]
 }
 async function nextUnseen(row){
  for(const p of plan.parts){
   if(p.before+p.count<=row.number)continue
   const list=await rowsFor(p.s)
   for(const v of list){
    if(v.number<=row.number||playback.watched(id,v.s,v.n))continue
    return playableEpisode(v)?v:null
   }
  }
  return null
 }
 function episodeActions(row){
  const token=request,seen=playback.watched(id,row.s,row.n)
  const controls=el('div',null,'episode-actions')
  let confirming=false
  async function mark(bulk){
   if(bulk&&!confirming){
    confirming=true;through.textContent='Confirm through '+row.number
    cancel.hidden=false;return
   }
   controls.querySelectorAll('button').forEach(b=>b.disabled=true)
   const active=()=>token===request&&box.isConnected&&dlg.open
   try{
    let list=[row]
    if(bulk){
     through.textContent='Checking episodes…'
     list=[]
     for(const part of plan.parts){
      if(part.before>=row.number)break
      const rows=await rowsFor(part.s)
      if(!active())return
      list.push(...rows.filter(v=>v.number<=row.number&&playableEpisode(v)))
     }
     if(list.at(-1)?.n!==row.n||list.at(-1)?.s!==row.s)throw Error()
    }
    const next=bulk||!seen?await nextUnseen(row).catch(()=>null):null
    if(!active())return
    if(!playback.manual(id,title,list,bulk,plan.total,next))throw Error()
    select(row.number)
   }catch{
    if(active()){
     error.textContent='Could not verify this selection. Try again or mark a smaller group.'
     controls.querySelectorAll('button').forEach(b=>b.disabled=false)
     reset()
    }
   }
  }
  function reset(){
   confirming=false;through.textContent='Mark watched through '+row.number;cancel.hidden=true
  }
  const through=btn('',()=>mark(true)),cancel=btn('Cancel',reset)
  reset()
  controls.append(btn(seen?'Mark episode unwatched':'Mark episode watched',()=>mark(false)))
  if(row.number>1)controls.append(through,cancel)
  panel.append(controls)
 }

 function paint(){
  const summary=playback.summary(id)
  const fullMark=store[id]?.state===2&&(!store[id].watchedAt||store[id].watchedAt>=(summary?.at||0))
  const count=fullMark?plan.total:Math.min(plan.total,summary?.count||0)
  const shortcut=box.closest('article')?.querySelector('.jump-episodes')
  if(shortcut)shortcut.textContent='Episodes · '+count+' / '+plan.total+' ↓'
  status.hidden=special
  bar.max=plan.total||1;bar.value=count
  const sample=[...loaded].filter(([s])=>s>0).flatMap(([,rows])=>rows.map(v=>v.minutes).filter(m=>m>0&&m<1440))
  const typical=sample.length?sample.reduce((a,b)=>a+b,0)/sample.length:item.runtime
  const estimate=watchProgress.remaining(plan.total,typical,summary,fullMark)
  counter.textContent=count+' of '+plan.total+' watched · '+Math.floor(100*count/(plan.total||1))+'%'
  if(fullMark&&summary?.count!==plan.total)counter.textContent='Marked complete · '+(summary?.count||0)+' episodes tracked individually'
  if(estimate?.left)counter.textContent+=' · '+watchProgress.line(estimate)
  start=Math.floor((number-1)/size)*size+1
  const end=Math.min(start+size-1,total())
  label.textContent=special?'Specials':'Episodes'
  jump.hidden=total()<=30
  input.placeholder=word()+' #';input.setAttribute('aria-label','Jump to '+word().toLowerCase())
  nav.hidden=total()<=size
  prev.disabled=first.disabled=start===1
  next.disabled=last.disabled=end===total()
  range.textContent=start+'–'+end+' of '+total().toLocaleString()
  toggle.textContent=special?'Back to episodes':'Specials'
  grid.setAttribute('aria-label',label.textContent+' '+start+' to '+end)
  let tagged=false
  const tiles=[]
  for(let n=start;n<=end;n++){
   const part=locate(n)
   if(!tags.has(part.s))tags.set(part.s,episodeTypes.season(id,part.s,seasons))
   const list=loaded.get(part.s),row=list?.find(r=>r.number===n)
   const tag=list?row?.tag:tags.get(part.s)?.(n-part.before)
   const seen=row&&playback.watched(id,part.s,row.n)
   const tile=btn(String(n),()=>select(n),'episode-tile')
   tile.setAttribute('aria-pressed',String(n===number))
   tile.setAttribute('aria-label',[word()+' '+n,tag,seen?'Watched':'',row?.title].filter(Boolean).join(' · '))
   if(row?.title)tile.title=row.title
   if(tag){tagged=true;tile.classList.add(tag)}
   if(seen)tile.classList.add('seen')
   tiles.push(tile)
  }
  key.hidden=!tagged
  tools.hidden=!tagged&&!toggle.parentNode
  const focus=grid.contains(document.activeElement)
  grid.replaceChildren(...tiles)
  if(focus)tiles[number-start]?.focus({preventScroll:true})
 }
 function displayRow(rows,index){
  const row=rows[index]
  panel.replaceChildren()
  if(action)action.hidden=true
  if(!row){
   panel.append(el('span',word()+' '+number+' · Details unavailable','hint'))
   return
  }
  const {s,n,date,minutes,overview,tag}=row
  const text=el('div',null,'episode-copy'),caption=el('div',null,'episode-caption')
  caption.append(el('b',word()+' '+number))
  if(tag)caption.append(el('span',tag,'tag '+tag))
  if(playback.watched(id,s,n))caption.append(el('span','✓ Watched'))
  if(personalInfo?.enabled)caption.append(btn('Report',()=>panels.report(id,title,'S'+s+' E'+n+' · Episode '+number),'report-episode'))
  text.append(caption)
  if(row.title)text.append(localText('div',row.title,'episode-title'))
  const upcoming=date>new Date().toISOString().slice(0,10)
  text.append(el('div',[upcoming?'Upcoming':'',date||(row.confirmed?'Aired · Exact date unavailable':'Air date pending'),runtime(minutes)].filter(Boolean).join(' · '),'hint'))
  panel.append(text)
  if(s>0&&playableEpisode(row))episodeActions(row)
  if(playback.enabled()&&s>0&&playableEpisode(row)){
   const name=playback.label(id,s,n)
   const play=btn('▶ '+name,()=>playback.start(id,title,s,rows,index,current=>{
    if(box.isConnected&&dlg.open){
     const target=playback.last(id)
     select(target?.number||current?.number||number)
    }
   },following,plan.total),'play-ep primary')
   play.setAttribute('aria-label',name+' episode '+number)
   panel.append(play)
   action.textContent='▶ '+name.split(' ')[0]+' episode '+number
   action.hidden=false;action.disabled=false
  }
  if(overview){
   const more=btn('Synopsis',()=>{summary.hidden=!summary.hidden;more.setAttribute('aria-expanded',String(!summary.hidden))},'episode-more')
   more.setAttribute('aria-expanded','false')
   const summary=localText('p',overview,'episode-synopsis')
   summary.hidden=true;text.append(more);panel.append(summary)
  }
 }
 async function select(target,source=null){
  const token=++request
  if(action){action.disabled=true;action.hidden=!action.textContent}
  input.value='';input.removeAttribute('aria-invalid');error.textContent=''
  number=target
  const part=locate(target)
  paint()
  panel.replaceChildren(el('span','Loading episode…','hint wp-loading-text'))
  try{
   const rows=await rowsFor(part.s)
   if(token!==request||!box.isConnected||!dlg.open)return
   const index=rows.findIndex(r=>source?r.n===source.n:r.number===target)
   if(source&&index>=0&&rows[index].number<=total())number=rows[index].number
   paint();displayRow(rows,index)
   if(!special&&playback.summary(id)?.count){
    // Load watched tiles on either side of a season boundary on this page.
    for(const p of plan.parts){
     if(p.before>=start+size-1||p.before+p.count<start||loaded.has(p.s)||!playback.hasMarks(id,p.s))continue
     rowsFor(p.s).then(()=>{if(token===request&&box.isConnected)paint()}).catch(()=>{})
    }
   }
   if(source===event&&event){
    if(index<0)panel.replaceChildren(el('span','This episode is not listed yet.','hint'))
    panel.scrollIntoView?.({block:'center'})
   }
  }catch{
   if(token===request){
    if(action)action.hidden=true
    panel.replaceChildren(btn('Retry episode',()=>select(target,source)))
   }
  }
 }
 const latest=playback.summary(id)?.last
 const source=event||(selection?.row[0]===id&&selection.target)||playback.last(id)||(latest?.done?latest:null)
 const part=source?.s===0?plan.specials:plan.parts.find(p=>p.s===source?.s)
 if(part)special=part.s===0
 const initial=part?part.before+1:1
 queueMicrotask(()=>{
  if(!box.isConnected||!dlg.open)return
  select(initial,part?source:null)
  labelFeed().then(changed=>{
   if(!changed||!box.isConnected||!dlg.open||!episodeTypes.feed.shows[id])return
   tags.clear()
   for(const [s,rows] of loaded){
    const tag=episodeTypes.season(id,s,seasons)
    const p=plan.parts.find(p=>p.s===s)
    if(!p||!tag)continue
    for(const row of rows)row.tag=tag(row.number-p.before)
   }
   paint()
   const rows=loaded.get(locate(number).s)
   if(rows&&panel.querySelector('.episode-caption'))displayRow(rows,rows.findIndex(r=>r.number===number))
  })
 })
 return {box,action,paint}
}

// All entry points share this detail view, including direct episode links.
const trail=[]
let currentTitle
function visit(x){
 if(!valid(x?.id)||!x.title||x.id===focused)return
 if(currentTitle)trail.push({...currentTitle,scroll:dlg.scrollTop})
 if(trail.length>24)trail.shift()
 open([x.id,x.original||x.title])
}
function backTitle(){
 const last=trail.pop()
 if(last)open(last.row,last.event,last.scroll)
}
function overlay(name,cls){
 const d=el('dialog',null,'detail-overlay '+cls)
 d.setAttribute('aria-label',name)
 const close=btn('×',()=>d.close(),'overlay-close')
 close.setAttribute('aria-label','Close '+name)
 d.append(close);document.body.append(d)
 d.onclose=()=>d.remove()
 d.showModal()
 return d
}
function showTrailer(key){
 if(!/^[\w-]{11}$/.test(key))return
 const d=overlay('trailer','trailer-view'),video=el('iframe')
 video.title='Official trailer';video.allow='autoplay; encrypted-media; fullscreen; picture-in-picture'
 video.allowFullscreen=true;video.referrerPolicy='strict-origin-when-cross-origin'
 video.src='https://www.youtube-nocookie.com/embed/'+key+'?autoplay=1&playsinline=1&rel=0'
 d.append(el('h3','Official trailer'),video,link('Trouble playing? Open on YouTube ↗','https://www.youtube.com/watch?v='+key))
 return d
}
function rail(title,tiles){
 const section=el('section',null,'detail-rail'),header=el('div',null,'rail-head'),list=el('div',null,'rail-body')
 const h=localText('h3',title)
 header.append(h)
 for(const dir of [-1,1]){
  const move=btn(dir<0?'‹':'›',()=>list.scrollBy({left:dir*list.clientWidth*.85}))
  move.setAttribute('aria-label',(dir<0?'Previous ':'More ')+title)
  header.append(move)
 }
 list.append(...tiles);section.append(header,list)
 const update=()=>{
  const [prev,next]=header.querySelectorAll('button')
  prev.hidden=next.hidden=list.scrollWidth<=list.clientWidth+1
  prev.disabled=list.scrollLeft<=1
  next.disabled=list.scrollLeft+list.clientWidth>=list.scrollWidth-1
 }
 list.onscroll=update
 if(typeof ResizeObserver==='function')new ResizeObserver(update).observe(list)
 else requestAnimationFrame(update)
 return section
}
function tile(title,src,sub,action,cls=''){
 const b=btn('',action,'detail-tile '+cls)
 const art=el('span',null,'tile-art')
 art.append(el('span',title.slice(0,1)))
 if(src)art.append(mediaImage(src,'tile-image'))
 b.append(art,localText('b',title))
 if(sub)b.append(localText('small',sub))
 return b
}
function titleTile(x,openTitle=visit,subtitle=''){
 return tile(x.title,picture(x.poster),subtitle||[x.date?.slice(0,4),type(x.id)==='tv'?'TV':'Film',rating(x)].filter(Boolean).join(' · '),()=>openTitle(x))
}
async function personProfile(p){
 const d=overlay(p.name,'person-view')
 const head=el('div',null,'bio-head'),body=el('div')
 const src=picture(p.photo,'w185')
 if(src)head.append(mediaImage(src,'headshot'))
 const copy=el('div')
 copy.append(localText('h2',p.name),localText('div',p.role||'','hint'))
 head.append(copy)
 d.append(head,body)
 async function load(){
  body.replaceChildren(el('p','Loading credits…','hint'))
  try{
   const data=await metadata('person',{id:p.id},lang)
   if(!d.open)return
   body.replaceChildren()
   if(data.born)copy.append(localText('div',data.born,'hint'))
   if(data.bio)body.append(localText('p',data.bio,'bio'))
   const other=data.items.filter(x=>x.id!==focused&&valid(x.id)&&x.title)
   if(other.length)body.append(rail('Also in',other.map(x=>titleTile(x,item=>{d.close();visit(item)}))))
   else body.append(el('p','No other credits available.','hint'))
  }catch{if(d.open)body.replaceChildren(btn('Retry loading credits',load))}
 }
 load()
}
function creditsAndPicks(item,host){
 const id=item.id
 const people=(item.people||[]).filter(p=>p.name&&Number.isInteger(p.id))
 if(people.length)host.append(rail('Cast',people.map(p=>tile(p.name,picture(p.photo,'w185'),p.role,()=>personProfile(p),'actor'))))
 const boxes=['collection','related','similar'].map(()=>el('div'))
 host.append(...boxes)
 const jobs=[]
 if(item.collection)jobs.push([0,'collection',{id:item.collection},'In this collection'])
 jobs.push([1,'related',{seed:id},'Recommended for you'],[2,'similar',{id},'Similar titles'])
 const result=new Map()
 function draw(){
  if(!host.isConnected)return
  const used=new Set([id])
  for(const [i,op,args,heading] of jobs){
   const data=result.get(i)
   if(!data)continue
   const box=boxes[i]
   if(data.error){
    box.replaceChildren(btn('Retry · '+heading,()=>load(i,op,args),'retry-rail'))
    continue
   }
   const rows=[]
   for(const x of data.items){
    if(!valid(x.id)||!x.title||used.has(x.id))continue
    if(i&&personalInfo?.dismissed?.[x.id])continue
    if(i&&libraryStatus.of(store[x.id],playback.summary(x.id))==='completed')continue
    used.add(x.id);rows.push(x)
    if(i&&rows.length===12)break
   }
   box.replaceChildren()
   if(!rows.length)continue
   const tiles=rows.map(x=>{
    let note=''
    if(!i&&x.date&&item.date){
     note=[x.date.slice(0,4),x.date<item.date?'Earlier film':x.date>item.date?'Later film':''].filter(Boolean).join(' · ')
    }
    return titleTile(x,visit,note)
   })
   box.append(rail(i?heading:data.name||heading,tiles))
  }
 }
 async function load(i,op,args){
  try{result.set(i,await metadata(op,args,lang))}
  catch{result.set(i,{error:true,items:[]})}
  draw()
 }
 const observe=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
  if(!entries.some(e=>e.isIntersecting))return
  observe.disconnect();for(const job of jobs)load(...job)
 },{root:dlg,rootMargin:'650px'}):null
 if(observe)observe.observe(host)
 else for(const job of jobs)load(...job)
}


function information(box,row,item){
 const [id,title]=row,a=anime[id]
 const hero=el('div',null,'hero')
 const backdrop=picture(item?.backdrop,innerWidth>=760?'w1280':'w780')
 if(backdrop)hero.append(mediaImage(backdrop,'backdrop'))
 const intro=el('div',null,'intro'),copy=el('div',null,'copy')
 const poster=picture(item?.poster)||a?.poster
 if(poster){
  const art=mediaImage(poster,'cover')
  art.loading='eager'
  intro.append(art)
 }
 const heading=seriesTitle(id,item?.title||name(row),lang)
 const listed=item?.seasons?episodePlan(item.seasons).total:item?.episodes
 copy.append(el('div',[a?'Anime':null,label(id),item?.date?.slice(0,4)||a?.year,runtime(item?.runtime),listed?listed+' episode'+(listed===1?'':'s'):null].filter(Boolean).join(' · '),'hint'),localText('h2',heading))
 const original=item?.original||title
 const other=[...new Set([original,item?.title].filter(t=>t&&t!==heading))]
 if(other.length)copy.append(localText('div',other.join(' · '),'hint'))
 if(rating(item)){
  const votes=el('div',null,'votes')
  votes.append(el('b',rating(item)+' / 10'),el('span','TMDB · '+item.votes.toLocaleString()+' votes'))
  copy.append(votes)
 }else if(item?.votes===0)copy.append(el('div','No TMDB ratings yet','hint'))
 intro.append(copy);hero.append(intro)
 box.replaceChildren(hero)
 if(item?.genres?.length){
  const genres=el('div',null,'genres')
  for(const name of item.genres)genres.append(localText('span',name))
  copy.append(genres)
 }
 const facts=el('div',null,'facts')
 for(const [key,value] of [[item?.date>new Date().toISOString().slice(0,10)?'Scheduled':type(id)==='tv'?'Premiere':'Released',item?.date],['Director',item?.directors?.join(', ')],['Created by',item?.creators?.join(', ')],['Cast',item?.people?.length?null:item?.cast?.join(', ')]]){
  if(!value)continue
  const line=el('div');line.append(el('strong',key),localText('span',value));facts.append(line)
 }
 return facts
}
let detailSeq=0,direct=false
async function directOpen(kind,imdb){
 direct=true
 const h=$('article')
 h.replaceChildren(el('p','Finding TMDB details…'))
 if(!dlg.open)dlg.showModal()
 const seq=++detailSeq
 try{
  const item=await metadata('find',{kind,imdb},lang)
  if(seq===detailSeq&&dlg.open)open([item.id,item.original||item.title])
 }catch{
  if(seq===detailSeq&&dlg.open)h.replaceChildren(el('p','No matching details available right now.'),btn('Try again',()=>directOpen(kind,imdb)))
 }
}
// A similar title is only a candidate. Confirm its TMDB ID before offering an order.
async function relatedPaths(row,box){
 const id=row[0]
 const candidates=directory?appCandidates(row):selection?.row[0]===id?(selection.candidates||[]):[]
 const matches=new Map()
 for(const {imdb,groups} of candidates){
  try{
   const item=await metadata('find',{imdb,kind:type(id)},'en')
   if(!box.isConnected)return
   if(item.id===id)for(const g of groups)matches.set(g.key,g.name)
  }catch{}
 }
 if(!matches.size)return
 const options=el('details',null,'related-paths')
 options.append(el('summary','Watch in order'))
 for(const [key,name] of matches){
  options.append(btn(name+' →',()=>send({action:'watchPath',id:key})))
 }
 box.append(options)
}
// For unreviewed one-episode records, let viewers distinguish remakes or
// regional cuts by year and episode count. Never merge them on title alone.
async function otherListings(item,facts,seq){
 const query=item.original||item.title
 if(!query||query.length>120)return
 const current=()=>seq===detailSeq&&dlg.open&&facts.isConnected
 try{
  const result=await metadata('search',{kind:'tv',query,page:1},lang)
  if(!current())return
  const candidates=result.items.filter(r=>seriesId(r.id)!==item.id&&r.date&&normal(r.original||r.title)===normal(query)).slice(0,3)
  const box=el('div',null,'buttons')
  for(const r of candidates){
   if(!current())return
   const detail=await metadata('detail',{id:seriesId(r.id)},lang).catch(()=>null)
   const total=episodePlan(detail?.seasons||[]).total
   if(total<=1)continue
   box.append(btn([detail.title,detail.date?.slice(0,4),total+' episodes'].filter(Boolean).join(' · '),()=>visit(detail)))
  }
  if(current()&&box.childElementCount)facts.append(el('h3','Other listings with this title'),box)
 }catch{}
}
function open(row,event,scroll=0){
 if(seriesId(row[0])!==row[0])event=undefined
 row=seriesRow(row)
 const [id,title]=row,a=anime[id],article=$('article')
 const addr=type(id)+'/'+id.slice(1)
 currentTitle={row,event}
 focused=id;guideSeq++;article.replaceChildren()
 dlg.setAttribute('aria-label',title)
 if(trail.length)article.append(btn('‹ Back',backTitle,'title-back'))
 const box=el('div'),extra=el('div'),buttons=el('div',null,'buttons')
 const status=el('div','Loading TMDB details…','hint')
 let full,activeGuide
 const renderButtons=refreshTitleButtons=()=>{
  const play=buttons.querySelector('.play')
  const entry=store[id]
  const current=libraryStatus.of(entry,playback.summary(id))
  const changeTo=(state,list)=>{
   const card=cardData(id,lang)
   change(id,state?{runtime:full?.runtime||entry?.runtime,episodes:episodePlan(full?.seasons||[]).total||entry?.episodes,rating:full?.rating||card?.rating||entry?.rating,im:full?.im||entry?.im,release:full?.date||entry?.release||card?.date,genreIds:full?.genreIds?.slice(0,6),origin:full?.origin?.slice(0,4),title:seriesTitle(id,card?.title||entry?.title||title,lang).slice(0,500),state,list,listAt:list?Date.now():undefined,watchedAt:state===2?Date.now():undefined,anime:!!anime[id]||entry?.anime===true||(selection?.row[0]===id&&selection.anime===true),poster:card?.poster||entry?.poster||''}:null)
   renderButtons();activeGuide?.paint?.()
  }
  buttons.replaceChildren(btn(entry?'Remove from saved':'+ Save',()=>changeTo(entry?0:1),'primary'),btn(current==='completed'?'✓ Watched':'Mark watched',()=>current==='completed'?changeTo(1,'planned'):changeTo(2,'completed')))
  if(entry){
   const picker=el('select'),label=el('label','Library status','library-status')
   picker.setAttribute('aria-label','Library status')
   for(const [key,name] of Object.entries(libraryStatus.labels))picker.append(new Option(name,key))
   picker.value=current
   picker.onchange=()=>changeTo(picker.value==='completed'?2:1,picker.value)
   label.append(picker);buttons.append(label)
  }
  if(panels&&personalInfo&&personalInfo.enabled){
   const score=personalInfo.journal[id]?.rating
   buttons.append(btn(score?'★ '+score+'/10 · Review':'Rate & review',()=>panels.review(id,full?.title||entry?.title||title,renderButtons)))
   buttons.append(btn('Add to list',()=>panels.chooseList({id,title:full?.title||entry?.title||title,poster:full?.poster||entry?.poster||cardData(id,lang)?.poster})))
   if(entry)buttons.append(panels.mute(id))
   buttons.append(btn('•••',()=>panels.options(id,full?.title||entry?.title||title,renderButtons),'title-options'))
   buttons.lastChild.setAttribute('aria-label','Title options')
  }
  if(!redrawSoon&&entry&&type(id)==='tv')buttons.append(btn('View schedule',()=>{
   document.body.classList.remove('title-only')
   direct=false;mode='schedule';calendarRange=0;page=0;dlg.close();scrollTo(0,0)
   if(!meta&&!app&&!titleOnly)init()
  },'calendar-link'))
  if(full?.trailer&&/^[\w-]{11}$/.test(full.trailer))buttons.prepend(btn('▶ Trailer',()=>showTrailer(full.trailer),'watch-trailer'))
  if(play)buttons.prepend(play)
  buttons.append(btn(lang==='ar'?'English':'العربية',()=>{language(lang==='ar'?'en':'ar');open(row,event)},'swap'))
 }
 renderButtons()
 const links=el('div',null,'buttons')
 links.append(link('TMDB details ↗','https://www.themoviedb.org/'+addr))
 const related=el('div'),extras=el('div',null,'more-titles'),shortcuts=el('div',null,'detail-jumps')
 buttons.classList.add('detail-actions')
 article.append(box,buttons,shortcuts,status,related,extra,extras)
 if(selection||directory)relatedPaths(row,related)
 information(box,row,cardData(id,lang))
 const refresh=async()=>{
  const seq=++detailSeq
  status.replaceChildren(el('span','Loading TMDB details…','wp-loading-text'))
  try{
   const [detail,fix]=await Promise.all([metadata('detail',{id},lang),lookupRepair(id)])
   const item=withRepairs(detail,fix)
   if(seq!==detailSeq||!dlg.open)return
   full=item;playback.describe(item)
   if(item.overview)send({action:'save',id:'offline-guide',value:JSON.stringify({id,s:0,overview:item.overview.slice(0,700),rows:[]})})
   dlg.setAttribute('aria-label',item.title)
   const facts=information(box,row,item)
   renderButtons()
   extra.replaceChildren()
   if(item.overview)extra.append(localText('p',item.overview,'synopsis'))
   extra.append(facts)
   creditsAndPicks(item,extras)
   const guide=item.seasons?.length?guideTMDB(id,{...item,title:seriesTitle(id,item.title,lang)},event):null
   activeGuide=guide
   shortcuts.replaceChildren()
   const jumpTo=node=>{
    node.tabIndex=-1
    node.focus({preventScroll:true})
    node.scrollIntoView({block:'start'})
   }
   if(guide){
    extra.append(guide.box)
    const jump=btn('Episodes ↓',()=>jumpTo(guide.box))
    jump.className='jump-episodes'
    shortcuts.append(jump)
   }
   if(item.people?.length)shortcuts.append(btn('Cast ↓',()=>jumpTo(extras)))
   if(item.collection)shortcuts.append(btn('Film collection ↓',()=>jumpTo(extras.querySelector('.detail-rail:not(:has(.actor))')||extras)))
   if(item.fix?.maze){
    const credit=el('p','Additional episode listings adapted from ','hint')
    credit.append(link('TVmaze ↗','https://www.tvmaze.com/shows/'+item.fix.maze),' · ',link('CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/'))
    facts.append(credit)
   }
   if(type(id)==='tv'&&episodePlan(item.seasons||[]).total<=1)otherListings(item,facts,seq)
   if(event)extra.prepend(el('p',event.released?'New episode':'Schedule · '+(event.name||event.title)+' · '+event.day,'cal-banner'))
   const play=mediaAction(row,item,guide)
   if(play)buttons.prepend(play)
   if(play?.matches('button'))extra.append(el('p','Playback by BingeAPI · Availability varies by title and region.','hint'))
   status.replaceChildren()
   if(scroll)requestAnimationFrame(()=>{if(seq===detailSeq)dlg.scrollTop=scroll})
  }catch{
   if(seq===detailSeq){
    status.replaceChildren(btn('TMDB unavailable · Retry',refresh))
    if(offlineCopy&&selection?.row?.[0]===id)status.append(el('h3','Offline copy'),el('p',offlineCopy,'offline-copy'))
   }
  }
 }
 function appendAnimeGuide(a){
  const segments=a.parts.filter(p=>p[2])
  const map=el('details')
  map.append(el('summary','Anime guide · '+segments.length+' entries'))
  for(const [season,offset,ref,n] of segments){
   const l=el('p'),url=ref>0?'https://myanimelist.net/anime/'+ref:'https://anilist.co/anime/'+(-ref)
   l.append(link((type(id)==='movie'?'Film':season==='a'?'Series':season==='0'?'Specials':'Part '+season)+(n?' · '+n+' episodes':'')+' ↗',url))
   map.append(l)
  }
  if(segments.length)related.after(map)
 }
 if(a)appendAnimeGuide(a)
 else if(selection?.anime&&selection.row[0]===id){
  json('data/anime.json').then(index=>{
   if(!related.isConnected||!index[id])return
   anime[id]=index[id];appendAnimeGuide(index[id])
  }).catch(()=>{})
 }
 if(type(id)==='tv'){
  const guide=el('section',null,'guide')
  article.append(guide)
  guide.append(btn('Find episode guide on TVmaze',()=>lookup(guide,name(row))))
 }
 article.append(links,el('p','External listings and availability may vary.','hint'))
 if(!dlg.open)dlg.showModal()
 dlg.scrollTop=0
 refresh()
}

let region='',regionYear=''
const extraFilters=$('#extra-filters'),genrePick=$('#genre'),countryPick=$('#country'),scorePick=$('#rating')
const countries='AE AR AT AU BD BE BR CA CH CL CN CO CZ DE DK DZ EG ES FI FR GB GR HK HU ID IE IL IN IQ IR IS IT JO JP KR KW LB MA MX MY NG NL NO NZ PE PH PK PL PS PT QA RO RU SA SE SG SY TH TN TR TW UA US VN ZA'.split(' ')
const countryName=typeof Intl.DisplayNames==='function'?new Intl.DisplayNames(['en'],{type:'region'}):null
for(const [name,id] of countries.map(id=>[countryName?.of(id)||id,id]).sort())countryPick.append(new Option(name,id))
const genres=[['Action',28,10759],['Adventure',12,10759],['Animation',16,16],['Comedy',35,35],['Crime',80,80],['Documentary',99,99],['Drama',18,18],['Family',10751,10751],['Fantasy',14,10765],['History',36],['Horror',27],['Music',10402],['Mystery',9648,9648],['Romance',10749],['Science fiction',878,10765],['Thriller',53],['War',10752,10768],['Western',37,37],['Kids',0,10762],['Reality',0,10764],['Soap',0,10766],['Talk',0,10767]]
for(const [name] of genres)genrePick.append(new Option(name,name))
function filterArgs(kind){
 const group=genres.find(row=>row[0]===genrePick.value)
 return {genre:group?String(group[kind==='tv'?2:1]||0):'',year:regionYear,rating:scorePick.value,
  country:countryPick.value||(region==='ar'?'arabic':region.toUpperCase())}
}
const advanced=()=>!!(genrePick.value||scorePick.value||countryPick.value||(!region&&regionYear))
for(const input of [countryPick,genrePick,scorePick])input.onchange=()=>{
 if(input===countryPick)region=''
 page=0;display()
}
$('#reset-filters').onclick=()=>{
 region=regionYear=countryPick.value=genrePick.value=scorePick.value=''
 page=0;display()
}
function updateFilters(){
 const active=['movie','tv','anime'].includes(mode)&&!pathView
 extraFilters.hidden=!active
 if(!active)return
 for(const option of genrePick.options){
  const g=genres.find(row=>row[0]===option.value)
  option.hidden=!!g&&mode!=='anime'&&!g[mode==='tv'?2:1]
  if(mode==='tv'&&g)option.hidden||=['Adventure','Fantasy'].includes(g[0])
  if(g)option.textContent=mode==='tv'&&g[0]==='Action'?'Action & Adventure':mode==='tv'&&g[0]==='Science fiction'?'Sci-Fi & Fantasy':g[0]
 }
 const count=[genrePick.value,countryPick.value,regionYear,scorePick.value].filter(Boolean).length
 extraFilters.querySelector('summary').textContent=count?'Filters · '+count:'Filters'
}
let recents=[]
function showRecents(){
 const box=$('#recent-searches')
 box.replaceChildren()
 box.hidden=!!q.value||!recents.length||pathView||!['movie','tv','anime'].includes(mode)
 if(box.hidden)return
 box.append(el('span','Recent'))
 for(const term of recents)box.append(btn(term,()=>{q.value=term;page=0;display()}))
 box.append(btn('Clear',()=>{recents=[];saveRecents();showRecents()},'clear-history'))
}
function saveRecents(){
 const value=JSON.stringify(recents)
 if(app)send({action:'save',id:'recent',value})
 else send({action:'recent',value})
}
function rememberQuery(){
 const term=q.value.trim()
 if(!term||term.length>120||pathView)return
 recents=[term,...recents.filter(s=>normal(s)!==normal(term))].slice(0,8)
 saveRecents()
}
q.onkeydown=e=>{
 if(e.key!=='Enter'||e.isComposing)return
 e.preventDefault();clearTimeout(delay);rememberQuery();page=0;q.blur();display()
}
async function nearMatches(term,rows=[]){
 if(!meta||term.length<4||/^\d+$/.test(term))return []
 const scope=mode
 let choices=[]
 if(mode!=='anime'){
  const popular=await part('spelling-'+mode).catch(()=>[])
  if(scope!==mode)return []
  choices=[...popular,...rows]
 }
 if(mode==='anime'||mode==='tv'||mode==='movie'){
  for(const [id,a] of Object.entries(anime)){
   if(mode!=='anime'&&type(id)!==mode)continue
   if([a.title,a.original,...(a.aliases||[])].some(t=>t&&typo(t,term)))choices.unshift([id,a.title,term])
  }
 }
 const out=new Map()
 for(const row of choices){
  if(row[2]===term||typo(row[1],term))out.set(row[0],row.slice(0,2))
  if(out.size>=12)break
 }
 return [...out.values()]
}
async function filterPage(seq,term){
 const active=()=>seq===generation,kind=mode
 const search=!!term,animeOnly=kind==='anime'
 $('#sort').hidden=search
 if(sort!=='top')sort='popular'
 for(const opt of $('#sort').options)opt.hidden=!['top','popular'].includes(opt.value)
 $('#sort').value=sort
 if(inline)send({action:'browseState',query:q.value,page,sort,region,regionYear})
 const matches=[],seen=new Set()
 let pages=0
 const accept=(x,k)=>{
  if(!x||seen.has(x.id)||animeOnly&&!anime[x.id])return
  if(!matchesFilters(x,filterArgs(k)))return
  matches.push([x.id,x.original||x.title]);seen.add(x.id)
 }
 async function verify(ids){
  for(let i=0;i<ids.length&&active();i+=6){
   if(i)await new Promise(resolve=>setTimeout(resolve,350))
   const data=await metadata('cards',{ids:ids.slice(i,i+6).join(',')},lang)
   for(const x of data.items)accept(x,type(x.id))
  }
 }
 try{
  for(const k of animeOnly?['tv','movie']:[kind]){
   const filters=filterArgs(k)
   if(filters.genre==='0')continue
   if(search&&/^\d{1,9}$/.test(term)){
    await verify([k[0]+term]).catch(()=>{});continue
   }
   const args={kind:k,page:page+1}
   if(search)args.query=q.value.trim()
   else{
    Object.assign(args,filters,{order:sort})
    if(animeOnly)args.genre=[...new Set(['16',filters.genre].filter(Boolean))].join(',')
   }
   const data=await metadata(search?'search':'filter',args,lang)
   if(!active())return
   pages=Math.max(pages,data.pages||0)
   const missing=[]
   for(const x of data.items){
    if(animeOnly&&!anime[x.id])continue
    if(search&&filters.country&&filters.country!=='arabic'&&!x.origin)missing.push(x.id)
    else if(search)accept(x,k)
    else if(!seen.has(x.id)){matches.push([x.id,x.original||x.title]);seen.add(x.id)}
   }
   if(missing.length)await verify(missing)
  }
  if(!active())return
  if(search&&animeOnly&&!page&&!matches.length){
   const local=Object.entries(anime).filter(([,a])=>[a.title,a.original,...(a.aliases||[])].some(t=>t&&rank(t,term)<4)).slice(0,12)
   if(local.length)await verify(local.map(([id])=>id))
  }
  if(search&&!page&&!matches.length){
   const guesses=await nearMatches(term)
   if(guesses.length)await verify(guesses.map(r=>r[0]))
  }
  if(!active())return
  showCards(matches,seq)
  $('#status').textContent=matches.length?matches.length+' matches on this page':pages>page+1?'No matches here. Try the next page.':'No matches. Try clearing a filter.'
  $('#page').textContent=pages?'Page '+(page+1)+' of '+pages:''
  $('#prev').disabled=!page;$('#next').disabled=page+1>=pages
 }catch{if(active())problem()}
}


const origins=$('#origins'),yearPick=$('#origin-year')
for(const [key,label] of Object.entries(regions)){
 const b=btn(label,()=>{region=key;countryPick.value='';if(!key)regionYear='';page=0;sort='popular';display()})
 b.dataset.region=key
 origins.append(b)
}
for(let n=new Date().getFullYear()+2;n>=1880;n--)yearPick.append(new Option(String(n),String(n)))
yearPick.onchange=()=>{regionYear=yearPick.value;page=0;display()}
function filterControls(){
 const enabled=(mode==='tv'||mode==='movie')&&!pathView
 origins.hidden=!enabled
 for(const b of origins.children)b.setAttribute('aria-pressed',String(b.dataset.region===region))
 yearPick.hidden=false
 updateFilters();showRecents()
 yearPick.value=regionYear
}
async function displayRegion(seq){
 const term=q.value.trim(),kind=mode
 $('#sort').hidden=!!term
 if(term||sort!=='top')sort='popular'
 for(const opt of $('#sort').options)opt.hidden=!['top','popular'].includes(opt.value)
 $('#sort').value=sort
 if(inline)send({action:'browseState',query:q.value,page,sort,region,regionYear})
 try{
  const data=await regionalPage({kind,group:region,year:regionYear,term,order:sort,page,size:pageSize,lang,part,metadata,active:()=>seq===generation})
  if(seq!==generation)return
  const {rows,pages,count}=data
  const limit=Math.min(500,pages)
  if(page>0&&page>=limit){page=0;return display()}
  showCards(rows,seq)
  const label=regions[region]+' '+modes[kind]
  $('#status').textContent=rows.length?((count!=null&&pages<=500?count.toLocaleString()+' ':'')+label+(pages>500?' · Choose a year for more':'')):limit>1?'No matches on this page. Try another page.':'No matches. Try another title or year.'
  $('#page').textContent=limit?'Page '+(page+1)+' of '+limit:''
  $('#prev').disabled=!page;$('#next').disabled=page+1>=limit
 }catch{if(seq===generation)problem()}
}
async function results(query){
 if(mode==='saved')return Object.entries(store).reverse().map(([id,v])=>[id,v.title])
 if(!query){
  const start=page*pageSize
  const list=await part(mode+'-'+Math.floor(start/meta.size))
  let result=list.slice(start%meta.size,start%meta.size+pageSize)
  if(result.length<pageSize&&start+result.length<meta.counts[mode])result.push(...(await part(mode+'-'+(Math.floor(start/meta.size)+1))).slice(0,pageSize-result.length))
  return result
 }
 let rows=[]
 if(mode==='anime'){
  rows=(await Promise.all(Array.from({length:Math.ceil(meta.counts.anime/meta.size)},(_,i)=>part('anime-'+i)))).flat()
 }else if(/^\d+$/.test(query)&&Number(query)>0){
  const id=(mode==='movie'?'m':'t')+Number(query)
  const list=await part('id-'+(Number(query)%256))
  const item=list.find(r=>r[0]===id)
  if(item)rows.push(item)
  const k=bucket(query)
  if(meta.shards[k])rows=rows.concat((await part('s'+k)).filter(r=>r[0]!==id&&filter(r)))
 }else{
  const tokens=words(query)
  const keys=tokens.filter(s=>Array.from(s).length>=2).map(bucket)
  const k=keys.sort((a,b)=>meta.shards[a]-meta.shards[b])[0]??bucket(tokens[0])
  if(meta.shards[k])rows=(await part('s'+k)).filter(filter)
 }
 return rows
}
async function display(){
 if(direct||redrawSoon)return
 const seq=++generation,term=normal(q.value),start=page*pageSize
 document.querySelectorAll('[data-k]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.k===mode)))
 const schedule=mode==='schedule'
 document.querySelector('main').classList.toggle('calendar-open',schedule)
 $('#calendar').hidden=!schedule
 $('h1').textContent=schedule?'Release schedule':'Full catalog'
 appBrowseControls()
 filterControls()
 if(schedule)return showSchedule(seq)
 $('#summary').textContent=meta?Object.entries(meta.counts).map(([k,n])=>n.toLocaleString()+' '+modes[k]).join(' · '):'Checking the latest library…'
 $('#retry').hidden=true;$('#prev').disabled=$('#next').disabled=true
 $('#list').replaceChildren();$('#page').textContent=''
 if(directory&&pathView)return appPathList(term)
 skeleton($('#list'))
 $('#status').textContent='Loading…'
 const discover=mode==='tv'||mode==='movie'
 if((discover||mode==='anime')&&advanced())return filterPage(seq,term)
 if(discover&&region)return displayRegion(seq)
 $('#sort').hidden=!discover
 const searching=term.length>=2&&!/^\d+$/.test(term)
 for(const opt of $('#sort').options)opt.hidden=searching?!['search','index'].includes(opt.value):['search','index'].includes(opt.value)
 if(searching&&!['search','index'].includes(sort))sort='search'
 if(!searching&&['search','index'].includes(sort))sort='popular'
 $('#sort').value=sort
 if(inline)send({action:'browseState',query:q.value,page,sort})
 let offline=false
 if(discover&&sort!=='popular'&&sort!=='index'&&(searching||!term)){
  try{
   const result=await metadata(sort,{kind:mode,page:page+1,...(searching?{query:q.value.trim()}:{})},lang)
   if(seq!==generation)return
   const aliases=mode==='tv'&&searching&&page===0?titleMatches(term):[]
   if(result.items.length||aliases.length){
    const direct=result.items.map(x=>[x.id,x.original||x.title])
    const partial=searching&&!page&&!aliases.length&&!result.items.some(x=>[x.title,x.original].some(t=>t&&normal(t).includes(term)))
    const suggestions=partial?await nearMatches(term):[]
    if(seq!==generation)return
    showCards([...aliases,...direct,...suggestions],seq)
    $('#status').textContent=suggestions.length?'TMDB matches and similar spellings':sort==='search'?'TMDB matches':sort==='top'?'Top rated':'Trending this week'
    $('#page').textContent='Page '+(page+1)+' of '+Math.max(1,result.pages)
    $('#prev').disabled=!page;$('#next').disabled=page+1>=result.pages
    return
   }
  }catch{if(seq!==generation)return;offline=true}
 }
 if(!meta&&mode!=='saved'){if(!$('#updated').textContent&&$('#summary').textContent.startsWith('Unavailable'))problem();return}
 try{
  const list=await results(term)
  if(seq!==generation)return
  let visible,total,approximate=false
  if(term||mode==='saved'){
   const groups=[[],[],[],[]]
   for(const row of list){
    const [id,title]=row
    let score=!term||id.slice(1)===term?0:rank(title,term)
    const a=anime[id]
    if(term&&a)for(const other of [a.title,...a.aliases])score=Math.min(score,rank(other,term))
    if(score<4)groups[score].push(row)
   }
   if(term&&mode!=='anime'&&mode!=='saved'){
    // English anime aliases can fall into a different shard from the original title.
    const known=new Set(groups.flat().map(r=>r[0]))
    for(const [id,a] of Object.entries(anime)){
     if(type(id)!==mode||known.has(id))continue
     const score=Math.min(...[a.title,...a.aliases].map(t=>rank(t,term)))
     if(score<4)groups[score].push([id,a.original||a.title])
    }
   }
   let hits=mode==='tv'?seriesRows([...titleMatches(term),...groups.flat()]):groups.flat()
   if(mode==='anime'&&term&&(!hits.length||/[\u0600-\u06ff]/.test(term))){
    const extra=await Promise.all(['tv','movie'].map(kind=>metadata('search',{kind,query:q.value.trim(),page:1},lang).catch(()=>({items:[]}))))
    const known=new Set(hits.map(r=>r[0]))
    for(const x of extra.flatMap(r=>r.items))if(anime[x.id]&&!known.has(x.id))hits.push([x.id,x.original||x.title])
   }
   if(!hits.length&&mode!=='saved'&&term){
    hits=await nearMatches(term,list)
    approximate=hits.length>0
   }
   if(seq!==generation)return
   total=hits.length;visible=hits.slice(start,start+pageSize)
  }else{visible=list;total=meta.counts[mode]}
  if(start>=total&&page>0){page=0;return display()}
  showCards(visible,seq)
  $('#status').textContent=total?(term?total.toLocaleString()+' matches':mode==='saved'?total+' saved':'Popular '+modes[mode]):mode==='saved'?'No saved titles here yet.':'No match. Try the original title or a TMDB ID.'
  $('#page').textContent=total?(start+1).toLocaleString()+'–'+(start+visible.length).toLocaleString()+' of '+total.toLocaleString():''
  if(approximate)$('#status').textContent='Similar spellings'
  if(offline)$('#status').textContent='Showing the original index · TMDB unavailable'
  $('#prev').disabled=!page;$('#next').disabled=start+pageSize>=total
 }catch{if(seq===generation)problem()}
}
function problem(){
 $('#list').replaceChildren()
 if(!meta)$('#summary').textContent='Unavailable · Your saved titles are still on this device.'
 $('#status').textContent='Could not load the catalog. Check your connection and try again.'
 $('#retry').hidden=false
}
async function init(){
 if(!meta&&!redrawSoon&&!direct&&!$('#list').childElementCount)skeleton($('#list'))
 try{
  const m=await json('data/manifest.json?v='+Math.floor(Date.now()/3600000))
  if(m.format!==1)throw Error()
  const aliases=await json('data/anime.json?v='+m.day)
  cached.clear();meta=m;anime=aliases
  if(mode!=='schedule')$('#summary').textContent=Object.entries(m.counts).map(([k,n])=>n.toLocaleString()+' '+modes[k]).join(' · ')
  const [mm,dd,yyyy]=m.day.split('_')
  $('#updated').textContent='Updated '+dd+'/'+mm+'/'+yyyy
  if(mode!=='schedule')display()
 }catch{if(mode!=='schedule')problem()}
}
async function lookup(box,title){
 const seq=++guideSeq
 box.replaceChildren(el('p','Looking up episode guides…'))
 try{
  const matches=await json('https://api.tvmaze.com/search/shows?q='+encodeURIComponent(title))
  if(seq!==guideSeq)return
  box.replaceChildren(el('p',matches.length?'Choose the matching show to see aired episodes.':'No guide found for this title.','hint'))
  for(const {show} of matches.slice(0,6))if(Number.isSafeInteger(show.id))box.append(btn([show.name,show.premiered?.slice(0,4),show.language].filter(Boolean).join(' · '),()=>episodes(box,show)))
 }catch{if(seq===guideSeq)box.replaceChildren(btn('Retry TVmaze search',()=>lookup(box,title)))}
}
async function episodes(box,show){
 const seq=++guideSeq
 box.replaceChildren(el('p','Loading aired episodes…'))
 try{
  const eps=await json('https://api.tvmaze.com/shows/'+show.id+'/episodes')
  if(seq!==guideSeq)return
  const aired=eps.filter(e=>e.number&&Date.parse(e.airstamp)<=Date.now())
  box.replaceChildren(link(show.name+' · TVmaze ↗','https://www.tvmaze.com/shows/'+show.id))
  if(!aired.length){box.append(el('p','No confirmed aired episodes.'));return}
  const list=el('div'),more=btn('Show more episodes',append)
  let end=aired.length
  function append(){
   const from=Math.max(0,end-episodePageSize)
   while(end>from){
    const e=aired[--end]
    list.append(localText('p','Episode '+(end+1)+' · '+(e.name||e.airdate)))
   }
   more.hidden=end===0
  }
  box.append(list,more);append()
 }catch{if(seq===guideSeq)box.replaceChildren(btn('Retry episode guide',()=>episodes(box,show)))}
}
function paginate(delta){
 page+=delta;display()
 if(inline)send({action:'pageTop'});else scrollTo(0,0)
}
$('#prev').onclick=()=>paginate(-1)
$('#next').onclick=()=>paginate(1)
$('#retry').onclick=()=>meta?display():init
q.oninput=()=>{q.dataset.edited='1';showRecents();page=0;generation++;clearTimeout(delay);delay=setTimeout(display,260)}
document.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{
 if(directory){if(mode!==b.dataset.k||pathView)q.value='';pathView=false}
 if(mode!==b.dataset.k){region='';regionYear=countryPick.value=genrePick.value=scorePick.value=''}
 mode=b.dataset.k;page=0;display()
})
if(inline){
 mode=params.get('browse')
 document.body.classList.add('inline-grid')
 q.placeholder='Search '+({movie:'movies',tv:'TV shows',anime:'anime'})[mode]
 q.setAttribute('aria-label',q.placeholder)
 $('.bar').append($('#lang'))
 const size=()=>send({action:'height',height:$('main').getBoundingClientRect().height})
 if(typeof ResizeObserver==='function')new ResizeObserver(size).observe($('main'))
 else {addEventListener('load',size);addEventListener('resize',size);new MutationObserver(size).observe($('main'),{childList:true,subtree:true})}
}
if(titleOnly)document.body.classList.add('title-only')
if(frame||app)send({action:'ready'})
else location.replace('/?catalog=movie')
if(!app&&!titleOnly&&!direct)init()
window.addEventListener('online',()=>{
 if(document.hidden||dlg.open||direct)return
 if(!meta&&!titleOnly&&!redrawSoon&&mode!=='schedule')init()
 else if(mode==='schedule'||!$('#retry').hidden)display()
})
setInterval(()=>{if(!document.hidden&&!dlg.open&&!direct){if(mode==='schedule')display();else init()}},3600000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(meta||mode==='schedule')&&!dlg.open)display()})

// Stop the shimmer after each poster decodes.
document.addEventListener('load',e=>{if(e.target instanceof HTMLImageElement)e.target.classList.add('wp-loaded')},true)
