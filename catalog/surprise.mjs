import {metadata,picture,runtime,cardData} from './metadata.mjs?v=3490'
import {seriesId} from './series.mjs?v=3502'

// Presentation is shared by the catalog iframe and the iOS web view. The
// parent already excluded watched titles and weighted each eligible pick.
export function surprise({choices=[],el,btn,send,store,change,open,lang}){
 const paths={
  dice:'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4 M8 8h.1 M16 8h.1 M12 12h.1 M8 16h.1 M16 16h.1',
  close:'M6 6l12 12M18 6 6 18',
  shuffle:'M3 6h2c6 0 7 12 13 12h3m-4-4 4 4-4 4M3 18h2c2 0 3.5-1.5 5-3.5M14 9c1-2 2.5-3 4-3h3m-4-4 4 4-4 4',
  previous:'M10 4 4 10l6 6M4 10h10a6 6 0 0 1 0 12h-2',
  arrow:'M4 12h16m-7-7 7 7-7 7',
  saved:'m5 12 5 5L20 7',
  bookmark:'M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-7-5z',
  sparkle:'m10 4 2.4 6.6L19 13l-6.6 2.4L10 22l-2.4-6.6L1 13l6.6-2.4zM19 2v6m-3-3h6'
 }
 function icon(name){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path')
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true')
  p.setAttribute('d',paths[name]);svg.append(p);return svg
 }
 const d=el('dialog',null,'pick-stage'),top=el('div',null,'pick-top'),brand=el('h2','Surprise me')
 const ambient=el('div',null,'pick-ambient'),art=el('div',null,'pick-art')
 const close=btn('',()=>d.close(),'pick-close')
 close.append(icon('close'));close.setAttribute('aria-label','Close Surprise me')
 brand.prepend(icon('dice'));top.append(brand,close)
 d.setAttribute('aria-label','Surprise me')
 art.setAttribute('aria-hidden','true');ambient.setAttribute('aria-hidden','true')
 const copy=el('section',null,'surprise-card'),actions=el('div',null,'pick-actions')
 d.append(art,top,copy,actions)
 document.body.append(ambient,d)
 let timer,generation=0,current,details
 d.onclose=()=>{clearTimeout(timer);generation++;ambient.remove();d.remove();send({action:'exit'})}
 d.showModal()
 d.focus({preventScroll:true})
 const all=[...new Map(choices.map(v=>[seriesId(v.id),{...v,id:seriesId(v.id)}])).values()]
 if(!all.length){
  copy.append(el('h3','Ready for your first pick?'),el('p','Save a few titles to Plan to Watch, or come back once Discover has loaded.'))
  actions.append(btn('Back to Discover',()=>d.close(),'primary'))
  return ()=>{}
 }

 const groups=new Map()
 let deck
 const tabs=el('div',null,'pick-tabs')
 tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Type of pick')
 for(const [key,text] of [['','All'],['m','Movies'],['t','Series']]){
  const items=all.filter(v=>v.id.startsWith(key))
  if(!items.length)continue
  const group={items,bag:items.slice(),history:[],index:-1}
  const b=btn(text,()=>{if(deck!==group)select(group)})
  tabs.append(b);group.button=b;groups.set(key,group)
 }
 if(groups.size===3)top.append(tabs)

 const view=btn('View title',()=>open([current.id,current.title]),'primary pick-view')
 view.append(icon('arrow'))
 const save=btn('',()=>{
  if(store[current.id])return
  const {id,title,poster}=current
  const data=details||cardData(id,lang)
  change(id,{state:1,title:title.slice(0,500),poster:data?.poster||poster||'',release:data?.date,
   im:data?.im,runtime:data?.runtime,episodes:data?.episodes,rating:data?.rating,
   origin:data?.origin?.slice(0,4),genreIds:data?.genreIds?.slice(0,6),
   anime:data?.language==='ja'&&data?.genreIds?.includes(16)})
  reflect()
 },'pick-save')
 const back=btn('',previous,'pick-back'),shuffle=btn('Pick another',next,'pick-shuffle')
 back.append(icon('previous'));back.setAttribute('aria-label','Previous pick');back.title='Previous pick (←)'
 shuffle.prepend(icon('shuffle'));shuffle.title='Pick another (→)'
 const primary=el('div'),browse=el('div')
 primary.append(view,save);browse.append(back,shuffle);actions.append(primary,browse)
 const live=el('span',null,'pick-live')
 live.setAttribute('role','status');d.append(live)
 function reflect(){
  const saved=!!store[current.id]
  save.replaceChildren(icon(saved?'saved':'bookmark'),saved?'Saved':'Save')
  save.disabled=saved
  save.title=saved?'Already in My Library':'Save to My Library'
 }
 function select(group){
  deck=group
  for(const v of groups.values())v.button.setAttribute('aria-pressed',String(v===deck))
  if(deck.index<0)next()
  else show()
 }
 function previous(){
  if(deck.index<=0)return
  deck.index--;show()
 }
 // Keep one upcoming pick ready. A pending request never changes the visible pick.
 function upcoming(){
  if(deck.index+1<deck.history.length)return deck.history[deck.index+1]
  if(deck.upcoming)return deck.upcoming
  if(!deck.bag.length){
   if(deck.items.length===1)return
   deck.bag=deck.items.filter(v=>v!==deck.history.at(-1))
  }
  let n=Math.random()*deck.bag.reduce((sum,v)=>sum+v.weight,0)
  deck.upcoming=deck.bag.find(v=>(n-=v.weight)<0)||deck.bag[0]
  return deck.upcoming
 }
 function next(){
  const pick=upcoming()
  if(!pick)return
  if(deck.index+1<deck.history.length)deck.index++
  else{
   deck.upcoming=null
   deck.bag.splice(deck.bag.indexOf(pick),1)
   deck.history.push(pick)
   if(deck.history.length>60)deck.history.shift()
   deck.index=deck.history.length-1
  }
  show()
 }
 const previews=new Map()
 async function backdrop(path){
  // Posters are only for the library. Never use one as a temporary scene.
  for(const size of ['w1280','w780']){
   const url=picture(path,size)
   if(!url)return null
   const img=el('img',null,'pick-wide')
   img.alt='';img.decoding='async'
   const loaded=await new Promise(resolve=>{
    const timeout=setTimeout(()=>resolve(false),6000)
    img.onload=()=>{clearTimeout(timeout);resolve(true)}
    img.onerror=()=>{clearTimeout(timeout);resolve(false)}
    img.src=url
   })
   if(!loaded||!img.naturalWidth)continue
   try{await img.decode()}catch{if(!img.naturalWidth)continue}
   return img
  }
  return null
 }
 async function loadPreview(id){
  const cached=cardData(id,lang)
  const image=cached?.backdrop?backdrop(cached.backdrop):null
  const data=await metadata('detail',{id},lang).catch(()=>null)
  const info=data?.id===id?data:cached
  const img=await image||((info?.backdrop!==cached?.backdrop)?await backdrop(info?.backdrop):null)
  return {info,img}
 }
 function prepare(pick){
  const {id}=pick
  if(!previews.has(id)){
   if(previews.size>=3)previews.delete(previews.keys().next().value)
   const task=loadPreview(id)
   previews.set(id,task)
   task.then(({img})=>{if(!img&&previews.get(id)===task)previews.delete(id)})
  }
  return previews.get(id)
 }
 async function show(){
  clearTimeout(timer)
  const seq=++generation,pick=deck.history[deck.index]
  d.setAttribute('aria-busy','true')
  if(!current)d.classList.add('pick-loading')
  const {info,img}=await prepare(pick)
  if(seq!==generation||!d.open)return
  const {id,title,source}=pick
  current=pick;details=info
  back.disabled=deck.index===0
  browse.hidden=deck.items.length<2
  reflect()
  const from=el('div',source==='Recommended'?'Recommended for you':source==='Plan to Watch'?'From your watchlist':'Trending this week','pick-source')
  from.prepend(icon('sparkle'))
  const name=el('h3',info?.title||title),facts=el('div',null,'pick-facts'),plot=el('p')
  name.dir=plot.dir='auto'
  name.classList.toggle('pick-long',name.textContent.length>30)
  const series=id[0]==='t'
  const length=series&&info?.episodes?info.episodes+' episode'+(info.episodes===1?'':'s'):runtime(info?.runtime)
  const labels=[series?'Series':'Movie',info?.date?.slice(0,4),info?.genres?.[0],length]
  facts.append(...labels.filter(Boolean).map(v=>el('span',v)))
  if(info?.rating>0&&info.votes)facts.prepend(el('strong','★ '+info.rating.toFixed(1)))
  const synopsis=info?.overview?.trim()||''
  const intro=synopsis.match(/^.{55,180}?[.!?؟](?=\s|$)/u)
  plot.textContent=intro?.[0]||synopsis||(store[id]?'Already on your list. Open the title to see your viewing options.':'Save this pick for later or open the title to explore it now.')
  // Commit the decoded backdrop and all text in one frame, including on history visits.
  const scene=el('div',null,'pick-scene')
  if(img)scene.append(img)
  art.replaceChildren(scene)
  ambient.replaceChildren(...(img?[img.cloneNode()]:[]))
  copy.replaceChildren(from,name,facts,plot)
  d.classList.remove('pick-loading')
  d.removeAttribute('aria-busy')
  live.textContent=name.textContent
  if(!navigator.connection?.saveData)timer=setTimeout(()=>{
   if(!d.open||document.hidden||seq!==generation)return
   const following=upcoming()
   if(following)prepare(following)
  },350)
 }
 d.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||e.repeat)return
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
   e.preventDefault()
   if(e.key==='ArrowLeft')previous();else next()
  }
 })
 let start
 d.addEventListener('touchstart',e=>{
  start=e.touches.length===1&&!e.target.closest('button')?e.touches[0]:null
 },{passive:true})
 d.addEventListener('touchend',e=>{
  if(!start||!e.changedTouches[0])return
  const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY
  start=null
  if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.6){if(dx<0)next();else previous()}
 },{passive:true})
 select(groups.get(''))
 return reflect
}
