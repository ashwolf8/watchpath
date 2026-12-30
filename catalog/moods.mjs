// Genre IDs differ between TMDB movies and series.
const moods=[
 ['Feel good','Comedy',35,35,'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M8 10h.4m7.2 0h.4M8 14q4 5 8 0'],
 ['Adrenaline','Action & adventure',28,10759,'M14 2 4 14h7l-1 8 10-12h-7z'],
 ['Cozy','Family',10751,10751,'M3 9h14v6q0 6-7 6t-7-6zM17 10h1a3 3 0 0 1 0 6h-1M7 6q-2-2 0-4m5 4q-2-2 0-4'],
 ['Curious','Mystery',9648,9648,'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M15 15l6 6M8 8q2-3 4 0t-2 3M10 13h.1'],
 ['Emotional','Drama',18,18,'M12 21 4 13C-3 5 7 0 12 7c5-7 15-2 8 6z'],
 ['Escape','Fantasy & sci-fi',14,10765,'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M5 12Q-5 24 12 15T19 6M18 2v4m-2-2h4']
]
export function moodPage({el,btn,metadata,picture,lang,store,playback,personal,open,send,skeleton}){
 const page=el('section',null,'soon-page mood-page'),options=el('div',null,'mood-options')
 const tabs=el('div',null,'soon-tabs'),status=el('p','','hint'),grid=el('div',null,'soon-grid')
 const more=btn('Show more',()=>load(pageNumber+1)),title=el('h2')
 const hide=btn('Hide watched',()=>{hidden=!hidden;load(1)})
 const head=el('div',null,'soon-heading')
 head.append(btn('‹ Discover',()=>send({action:'exit'})),hide)
 page.append(head,el('h1','What are you in the mood for?'),options,title,tabs,status,grid,more)
 status.setAttribute('role','status')
 document.body.append(page)
 let selected=0,kind='all',seq=0,pageNumber=0,hidden=personal.hideWatched!==false
 const entries=new Map()
 for(const [i,[name,label,,,path]] of moods.entries()){
  const b=btn('',()=>{selected=i;load(1)})
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),shape=document.createElementNS(svg.namespaceURI,'path')
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');shape.setAttribute('d',path);svg.append(shape)
  b.append(svg,el('strong',name),el('small',label));options.append(b)
 }
 for(const [key,name] of [['all','All'],['movie','Movies'],['tv','TV Shows'],['anime','Anime']]){
  const b=btn(name,()=>{kind=key;load(1)});b.dataset.kind=key;tabs.append(b)
 }
 function draw(){
  const list=[]
  for(const entry of entries.values()){
   const {id,title,poster,date,rating}=entry
   const progress=playback.summary(id)
   if(hidden&&(libraryStatus.of(store[id],progress)==='completed'||progress?.count>0))continue
   if(personal.dismissed?.[id])continue
   const b=btn('',()=>open([id,title]),'soon-title')
   const art=el('span',null,'soon-art')
   const img=el('img'),fallback=el('span',title,'soon-fallback')
   img.alt='';img.loading='lazy';img.decoding='async'
   img.onerror=()=>img.replaceWith(fallback)
   const src=picture(poster)
   if(src){img.src=src;art.append(img)}else art.append(fallback)
   if(rating>0)art.append(el('b','★ '+rating.toFixed(1)))
   const name=el('strong',title);name.dir='auto'
   b.append(art,name,el('small',[id[0]==='t'?'TV Show':'Movie',date?.slice(0,4),store[id]?'Saved':''].filter(Boolean).join(' · ')))
   list.push(b)
  }
  grid.replaceChildren(...list)
  status.textContent=list.length?'':'No matches here. Try another mood or show watched titles.'
 }
 async function load(n){
  const current=++seq,m=moods[selected]
  if(n===1){entries.clear();skeleton(grid,6)}
  ;[...options.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)))
  for(const t of tabs.children)t.setAttribute('aria-pressed',String(t.dataset.kind===kind))
  hide.setAttribute('aria-pressed',String(hidden));hide.textContent=hidden?'✓ Hide watched':'Hide watched'
  title.textContent=m[0]+' picks';status.textContent='Finding titles…';more.hidden=true
  const types=kind==='all'?['movie','tv']:[kind==='anime'?'tv':kind]
  const results=await Promise.allSettled(types.map(type=>{
   const genre=type==='movie'?m[2]:m[3]
   return metadata('filter',{kind:type,page:n,...(kind==='anime'?{genre:'16,'+genre,country:'JP'}:{genre})},lang)
  }))
  if(current!==seq)return
  const found=results.filter(r=>r.status==='fulfilled').map(r=>r.value)
  if(!found.length){
   if(n===1)grid.replaceChildren()
   status.replaceChildren(btn('Could not load picks · Retry',()=>load(n)));return
  }
  const today=new Date().toISOString().slice(0,10)
  for(let i=0;i<Math.max(...found.map(d=>d.items.length));i++)for(const d of found){
   const x=d.items[i]
   if(x?.title&&x.date&&x.date<=today&&/^[mt][1-9]\d{0,8}$/.test(x.id))entries.set(x.id,x)
  }
  pageNumber=n;more.hidden=!found.some(d=>d.pages>n);draw()
  if(found.length<results.length)status.textContent='Some results are unavailable. Try the individual tabs.'
 }
 load(1)
 return draw
}
