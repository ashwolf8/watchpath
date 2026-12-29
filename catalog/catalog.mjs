import {scheduleView} from './schedule.mjs?v=380'
import {makePlayer,playableDate,episodeQueue} from './playback.mjs?v=3200'
import {metadata,clearScheduleCache,cardData,hydrate,rating,runtime,picture} from './metadata.mjs?v=380'
import {normal,words,bucket,rank} from './search.mjs'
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
function load(record){
 for(const [id,v] of Object.entries(record||{})){
  if(!valid(id))continue
  if(!v){delete store[id];continue}
  try{
   const r=JSON.parse(v)
   if(typeof r.title==='string'&&r.title.length<=500&&[1,2].includes(r.state))store[id]=r
  }catch{}
 }
}
function change(id,obj){
 if(obj)store[id]=obj;else delete store[id]
 const value=obj?JSON.stringify(obj):''
 send({action:'save',id,value})

}
let pathSeries=[],calendarRange=0
async function showPremiere(event){
 const seq=generation
 if(event.id){open([event.id,event.title],event);return}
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
 $('#summary').textContent='Upcoming episodes from saved shows, anime and followed watch paths.'
 return scheduleView({box:$('#calendar'),store,paths:pathSeries,lang,metadata,json,active,el,btn,picture,
  select:showPremiere,refresh:()=>{if(active()){clearScheduleCache();display()}},
  range:calendarRange,setRange:n=>calendarRange=n})
}
const playback=makePlayer(send)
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
function setup({saved,kind,player,autoplay,animeLabels,paths,browse,selected,directory:pathsData}){
 setupDirectory(pathsData)
 if(inline){
  mode=params.get('browse')
  load(saved)
  q.value=browse?.query||''
  page=browse?.page||0;sort=browse?.sort||'popular'
  if(meta)display()
  return
 }
 pathSeries=Array.isArray(paths)?paths:[]
 playback.setup({saved,player,autoplay});episodeTypes.update(animeLabels)
 load(saved)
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
}
window.receiveCatalog=setup
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==parent)return
 if(e.data?.action==='start')setup(e.data)
 if(inline&&e.data?.action==='saved'){
  for(const id of Object.keys(store))delete store[id]
  load(e.data.saved)
  for(const card of document.querySelectorAll('#list .row')){
   const art=card.querySelector('.art'),entry=store[card.dataset.titleId]
   art.querySelector('.saved')?.remove()
   if(entry)art.append(el('span',entry.state===2?'✓':'★','saved'))
  }
 }
})
$('#back').onclick=()=>frame||app?send({action:'exit'}):location.assign('/')
$('.close').onclick=()=>dlg.close()
dlg.onclose=()=>{focused='';detailSeq++;guideSeq++;if(direct)send({action:'exit'});else display()}
function current(){return meta?.day||''}
async function json(url){
 const r=await fetch(url,{signal:AbortSignal.timeout(20000),credentials:'omit',cache:'no-cache'})
 if(!r.ok)throw Error('Data unavailable')
 return r.json()
}
async function part(key){
 if(cached.has(key))return cached.get(key)
 const data=await json('data/'+key+'.json?v='+current())
 if(cached.size>=4)cached.delete(cached.keys().next().value)
 cached.set(key,data)
 return data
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
 img.alt='';img.loading=cls==='backdrop'?'eager':'lazy';img.referrerPolicy='no-referrer'
 img.onerror=()=>img.remove();img.src=url
 return img
}
function drawCard(b,row,item){
 const [id]=row,a=anime[id],entry=store[id]
 const art=el('span',null,'art '+type(id))
 const src=picture(item?.poster)||a?.poster
 const displayName=item?.title||name(row)
 const fallback=localText('span',displayName,'fallback')
 fallback.setAttribute('aria-hidden','true');art.append(fallback)
 if(src)art.append(mediaImage(src,'poster'))
 const note=[a?'Anime':null,label(id),item?.date?.slice(0,4)||a?.year].filter(Boolean)
 if(!inline&&note.length===1)note.push('#'+id.slice(1))
 if(rating(item))art.append(el('span',rating(item),'score'))
 if(entry)art.append(el('span',entry.state===2?'✓':'★','saved'))
 b.replaceChildren(art,localText('b',displayName),el('span',note.join(' · '),'meta'))
 b.title=item?.overview||displayName
}
function card(row){
 const b=btn('',()=>{
  if(inline)send({action:'title',row,alias:anime[row[0]],display:cardData(row[0],lang)?.title||name(row)})
  else open(row)
 },'row')
 b.dataset.titleId=row[0]
 drawCard(b,row,cardData(row[0],lang))
 return b
}
function showCards(list,seq){
 const rows=list.map(card)
 $('#list').replaceChildren(...rows)
 const byId=new Map(list.map((r,i)=>[r[0],i]))
 hydrate(list,lang,()=>seq===generation,item=>{
  const i=byId.get(item.id)
  if(i!=null)drawCard(rows[i],list[i],item)
 })
}
function tagKey(){
 const key=el('div',null,'key')
 key.append(el('span','F · Filler','Filler'),el('span','R · Recap','Recap'))
 return key
}
function mediaAction(row,item){
 if(!playback.enabled())return null
 const id=row[0]
 if(type(id)==='movie'){
  if(!playableDate(item.date))return el('span',item.date?'Upcoming release':'Release date pending','hint')
  const b=btn('',()=>playback.start(id,item.title,0,[{n:0,date:item.date}],0,refresh),'play primary')
  function refresh(){b.textContent='▶ '+playback.label(id,0,0)}
  refresh();return b
 }
 let last=playback.last(id)
 const first=(item.seasons||[]).filter(([n,,count])=>n>0&&count>0).sort((a,b)=>a[0]-b[0])[0]
 if(!first)return null
 function refresh(){
  last=playback.last(id)
  b.textContent=last?'▶ Resume S'+last.s+' E'+last.n:'▶ Play first episode'
 }
 const b=btn('',async()=>{
  b.disabled=true
  const season=last?.s||first[0]
  try{
   const rows=await seasonQueue(id,season,item.seasons)
   const i=last?rows.findIndex(r=>r.n===last.n):rows.findIndex(r=>playableDate(r.date))
   if(i<0||!playableDate(rows[i].date)){b.textContent='Choose an aired episode';return}
   if(dlg.open&&b.isConnected)playback.start(id,item.title,season,rows,i,refresh)
  }catch{b.textContent='Retry playback'}
  finally{b.disabled=false}
 },'play primary')
 b.refresh=refresh;refresh()
 if(item.date&&!playableDate(item.date))return el('span','Upcoming release','hint')
 return b
}
async function seasonQueue(id,num,seasons){
 const {episodes}=await metadata('season',{id,season:num},lang)
 const tagged=episodeTypes.season(id,num,seasons)
 return episodeQueue(episodes,num,seasons,tagged)
}
function guideTMDB(id,seasons,showTitle){
 const box=el('section',null,'seasons')
 box.append(el('h3','Seasons & episodes'))
 const list=el('select')
 list.setAttribute('aria-label','Choose season')
 const output=el('div',null,'season-list')
 const placeholder=el('option','Choose a season');placeholder.value='';list.append(placeholder)
 for(const [num,title,n] of seasons.slice().sort((a,b)=>(b[0]-a[0]))){
  const opt=el('option',(title||'Season '+num)+' · '+n+' episodes')
  opt.value=String(num);list.append(opt)
 }
 list.onchange=async()=>{
  const choice=list.value,s=Number(choice)
  output.replaceChildren()
  if(!choice)return
  output.append(el('p','Loading episodes…','hint'))
  try{
   const episodes=await seasonQueue(id,s,seasons)
   if(list.value!==choice||!box.isConnected)return
   output.replaceChildren()
   if(!episodes.length)output.append(el('p','No episodes listed yet.','hint'))
   if(s===0&&playback.enabled())output.append(el('p','This player does not support season 0 specials.','hint'))
   if(episodeTypes.season(id,s,seasons)){
    output.append(tagKey(),el('p','Unmarked episodes have no confirmed filler or recap tag.','hint'))
   }
   const today=new Date().toISOString().slice(0,10)
   const updates=[]
   episodes.forEach(({n,title,date,minutes,overview,tag},i)=>{
    const line=el('div',null,'ep-row')
    const ep=el('details'),toggle=el('summary')
    toggle.append(el('span','E'+n,'epno'),localText('span',title||'Episode '+n))
    if(tag){toggle.classList.add(tag);toggle.append(el('b',tag,'tag '+tag))}
    ep.append(toggle,el('div',[date>today?'Upcoming':null,date||'Air date pending',runtime(minutes)].filter(Boolean).join(' · '),'hint'))
    if(overview)ep.append(localText('p',overview))
    line.append(ep)
    if(playback.enabled()&&s>0&&n>0&&playableDate(date)){
     const b=btn('',()=>playback.start(id,showTitle,s,episodes,i,()=>{updates.forEach(update=>update());dlg.querySelector('.play')?.refresh?.()}),'play-ep')
     const update=()=>{b.textContent=(playback.watched(id,s,n)?'✓ ':'▶ ')+playback.label(id,s,n);b.setAttribute('aria-label',b.textContent+' episode '+n)}
     updates.push(update);update();line.append(b)
    }else if(date>today)line.append(el('span','Upcoming','hint'))
    output.append(line)
   })
  }catch{if(choice===list.value)output.replaceChildren(btn('Retry episodes',list.onchange))}
 }
 box.append(list,output)
 return box
}

function information(box,row,item){
 const [id,title]=row,a=anime[id]
 const hero=el('div',null,'hero')
 const backdrop=picture(item?.backdrop,'w780')
 if(backdrop)hero.append(mediaImage(backdrop,'backdrop'))
 const intro=el('div',null,'intro'),copy=el('div',null,'copy')
 const poster=picture(item?.poster)||a?.poster
 if(poster)intro.append(mediaImage(poster,'cover'))
 const heading=item?.title||name(row)
 copy.append(el('div',[a?'Anime':null,label(id),item?.date?.slice(0,4)||a?.year,runtime(item?.runtime),item?.episodes?item.episodes+' episodes':null].filter(Boolean).join(' · '),'hint'),localText('h2',heading))
 const original=item?.original||title
 if(original&&heading!==original)copy.append(localText('div',original,'hint'))
 if(rating(item)){
  const votes=el('div',null,'votes')
  votes.append(el('b',rating(item)+' / 10'),el('span','TMDB · '+item.votes.toLocaleString()+' votes'))
  copy.append(votes)
 }else if(item?.votes===0)copy.append(el('div','No TMDB ratings yet','hint'))
 intro.append(copy);hero.append(intro)
 box.replaceChildren(hero)
 if(item?.genres?.length)box.append(localText('div',item.genres.join('  ·  '),'genres'))
 if(item?.overview)box.append(localText('p',item.overview,'synopsis'))
 const facts=el('div',null,'facts')
 for(const [key,value] of [[item?.date>new Date().toISOString().slice(0,10)?'Scheduled':type(id)==='tv'?'Premiere':'Released',item?.date],['Director',item?.directors?.join(', ')],['Created by',item?.creators?.join(', ')],['Cast',item?.cast?.join(', ')]]){
  if(!value)continue
  const line=el('div');line.append(el('strong',key),localText('span',value));facts.append(line)
 }
 if(item?.trailer&&/^[\w-]{11}$/.test(item.trailer)){
  const trailer=link('▶  Official trailer ↗','https://www.youtube.com/watch?v='+item.trailer)
  trailer.className='trailer';facts.append(trailer)
 }
 if(item?.seasons?.length)facts.append(guideTMDB(id,item.seasons,item.title))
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
 const candidates=directory?appCandidates(row):selection?.row[0]===id?selection.candidates:[]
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
function open(row,event){
 const [id,title]=row,a=anime[id],article=$('article')
 const addr=type(id)+'/'+id.slice(1)
 focused=id;guideSeq++;article.replaceChildren()
 const box=el('div'),extra=el('div'),buttons=el('div',null,'buttons')
 const status=el('div','Loading TMDB details…','hint')
 const renderButtons=()=>{
  const play=buttons.querySelector('.play')
  const entry=store[id]
  const changeTo=state=>{
   const card=cardData(id,lang)
   change(id,state?{title:title.slice(0,500),state,anime:!!anime[id]||entry?.anime===true||(selection?.row[0]===id&&selection.anime===true),poster:card?.poster||entry?.poster||''}:null)
   renderButtons()
  }
  buttons.replaceChildren(btn(entry?'Remove from saved':'+ Save',()=>changeTo(entry?0:1),'primary'),btn(entry?.state===2?'✓ Watched':'Mark watched',()=>changeTo(entry?.state===2?1:2)))
  if(entry&&type(id)==='tv')buttons.append(btn('View schedule',()=>{
   document.body.classList.remove('title-only')
   direct=false;mode='schedule';calendarRange=0;page=0;dlg.close();scrollTo(0,0)
   if(titleOnly&&!meta)init()
  },'calendar-link'))
  if(play)buttons.prepend(play)
  buttons.append(btn(lang==='ar'?'English':'العربية',()=>{language(lang==='ar'?'en':'ar');open(row)},'swap'))
 }
 renderButtons()
 const links=el('div',null,'buttons')
 links.append(link('TMDB details ↗','https://www.themoviedb.org/'+addr),link('Open on Afterframe ↗','https://www.afterframe.my/title/'+addr))
 const related=el('div')
 article.append(box,buttons,status,related,extra)
 if(selection||directory)relatedPaths(row,related)
 information(box,row,cardData(id,lang))
 const refresh=async()=>{
  const seq=++detailSeq
  status.replaceChildren(el('span','Loading TMDB details…'))
  try{
   const item=await metadata('detail',{id},lang)
   if(seq!==detailSeq||!dlg.open)return
   extra.replaceChildren(information(box,row,item))
   if(event){
    const select=extra.querySelector('.seasons select')
    if(select&&item.seasons.some(r=>r[0]===event.s)){
     select.value=String(event.s)
     select.onchange().then(()=>{
      if(seq!==detailSeq||!dlg.open)return
      const ep=[...extra.querySelectorAll('.epno')].find(e=>e.textContent==='E'+event.n)
      if(ep){
       ep.closest('details').open=true
       ep.closest('.ep-row').classList.add('cal-focus')
       ep.scrollIntoView?.({block:'center'})
      }
     })
    }
    extra.prepend(el('p',event.released?'New episode · S'+event.s+' E'+event.n:'Schedule · S'+event.s+' E'+event.n+' · '+(event.name||event.title)+' · '+event.day,'cal-banner'))
   }
   const play=mediaAction(row,item)
   if(play)buttons.prepend(play)
   if(play?.matches('button'))extra.prepend(el('p','Playback by BingeAPI · Availability varies by title and region.','hint'))
   status.replaceChildren()
  }catch{
   if(seq===detailSeq)status.replaceChildren(btn('TMDB unavailable · Retry',refresh))
  }
 }
 function appendAnimeGuide(a){
  const segments=a.parts.filter(p=>p[2])
  const map=el('details')
  map.append(el('summary','Anime guide · '+segments.length+' entries'))
  for(const [season,offset,ref,n] of segments){
   const l=el('p'),url=ref>0?'https://myanimelist.net/anime/'+ref:'https://anilist.co/anime/'+(-ref)
   l.append(link((type(id)==='movie'?'Film':season==='a'?'Series':season==='0'?'Specials':'Season '+season)+(n?' · '+n+' episodes':'')+' ↗',url))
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
 if(direct)return
 const seq=++generation,term=normal(q.value),start=page*pageSize
 document.querySelectorAll('[data-k]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.k===mode)))
 const schedule=mode==='schedule'
 document.querySelector('main').classList.toggle('calendar-open',schedule)
 $('#calendar').hidden=!schedule
 $('h1').textContent=schedule?'Episode schedule':'Full catalog'
 appBrowseControls()
 if(schedule)return showSchedule(seq)
 $('#summary').textContent=meta?Object.entries(meta.counts).map(([k,n])=>n.toLocaleString()+' '+modes[k]).join(' · '):'Checking the latest library…'
 $('#retry').hidden=true;$('#prev').disabled=$('#next').disabled=true
 $('#list').replaceChildren();$('#page').textContent=''
 if(directory&&pathView)return appPathList(term)
 $('#status').textContent='Loading…'
 const discover=mode==='tv'||mode==='movie'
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
   if(result.items.length){
    showCards(result.items.map(x=>[x.id,x.original||x.title]),seq)
    $('#status').textContent=sort==='search'?'TMDB matches':sort==='top'?'Top rated':'Trending this week'
    $('#page').textContent='Page '+(page+1)+' of '+result.pages
    $('#prev').disabled=!page;$('#next').disabled=page+1>=result.pages
    return
   }
  }catch{if(seq!==generation)return;offline=true}
 }
 if(!meta&&mode!=='saved'){if(!$('#updated').textContent&&$('#summary').textContent.startsWith('Unavailable'))problem();return}
 try{
  const list=await results(term)
  if(seq!==generation)return
  let visible,total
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
   const hits=groups.flat()
   total=hits.length;visible=hits.slice(start,start+pageSize)
  }else{visible=list;total=meta.counts[mode]}
  if(start>=total&&page>0){page=0;return display()}
  showCards(visible,seq)
  $('#status').textContent=total?(term?total.toLocaleString()+' matches':mode==='saved'?total+' saved':'Popular '+modes[mode]):mode==='saved'?'No saved titles here yet.':'No match. Try the original title or a TMDB ID.'
  $('#page').textContent=total?(start+1).toLocaleString()+'–'+(start+visible.length).toLocaleString()+' of '+total.toLocaleString():''
  if(offline)$('#status').textContent='Showing the original index · TMDB unavailable'
  $('#prev').disabled=!page;$('#next').disabled=start+pageSize>=total
 }catch{if(seq===generation)problem()}
}
function problem(){
 if(!meta)$('#summary').textContent='Unavailable · Your saved titles are still on this device.'
 $('#status').textContent='Could not load the catalog. Check your connection and try again.'
 $('#retry').hidden=false
}
async function init(){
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
  const seasons=new Map()
  for(const e of eps){
   if(!e.number||!(Date.parse(e.airstamp)<=Date.now()))continue
   if(!seasons.has(e.season))seasons.set(e.season,[])
   seasons.get(e.season).push(e)
  }
  box.replaceChildren(link(show.name+' · TVmaze ↗','https://www.tvmaze.com/shows/'+show.id))
  if(!seasons.size)box.append(el('p','No confirmed aired episodes.'))
  for(const [season,list] of [...seasons].reverse()){
   const group=el('details')
   group.append(el('summary','Season '+season+' · '+list.length+' aired'))
   group.ontoggle=()=>{
    if(!group.open||group.children.length>1)return
    for(const e of list)group.append(el('p','E'+e.number+' · '+(e.name||e.airdate)))
   }
   box.append(group)
  }
 }catch{if(seq===guideSeq)box.replaceChildren(btn('Retry episode guide',()=>episodes(box,show)))}
}
function paginate(delta){
 page+=delta;display()
 if(inline)send({action:'pageTop'});else scrollTo(0,0)
}
$('#prev').onclick=()=>paginate(-1)
$('#next').onclick=()=>paginate(1)
$('#retry').onclick=init
q.oninput=()=>{page=0;generation++;clearTimeout(delay);delay=setTimeout(display,260)}
document.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{
 if(directory){if(mode!==b.dataset.k||pathView)q.value='';pathView=false}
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
if(!titleOnly)init()
setInterval(()=>{if(!document.hidden&&!dlg.open&&!direct){if(mode==='schedule')display();else init()}},3600000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(meta||mode==='schedule')&&!dlg.open)display()})
