import {normal,words,bucket,rank} from './search.mjs'
const $=s=>document.querySelector(s),dlg=$('#detail'),q=$('#q')
const app=window.webkit?.messageHandlers?.catalog,frame=parent!==window
const valid=id=>/^[mt][1-9]\d{0,9}$/.test(id)
const modes={movie:'movies',tv:'TV shows',anime:'anime titles',saved:'saved titles'}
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
function setup({saved,kind}){
 load(saved)
 if(Object.hasOwn(modes,kind))mode=kind
 display()
}
window.receiveCatalog=setup
window.addEventListener('message',e=>{
 if(e.origin===location.origin&&e.source===parent&&e.data?.action==='start')setup(e.data)
})
$('#back').onclick=()=>frame||app?send({action:'exit'}):location.assign('/')
$('.close').onclick=()=>dlg.close()
dlg.onclose=()=>{focused='';guideSeq++;display()}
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
function card(row){
 const [id,title]=row,a=anime[id],entry=store[id]
 const b=btn('',()=>open(row),'row')
 const icon=el('span',type(id)==='movie'?'FILM':'TV','art '+type(id))
 if(a?.poster){
  const img=el('img');img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer'
  img.onerror=()=>icon.replaceChildren(label(id));img.src=a.poster;icon.replaceChildren(img)
 }
 const text=el('span')
 text.append(el('b',name(row)),el('span',[a?'Anime':null,label(id),a?.year,'#'+id.slice(1)].filter(Boolean).join(' · '),'meta'))
 b.append(icon,text)
 if(entry)b.append(el('span',entry.state===2?'✓':'★','saved'))
 return b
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
 const seq=++generation,term=normal(q.value),start=page*pageSize
 document.querySelectorAll('[data-k]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.k===mode)))
 $('#retry').hidden=true;$('#prev').disabled=$('#next').disabled=true
 $('#list').replaceChildren();$('#page').textContent=''
 $('#status').textContent='Loading…'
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
  $('#list').replaceChildren(...visible.map(card))
  $('#status').textContent=total?(term?total.toLocaleString()+' matches':mode==='saved'?total+' saved':'Popular '+modes[mode]):mode==='saved'?'No saved titles here yet.':'No match. Try the original title or a TMDB ID.'
  $('#page').textContent=total?(start+1).toLocaleString()+'–'+(start+visible.length).toLocaleString()+' of '+total.toLocaleString():''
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
  $('#summary').textContent=Object.entries(m.counts).map(([k,n])=>n.toLocaleString()+' '+modes[k]).join(' · ')
  const [mm,dd,yyyy]=m.day.split('_')
  $('#updated').textContent='Updated '+dd+'/'+mm+'/'+yyyy
  display()
 }catch{problem()}
}
function open(row){
 const [id,title]=row,a=anime[id],entry=store[id],article=$('article')
 const addr=type(id)+'/'+id.slice(1)
 focused=id;guideSeq++;article.replaceChildren()
 if(a?.poster){const img=el('img',null,'cover');img.alt='';img.src=a.poster;img.onerror=()=>img.remove();article.append(img)}
 article.append(el('div',[label(id),a?.year,'TMDB #'+id.slice(1)].filter(Boolean).join(' · '),'hint'),el('h2',name(row)))
 if(title!==name(row))article.append(el('p',title,'hint'))
 const buttons=el('div',null,'buttons')
 function update(state){change(id,state?{title:title.slice(0,500),state}:null);open(row)}
 buttons.append(btn(entry?'Remove from saved':'+ Save',()=>update(entry?0:1),'primary'),btn(entry?.state===2?'✓ Watched':'Mark watched',()=>update(entry?.state===2?1:2)))
 const links=el('div',null,'buttons')
 links.append(link('TMDB details ↗','https://www.themoviedb.org/'+addr),link('Open on Afterframe ↗','https://www.afterframe.my/title/'+addr))
 article.append(buttons,links,el('p','External listings and availability may vary.','hint'))
 if(a){
  const segments=a.parts.filter(p=>p[2])
  const map=el('details')
  map.append(el('summary','Anime guide · '+segments.length+' entries'))
  for(const [season,offset,ref,n] of segments){
   const l=el('p'),url=ref>0?'https://myanimelist.net/anime/'+ref:'https://anilist.co/anime/'+(-ref)
   l.append(link((type(id)==='movie'?'Film':season==='a'?'Series':season==='0'?'Specials':'Season '+season)+(n?' · '+n+' episodes':'')+' ↗',url))
   map.append(l)
  }
  if(segments.length)article.append(map)
 }
 if(type(id)==='tv'){
  const guide=el('section',null,'guide')
  article.append(guide)
  guide.append(btn('Find episode guide on TVmaze',()=>lookup(guide,name(row))))
 }
 if(!dlg.open)dlg.showModal()
 dlg.scrollTop=0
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
$('#prev').onclick=()=>{page--;display();scrollTo(0,0)}
$('#next').onclick=()=>{page++;display();scrollTo(0,0)}
$('#retry').onclick=init
q.oninput=()=>{page=0;generation++;clearTimeout(delay);delay=setTimeout(display,260)}
document.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{mode=b.dataset.k;page=0;display()})
if(frame||app)send({action:'ready'})
else location.replace('/?catalog=movie')
init()
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&meta&&current()!==new Date().toISOString().slice(0,10).replace(/(\d+)-(\d+)-(\d+)/,'$2_$3_$1'))init()})

