// TMDB premiere dates are calendar dates, not midnight showtimes.
function daysUntil(date){
 const now=new Date()
 const diff=(Date.parse(date)-Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()))/86400000
 return diff<0?'Released':diff===0?'Today':diff===1?'Tomorrow':'In '+diff+' days'
}
export function comingSoon({el,btn,metadata,picture,lang,store,change,open,send,panels,skeleton}){
 const page=el('section',null,'soon-page'),bar=el('div',null,'soon-heading'),tabs=el('div',null,'soon-tabs')
 const grid=el('div',null,'soon-grid'),status=el('p','','hint'),more=btn('Show more',()=>load(number+1))
 const options=[['movie','Movies'],['tv','TV Shows'],['anime','Anime']]
 let kind='movie',number=0,epoch=0
 const rows=new Map()
 status.setAttribute('role','status')
 bar.append(btn('‹ Back',()=>send({action:'exit'})),btn('Reminders',panels.preferences))
 page.append(bar,el('h1','Coming Soon'),el('p','Popular premieres in the next year. Save a title to follow its release. Enable alerts from the bell for notifications.','hint'),tabs,status,grid,more)
 document.body.append(page)
 function draw(){
  grid.replaceChildren()
  for(const v of [...rows.values()].sort((a,b)=>a.date.localeCompare(b.date))){
   const {id,title,date}=v,card=el('div',null,'soon-card')
   const show=btn('',()=>open([id,title]),'soon-title'),art=el('span',null,'soon-art')
   const src=picture(v.poster)
   if(!src)art.append(el('span',title,'soon-fallback'))
   if(src){
    const img=el('img');img.alt='';img.decoding='async';img.loading='lazy';img.src=src
    img.onerror=()=>img.replaceWith(el('span',title,'soon-fallback'))
    art.append(img)
   }
   art.append(el('b',daysUntil(date)))
   const day=el('time',new Date(date+'T12:00:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}))
   day.dateTime=date
   const label=el('strong',title);label.dir='auto';show.append(art,day,label)
   const action=btn('',()=>{
    if(store[id])return open([id,title])
    change(id,{title:title.slice(0,500),state:1,release:date,rating:v.rating,poster:v.poster||'',genreIds:v.genreIds?.slice(0,6),origin:v.origin?.slice(0,4),anime:kind==='anime'||v.genreIds?.includes(16)&&v.language==='ja',list:'planned',listAt:Date.now()})
    refresh()
   })
   const refresh=()=>{
    action.textContent=store[id]?'✓ Saved':'+ Save'
    action.className=store[id]?'is-saved':''
    action.setAttribute('aria-label',(store[id]?'View saved title ':'Save ')+title)
   }
   refresh();card.append(show,action);grid.append(card)
  }
 }
 async function load(p){
  const seq=++epoch
  if(p===1){rows.clear();skeleton(grid,6)}
  more.hidden=true;status.textContent='Checking premiere dates…'
  for(const tab of tabs.children)tab.setAttribute('aria-pressed',String(tab.dataset.kind===kind))
  try{
   const data=await metadata('soon',{kind,page:p},lang)
   if(seq!==epoch)return
   for(const v of data.items||[])if(/^[mt]\d+$/.test(v.id)&&/^\d{4}-\d\d-\d\d$/.test(v.date)&&v.title)rows.set(v.id,v)
   number=p;more.hidden=p>=data.pages;status.textContent=rows.size?'Release dates may vary by region.':'No premiere dates listed yet.'
   draw()
  }catch{
   if(seq===epoch){if(p===1)grid.replaceChildren();status.textContent='Could not load premieres. ';status.append(btn('Retry',()=>load(p)))}
  }
 }
 for(const [key,label] of options){
  const tab=btn(label,()=>{kind=key;load(1)});tab.dataset.kind=key;tabs.append(tab)
 }
 load(1)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)draw()})
 return draw
}
