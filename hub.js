function registerFilm(f){
 if(f.episodes)totals[f.id]=f.episodes
 posters[f.id]=f.poster
 detailsById[f.id]={story:f.story,genre:f.phase}
 guide[f.id]={im:[f.im,''],rows:[],sources:[],status:''}
}
// A completed season was historically a single flag on the web. Expand that
// flag to just the episodes visible at completion when a new episode arrives.
const sizeKey='wp:episode-counts:1'
function updateSizes(){
 let prior={}
 try{prior=JSON.parse(deviceStore.getItem(sizeKey)||'{}')||{}}catch{}
 const sizes={...prior}
 let migrated=false
 for(const f of items){
  const n=f.episodes||totals[f.id]
  if(!n)continue
  const old=prior[f.id]??releaseSources[f.id]?.base
  if(watched.has(f.id)&&Number.isInteger(old)&&old>0&&old<n){
   historyData.episodes[f.id]=Array.from({length:old},(_,i)=>i+1)
   watched.delete(f.id);migrated=true
  }
  sizes[f.id]=n
  totals[f.id]=n
 }
 if(migrated){deviceStore.setItem(TRACK,JSON.stringify(historyData));save()}
 deviceStore.setItem(sizeKey,JSON.stringify(sizes))
}
items.push(...expansionFilms)
for(const f of expansionFilms)registerFilm(f)
datedReleases(items)
function importFeed(text){
 const prev=items.length
 const changed=applyReleases(items,text)
 for(const f of items.slice(prev))registerFilm(f)
 if(changed)for(const f of items)if(f.im)detailsById[f.id].story=f.story
 return changed
}
importFeed(rawStore.getItem(feedCache))
updateSizes()
function startReleases(){
 if('serviceWorker' in navigator&&window.isSecureContext){
  navigator.serviceWorker.register('/episode-worker.js',{scope:'/'}).catch(()=>{})
 }
 setInterval(checkContinue,15*60*1000)
 const tagCache='wp.animeLabels.v1'
 try{episodeTypes.install(rawStore.getItem(tagCache))}catch{}
 async function labels(){
  try{
   const res=await fetch(episodeTypes.url,{cache:'no-cache',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)})
   if(!res.ok)return
   const text=await res.text()
   if(episodeTypes.install(text))rawStore.setItem(tagCache,text)
  }catch{/* Keep the last verified labels. */}
 }
 let running=false,checked=0
 async function refresh(){
  if(running||document.hidden||Date.now()-checked<3600000)return
  running=true
  labels()
  try{
   const res=await fetch(feedURL,{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)})
   if(!res.ok)return
   const text=await res.text(),rev=feedRevision
   importFeed(text)
   if(feedRevision>rev)rawStore.setItem(feedCache,text)
   checked=Date.now()
  }catch{/* Keep the last validated data when offline. */}
  finally{
   running=false
   datedReleases(items)
   updateSizes()
   if(!$('modal').open&&!$('options').open&&!document.activeElement?.matches('input,select,textarea'))draw()
  }
 }
 refresh()
 setInterval(refresh,3600000)
 document.addEventListener('visibilitychange',refresh)
}

const destinations={home:'Discover',movies:'Movies',shows:'TV Shows',anime:'Anime',saved:'My Library',explore:'Watch paths',stats:'My Progress'}
let collectionBack='home',collectionOrder=deviceStore.getItem('wp:collectionOrder')==='release'?'release':'timeline'
let browseTerm='',browseCategory='All',browseLimit=15,backPosition=0,pathFilter='all'
// Category tabs show individual titles until the visitor chooses a watch path.
const catalogURL='/catalog/?v=3490'
const titleKinds={movies:'movie',shows:'tv',anime:'anime'}
let showPaths=false,titleState={}
function switchBrowse(paths){
 showPaths=paths
 draw()
 document.querySelector('.wp-browse-switch [aria-pressed=true]')?.focus({preventScroll:true})
}
function browseHeader(){
 return '<div class="wp-heading"><h2>'+destinations[section]+'</h2>'+
  '<div class="wp-switch wp-browse-switch" role="group" aria-label="Browse '+destinations[section]+'">'+
  '<button aria-pressed="'+!showPaths+'" onclick="switchBrowse(false)">Titles</button>'+
  '<button aria-pressed="'+showPaths+'" onclick="switchBrowse(true)">'+wpIcon('route')+' Watch paths</button></div></div>'
}
function titlePaths(row,display,alias){
 const names=new Set([row[1],display,alias?.title].filter(s=>typeof s==='string'&&s).map(searchKey))
 const byImdb=new Map()
 for(const f of items){
  if((row[0][0]==='t')!==(f.type==='Series'))continue
  const base=f.title.replace(/\s+[·—–-]\s*(?:Season\s*\d+|E\d+).*$/i,'')
  if(!names.has(searchKey(base))&&!names.has(searchKey(wpTitle(f))))continue
  const imdb=f.im||guide[f.id]?.im?.[0]
  if(!/^tt\d{5,10}$/.test(imdb))continue
  const groups=franchises.filter(g=>g.ids.includes(f.id)).map(({key,name})=>({key,name}))
  if(!groups.length)continue
  const entry=byImdb.get(imdb)||{imdb,groups:[]}
  for(const group of groups)if(!entry.groups.some(g=>g.key===group.key))entry.groups.push(group)
  byImdb.set(imdb,entry)
 }
 return [...byImdb.values()].slice(0,4)
}
function browseSaved(){
 const saved=JSON.parse(deviceStore.getItem('wp:catalog')||'{}')
 return saved
}
function updateBrowseSaved(){
 const frame=$('wp-title-grid')
 if(frame)frame.contentWindow.postMessage({action:'saved',saved:browseSaved()},location.origin)
}
addEventListener('message',e=>{
 const frame=$('wp-title-grid')
 if(!frame||e.origin!==location.origin||e.source!==frame.contentWindow)return
 const {action,height,row,display,alias,query,page,sort,region,regionYear,value}=e.data||{}
 const kind=frame.dataset.kind
 if(action==='ready'){
  frame.contentWindow.postMessage({action:'start',kind,saved:browseSaved(),accent:document.body.style.getPropertyValue('--green'),browse:titleState,recents:JSON.parse(deviceStore.getItem('wp:recent-search')||'[]')},location.origin)
 }else if(action==='recent'&&typeof value==='string'&&value.length<=2500){
  try{
   const list=JSON.parse(value)
   if(Array.isArray(list)&&list.length<=8&&list.every(v=>typeof v==='string'&&v.length<=120))deviceStore.setItem('wp:recent-search',value)
  }catch{}
 }else if(action==='height'&&Number.isFinite(height)){
  frame.style.height=Math.max(280,Math.min(30000,Math.ceil(height)))+'px'
 }else if(action==='pageTop'){
  scrollTo(0,0)
 }else if(action==='browseState'&&typeof query==='string'&&Number.isSafeInteger(page)&&page>=0){
  titleState={query:query.slice(0,120),page,sort,region,regionYear}
 }else if(action==='title'&&Array.isArray(row)&&/^[mt][1-9]\d{0,9}$/.test(row[0])&&typeof row[1]==='string'){
  openCatalog(kind,{row,alias,candidates:titlePaths(row,display,alias)})
 }
})
section='home'
function hub(to){
 if(to==='resume'){to='saved';libraryTab='resume'}
 else if(to==='saved'&&section!=='stats'){libraryTab='titles';libraryKind='all';libraryTerm='';libraryLimit=24}
 if(Object.hasOwn(titleKinds,to)){
  showPaths=false
  if(section!==to)titleState={}
 }
 if(franchises.some(g=>g.key===to)){
  if(destinations[section]){collectionBack=section;backPosition=scrollY}
  pathFilter=showPaths&&['movies','shows'].includes(section)?section:'all'
 }else if(to!==section){
  browseTerm='';browseCategory='All';browseLimit=15
 }
 section=to
 if(to==='planner')page=0
 draw();scrollTo(0,0)
}
function leavePath(){
 section=collectionBack;draw();scrollTo(0,backPosition)
}
function setPathOrder(order){
 collectionOrder=order;deviceStore.setItem('wp:collectionOrder',order);draw()
}
function followGroup(key,n){
 const k='follow:'+key
 deviceStore.setItem('wp:'+k,String(n))
 episodeAlerts.sync();episodeInbox.refresh()
 if(accountId){
  clock=Math.max(clock+1,Date.now())
  outbox['p:'+k]=[clock,crypto.randomUUID(),n]
  deviceStore.setItem(pendingKey,JSON.stringify(outbox))
  exchange()
 }
 draw()
}
function resumeFromHome(id){
 why(id)
 const b=$('wp-media')?.querySelector('button')
 if(b&&(/Resume/.test(b.textContent)||totals[id]&&/Watch E|Watch S/.test(b.textContent)))b.click()
}
function wpIcon(key){
 const paths={
  bell:'M18 9a6 6 0 0 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8Z M10 21a3 3 0 0 0 4 0',
  bellMuted:'M4 3l16 18 M9 3.8A6 6 0 0 1 18 9c0 2 .35 3.3 1 4.5 M6 8c0 7-3 7-3 9h13 M10 21a3 3 0 0 0 4 0',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14M10 10v7m4-7v7',
  read:'M4 12.5l5 5L20 6.5',
  unread:'M13 5H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-7 M3 7l9 6 4-3 M22 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  calendar:'M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4 M8 14h2 M14 14h2 M8 17h2',
  home:'M12 2a10 10 0 1 0 .01 0 M16 8l-2.5 5.5L8 16l2.5-5.5Z',
  movies:'M3 9h18v11H3z M3 9L2 5l18-3 1 4L3 9M7 5l3 3m3-4 3 3',
  shows:'M3 5h18v13H3zM8 21h8',
  anime:'M12 3l2.6 6.4L21 12l-6.4 2.6L12 21l-2.6-6.4L3 12l6.4-2.6ZM20 2v4m-2-2h4',
  saved:'M5 3h14v18l-7-5-7 5z',
  arrow:'M4 12h16m-6-6 6 6-6 6',
  plus:'M12 5v14M5 12h14',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  route:'M5 6h11a4 4 0 1 1 0 8H8a3 3 0 0 0 0 6h11m-3-3 3 3-3 3M5 4a2 2 0 1 0 .01 0'
 }
 return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>'
}
const wpTitle=f=>displayTitle(f.title.replace('Marvel One-Shot: ',''))
const wpPoster=(id,lazy=true)=>`<img alt="" loading="${lazy?'lazy':'eager'}" referrerpolicy="no-referrer" src="${posterURL(id)}" onerror="this.style.visibility='hidden'">`
const wpAvailable=f=>!f.upcoming
const wpMatches=(f,mode)=>mode==='movies'?f.type==='Movie':mode==='shows'?f.type==='Series':true
const wpTrack=(done,count)=>`<div class="wp-track"><i style="width:${done*100/(count||1)}%"></i></div>`
function wpPin(g,small=false){
 return `<button class="wp-pin${small?' mini':''}" aria-pressed="${g.following}" aria-label="${g.following?'Remove':'Add'} ${g.name} ${g.following?'from':'to'} library" onclick="followGroup('${g.key}',${+!g.following})">${g.following?icon('check'):wpIcon('plus')}${small?'':g.following?'In library':'Add to library'}</button>`
}
function wpShelves(list){
 return '<div class="wp-shelves">'+list.map(g=>`<div class="wp-shelf"><button class="wp-open" onclick="hub('${g.key}')"><span class="wp-cover">${wpPoster(g.cover)}${g.finished?wpTrack(g.finished,g.list.length):''}</span><b>${g.name}</b><small>${g.finished?g.finished+' of '+g.list.length+' watched':g.list.length+(g.list.length===1?' title':' titles')}</small></button>${wpPin(g,true)}</div>`).join('')+'</div>'
}
const wpSafe=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function posterUnavailable(img){
 if(!img.dataset.retry){img.dataset.retry='1';img.src=img.src.replace('/w342/','/w185/');return}
 img.insertAdjacentHTML('afterend',wpIcon('movies'));img.remove()
}
const wpArt=row=>row.poster?'<img alt="" decoding="async" loading="lazy" referrerpolicy="no-referrer" src="https://image.tmdb.org/t/p/w342'+row.poster+'" onerror="posterUnavailable(this)">':wpIcon(row.id[0]==='t'?'shows':'movies')
let homeRequests=new Map(),homeCards=new Map(),homeSaved=''
function discoverData(){
 const saved=deviceStore.getItem('wp:catalog')||'{}'
 homeSaved=saved
 return JSON.parse(saved)
}
async function fetchDiscover(key,feed=false){
 if(!key||Date.now()-(homeRequests.get(key)||0)<(feed?3600000:600000))return
 homeRequests.set(key,Date.now())
 try{
  const data=feed?await fetch('/catalog/trending.json',{cache:'no-cache',signal:AbortSignal.timeout(15000)}).then(r=>r.json()):
   await import('./catalog/metadata.mjs?v=3490').then(m=>key.startsWith('related:')?m.metadata('related',{seed:key.slice(8)},'en'):key.startsWith('scan:')?m.metadata('scan',{keys:key.slice(5)},'en'):m.metadata('cards',{ids:key},'en'))
  if(!discovery.update(JSON.stringify(data),feed))throw Error()
  if(section==='home'&&(feed||key.startsWith('related:')))paintTrending()
  else if(section==='home'||section==='stats'||(section==='saved'&&libraryTab==='resume'))showHub()
 }catch{
  homeRequests.set(key,Date.now()-(feed?3540000:540000))
  if((feed||key.startsWith('related:'))&&section==='home')paintTrending()
 }
}
function discoverPick(id){
 const item=homeCards.get(id)
 if(!item)return
 const row=[id,item.original||item.title]
 openCatalog(id[0]==='t'?'tv':'movie',{row,target:item.target||discovery.catalog(discoverData()).find(r=>r.id===id)?.target,anime:item.kind==='anime',candidates:titlePaths(row,item.title)})
}
function hideWatched(){return Number(deviceStore.getItem('wp:showWatched'))!==1}
function toggleWatched(){
 saveActivity('showWatched',hideWatched()?1:0)
 showHub()
}
function webProfile(){
 const paths=items.filter(f=>watched.has(f.id)).map(f=>({
  id:(totals[f.id]?'t':'m')+(f.im||guide[f.id]?.im?.[0]),title:f.title,
  at:Number(deviceStore.getItem('wp:activity:'+f.id)||deviceStore.getItem('wp:played:'+f.id+':0'))||0
 }))
 const {journal,dismissed}=profiles.info(personalData())
 return discovery.profile(discoverData(),paths,journal,dismissed)
}
function paintTrending(){
 const box=$('wp-trends')
 if(!box)return
 const profile=webProfile()
 const key=discovery.seedRequest(profile)
 if(key)fetchDiscover(key)
 const {recommended,because,title,trends,fresh}=discovery.personalize(profile,hideWatched(),episodeInbox.latest(),newestReleases(items))
 function rail(heading,rows,ranked=false){
  if(!rows.length)return ''
  return wpHeading(wpSafe(heading))+wpRail(rows.map((v,i)=>{
   if(!v.episode&&!homeCards.get(v.id)?.target)homeCards.set(v.id,v)
   const action=v.episode?"openCatalog('episode:"+v.id+":"+v.s+":"+v.n+"')":"discoverPick('"+v.id+"')"
   return wpTile(wpArt(v),v.title,v.sub||(v.id[0]==='t'?'TV Show':'Movie')+' · '+v.date.slice(0,4),action,ranked?i+1:0)
  }))
 }
 box.innerHTML=rail('Newly added episodes',fresh)+rail('Recommended for you',recommended)+
  rail('Because you watched '+title,because)+rail('Trending this week',trends,true)
}

function wpTile(image,title,sub,action,rank){
 return '<button class="wp-open" onclick="'+action+'"><span class="wp-cover">'+image+(rank?'<span class="wp-rank">'+rank+'</span>':'')+'</span><b dir="auto">'+wpSafe(title)+'</b><small>'+wpSafe(sub)+'</small></button>'
}
const wpRail=cards=>'<div class="wp-rail">'+cards.join('')+'</div>'
function requestProgressScan(saved){
 const keys=discovery.scanKeys(saved)
 if(keys)fetchDiscover('scan:'+keys)
}
function checkContinue(){
 if(!document.hidden&&(section==='home'||section==='saved'&&libraryTab==='resume'))requestProgressScan(discoverData())
}
document.addEventListener('visibilitychange',checkContinue)
function continueRows(recent,hiddenOnly=false){
 const saved=discoverData()
 fetchDiscover(discovery.missing(saved).join(','))
 requestProgressScan(saved)
 return discovery.resume(recent,k=>deviceStore.getItem('wp:'+k),saved,f=>f.im||guide[f.id]?.im?.[0],hiddenOnly)
}
function restoreContinue(key){
 saveActivity(key,0)
 showHub()
}
function removeContinue(key,at){
 saveActivity(key,Math.max(at,Date.now()))
 showHub()
}
function continueCards(rows,restore=false){
 return '<div class="wp-recent">'+rows.map(r=>{
  if(!r.f)homeCards.set(r.id,r)
  const action=r.f?wpRecentCard(r.f):
   '<button onclick="discoverPick(\''+r.id+'\')"><span class="wp-thumb">'+wpArt(r)+(r.pct?wpTrack(r.pct,100):'')+'</span><span><b dir="auto">'+wpSafe(r.title)+'</b><small>'+(r.upNext?'Up next':'Resume')+' · '+wpSafe(r.sub)+'</small></span>'+icon('next')+'</button>'
  const name=wpSafe(r.f?wpTitle(r.f):r.title).replaceAll('"','&quot;')
  if(restore)return '<div class="wp-resume">'+action+'<button class="wp-restore" aria-label="Restore '+name+' to Continue Watching" onclick="restoreContinue(\''+r.hide+'\')">Restore</button></div>'
  return '<div class="wp-resume">'+action+'<button class="wp-dismiss" title="Remove from Continue Watching and keep progress" aria-label="Remove '+name+' from Continue Watching" onclick="removeContinue(\''+r.hide+'\','+r.at+')">×</button></div>'
 }).join('')+'</div>'
}

function discoverHome(recent,groups){
 homeCards.clear()
 const entries=continueRows(recent)
 let html='<div class="wp-personal"><h2>Discover</h2><button class="wp-soon" onclick="openCatalog(\'soon\')">Coming Soon</button><button class="plain" onclick="openCatalog(\'surprise\')">Surprise me</button><button class="plain" onclick="openCatalog(\'moods\')">Moods</button><button class="plain" aria-pressed="'+hideWatched()+'" onclick="toggleWatched()">'+(hideWatched()?'✓ ':'')+'Hide watched</button></div>'
 html+=entries.length?wpHeading('Continue Watching',entries.length>3?'resume':null,'See all')+continueCards(entries.slice(0,3)):''
 html+='<section id="wp-trends"></section>'
 const latest=newestReleases(items).filter(({f})=>!hideWatched()||!watched.has(f.id))
 if(latest.length)html+=wpHeading('New Releases')+wpRail(latest.map(({f,date})=>wpTile(wpPoster(f.id),wpTitle(f)+recentLabel(f),new Date(date+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}),"why('"+f.id+"')")))
 const picks=['marvel','wars','potter','piece'].map(k=>groups.find(g=>g.key===k)).filter(Boolean)
 return html+'<section class="wp-path-strip">'+wpHeading('Watch paths','explore','Browse all')+'<div>'+picks.map(g=>'<button onclick="hub(\''+g.key+'\')">'+wpIcon('route')+wpSafe(g.name)+'</button>').join('')+'</div></section>'
}
function wpPath(g){
 const ordered=collectionOrder==='timeline'?collectionTimeline(g):g.list
 const list=ordered.filter(f=>wpMatches(f,pathFilter))
 const next=list.find(f=>!watched.has(f.id)&&wpAvailable(f))
 const start=next?list.indexOf(next):-1
 const modes=(pairs,current,handler)=>'<div class="wp-switch">'+pairs.map(([value,name])=>`<button aria-pressed="${current===value}" onclick="${handler.replace('VALUE',value)}">${name}</button>`).join('')+'</div>'
 const mixed=g.list.some(f=>totals[f.id])&&g.list.some(f=>f.type==='Movie')
 const note=g.key==='dc'?'Timeline groups separate continuities.':g.category==='Anime'||g.key==='pokemon'?'Episode numbering can vary by provider.':''
 return `<div class="wp-path"><button class="plain wp-back" onclick="leavePath()">← ${destinations[collectionBack]}</button>
 <div class="wp-pathhead"><div class="wp-smallcover">${wpPoster(g.cover,false)}</div><div class="wp-overview"><div class="wp-kicker">Watch path</div><h2>${g.name}</h2><p>${g.finished} of ${g.list.length} watched</p>${wpTrack(g.finished,g.list.length)}</div>${wpPin(g)}</div>
 <div class="wp-controls">${modes([['timeline','Timeline'],['release','Release order']],collectionOrder,"setPathOrder('VALUE')")}${mixed?modes([['all','All'],['movies','Movies'],['shows','TV Shows']],pathFilter,"pathFilter='VALUE';draw()"):''}
 ${start>0?`<button class="plain green" onclick="$('wp-next').scrollIntoView({block:'center'});$('wp-next').querySelector('button').focus({preventScroll:true})">Jump to next ↓</button>`:''}</div>
 ${g.key==='marvel'?'<button class="plain green wp-planlink" onclick="hub(\'planner\')">Open Marvel watch path · Choose a target movie →</button>':''}
 ${note?'<p class="wp-note">'+note+'</p>':''}
 <ol class="wp-steps">${list.map((f,i)=>{
 const done=watched.has(f.id),isNext=f===next,n=totals[f.id],ready=wpAvailable(f)
 return `<li class="${done?'seen':isNext?'next':''}" ${isNext?'id="wp-next"':''}><span class="wp-node">${done?icon('check'):String(i+1).padStart(2,'0')}</span>
 <div class="wp-step"><button class="wp-item" onclick="why('${f.id}')"><span class="wp-thumb">${wpPoster(f.id)}${posterMeter(f)}</span><span>${isNext?'<em>Up next</em>':''}<b>${wpTitle(f)}</b><small>${[year(f),f.type,ready?viewing(f)?.text||(n?episodes(f).length+' / '+n+' episodes':duration(f)):'Upcoming'].filter(v=>v&&v!=='TBD').join(' · ')}</small></span></button>
 ${ready?`<button class="wp-done" aria-pressed="${done}" aria-label="Toggle watched for ${wpTitle(f)}" onclick="toggle('${f.id}')">${icon('check')}</button>`:''}</div></li>`
 }).join('')}</ol></div>`
}
function wpRecentCard(f){
 return `<button onclick="resumeFromHome('${f.id}')"><span class="wp-thumb">${wpPoster(f.id)}${posterMeter(f)}</span><span><b>${wpTitle(f)}</b><small>${viewing(f)?.text||(totals[f.id]?'Up next · '+epName(f,nextEp(f)):'Resume')}</small></span>${icon('next')}</button>`
}
function wpHeading(name,to,label){
 return `<div class="wp-heading"><h2>${name}</h2>${to?`<button class="plain" onclick="hub('${to}')">${label} ${wpIcon('arrow')}</button>`:''}</div>`
}
let libraryTab='titles',libraryKind='all',libraryTerm='',libraryLimit=24,libraryList='',librarySort='added'
let animeRequest=0,artLoading=false
function setLibraryTab(tab){
 libraryTab=tab
 showHub()
 document.querySelector('.wp-library-tabs [aria-pressed=true]')?.focus({preventScroll:true})
}
function filterLibrary(kind){
 libraryKind=kind;libraryLimit=24
 showHub()
 document.querySelector('.wp-filters [aria-pressed=true]')?.focus({preventScroll:true})
}
async function libraryAnime(){
 if(Date.now()-animeRequest<3600000)return
 animeRequest=Date.now()
 const key='wp:anime-ids'
 try{
  const cached=rawStore.getItem(key)
  if(cached)discovery.indexAnime(cached)
  const r=await fetch('/catalog/data/anime-ids.json',{cache:'no-cache',signal:AbortSignal.timeout(15000)})
  if(!r.ok)throw Error()
  const json=await r.text()
  if(!discovery.indexAnime(json))throw Error()
  if($('wp-saved-grid'))paintSaved()
  rawStore.setItem(key,json)
 }catch{animeRequest=Date.now()-3540000}
}
async function libraryArt(rows){
 if(artLoading)return
 const ids=discovery.needed(rows,librarySort)
 if(!ids.length)return
 artLoading=true
 try{
  const {metadata}=await import('./catalog/metadata.mjs?v=3490')
  discovery.update(JSON.stringify(await metadata('cards',{ids:ids.join(',')},'en')))
 }catch{}finally{
  setTimeout(()=>{artLoading=false;if($('wp-saved-grid'))paintSaved()},350)
 }
}
function paintSaved(){
 const box=$('wp-saved-grid')
 if(!box)return
 const all=discovery.sorted(discovery.bookmarks(discoverData(),libraryKind,libraryTerm,libraryList),librarySort)
 const rows=all.slice(0,libraryLimit)
 $('wp-saved-count').textContent=all.length+(all.length===1?' title':' titles')
 const focused=box.contains(document.activeElement)?document.activeElement.dataset.savedId:null
 box.replaceChildren()
 for(const r of rows){
  homeCards.set(r.id,r)
  const b=document.createElement('button')
  b.className='wp-open';b.dataset.savedId=r.id
  b.onclick=()=>discoverPick(r.id)
  b.innerHTML='<span class="wp-cover">'+wpArt(r)+(r.pct?wpTrack(r.pct,100):'')+'</span><b dir="auto">'+wpSafe(r.title)+'</b><small>'+wpSafe(r.sub)+'</small>'
  const caption=discovery.caption(r,librarySort)
  if(caption){const tag=document.createElement('small');tag.textContent=caption;tag.className='wp-left';b.append(tag)}
  box.append(b)
  if(r.id===focused)b.focus({preventScroll:true})
 }
 const empty=$('wp-saved-empty')
 empty.hidden=!!all.length
 if(!all.length){
  const k=({movie:'movies',tv:'shows',anime:'anime'})[libraryKind]||'movies'
  empty.innerHTML=libraryList?'No titles match this status and filter.':libraryTerm?'No saved titles match this search.':'<p>Use + Save on a title to see it here.</p><button class="primary" onclick="hub(\''+k+'\')">Browse '+destinations[k]+'</button>'
 }
 $('wp-more-saved').hidden=rows.length>=all.length
 libraryArt(['rating','date','left','progress'].includes(librarySort)?all:rows)
}
function savedLibrary(mine,recent,releases){
 const tabs=[['titles','Saved titles'],['resume','In progress'],['paths','Watch paths']]
 let html='<div class="wp-heading wp-library-heading"><h2>My Library</h2><div><button class="plain" onclick="openCatalog(\'profiles\')">'+profileImage()+wpSafe(profileButton())+'</button><button class="plain" onclick="openCatalog(\'reviews\')">My ratings</button><button class="plain" onclick="openCatalog(\'lists\')">My lists</button><button class="plain" onclick="hub(\'stats\')">My Progress '+wpIcon('arrow')+'</button></div></div>'
 html+='<div class="wp-switch wp-library-tabs" role="group" aria-label="Library views">'+tabs.map(([k,t])=>'<button aria-pressed="'+(libraryTab===k)+'" onclick="setLibraryTab(\''+k+'\')">'+t+'</button>').join('')+'</div>'
 if(libraryTab==='paths'){
  return html+wpHeading('Saved paths','explore','Browse all')+(mine.length?wpShelves(mine):'<p class="mut">Use + on a watch path to save it here.</p>')+releases
 }
 if(libraryTab==='resume'){
  const entries=continueRows(recent)
  const hidden=continueRows(recent,true)
  const restore=hidden.length?'<details class="wp-hidden"><summary>Hidden from Continue Watching ('+hidden.length+')</summary>'+continueCards(hidden,true)+'</details>':''
  return html+restore+(entries.length?continueCards(entries):'<p class="mut">Movies and episodes you start will appear here.</p>')
 }
 if(navigator.onLine===false)html+='<p class="wp-left">Offline · Saved titles and previously opened guides</p>'
 const filters=[['all','All'],['movie','Movies'],['tv','TV Shows'],['anime','Anime']]
 html+='<div class="wp-library-tools"><div class="wp-filters" role="group" aria-label="Filter saved titles">'+filters.map(([k,t])=>'<button aria-pressed="'+(libraryKind===k)+'" onclick="filterLibrary(\''+k+'\')">'+t+'</button>').join('')+'</div>'
 html+='<select aria-label="Library status" class="wp-status-filter" onchange="libraryList=this.value;libraryLimit=24;paintSaved()">'+Object.entries({'':'All statuses',...libraryStatus.labels}).map(([k,t])=>'<option value="'+k+'"'+(libraryList===k?' selected':'')+'>'+t+'</option>').join('')+'</select>'
 html+='<select aria-label="Sort saved titles" class="wp-status-filter" onchange="librarySort=this.value;libraryLimit=24;paintSaved()">'+Object.entries(discovery.sorts).map(([k,t])=>'<option value="'+k+'"'+(librarySort===k?' selected':'')+'>'+t+'</option>').join('')+'</select>'
 html+='<div class="wp-search"><label>'+wpIcon('search')+'<input type="search" id="wp-saved-search" maxlength="120" placeholder="Search saved titles" aria-label="Search saved titles"></label></div></div>'
 return html+'<p class="wp-count" role="status" id="wp-saved-count"></p><div id="wp-saved-grid"></div><div hidden id="wp-saved-empty"></div><button hidden id="wp-more-saved">Show more titles</button>'
}
let statsYear=0
function watchDashboard(){
 fetchDiscover(watchStats.missing(discoverData()))
 const s=watchStats.report({saved:discoverData(),log:JSON.parse(deviceStore.getItem('wp:watchtime')||'{}'),
  films:items,identify:f=>f.im||guide[f.id]?.im?.[0],read:k=>deviceStore.getItem('wp:'+k),seen:episodes,done:f=>watched.has(f.id),size:f=>totals[f.id],
  genre:f=>f.genre||(!f.scope?detailsById[f.id]?.genre:''),year:statsYear})
 function chart(title,rows){
  const max=Math.max(1,...rows.map(r=>r[1]))
  return '<section class="activity-panel"><h3>'+title+'</h3><div class="activity-chart">'+rows.map(([label,n])=>
   '<div title="'+label+' · '+watchStats.clock(n)+'"><span>'+watchStats.clock(n)+'</span><i style="height:'+Math.round(n/max*96)+'px"></i><b>'+label+'</b></div>').join('')+'</div></section>'
 }
 const stats='<div class="wp-stats">'+s.totals.map(([n,l])=>'<div><b>'+n+'</b>'+l+'</div>').join('')+'</div>'
 const annual='<div class="stats-year"><h2>Year in review</h2><select aria-label="Review year" onchange="statsYear=Number(this.value);showHub()">'+s.years.map(y=>'<option '+(y===s.selected?'selected':'')+'>'+y+'</option>').join('')+'</select></div>'
 const groups=s.groups.map(([name,rows])=>'<section class="activity-panel"><h3>'+name+'</h3>'+(rows.length?rows.map(([title,n])=>
  '<div class="activity-row"><span dir="auto">'+wpSafe(title)+'</span><b>'+watchStats.clock(n)+'</b></div>'+wpTrack(n,rows[0][1])).join(''):'<p class="mut">No viewing data yet.</p>')+'</section>').join('')
 return '<div class="watch-dashboard">'+stats+(s.equivalent?'<p class="wp-note">'+s.equivalent+'</p>':'')+chart('Last 7 days',s.week)+annual+'<p class="stats-summary">'+wpSafe(s.review)+'</p>'+chart('Monthly watch time · '+s.selected,s.months)+'<div class="activity-groups">'+groups+'</div><p class="wp-note">'+wpSafe(s.note)+'</p></div>'
}

function showHub(){
 const active=section!=='planner',nav=document.querySelector('nav')
 $('planner').hidden=active;$('library').hidden=!active
 if(!active){
  nav.insertAdjacentHTML('afterbegin','<button onclick="hub(\'home\')">'+wpIcon('home')+'Discover</button>')
  return
 }
 const {groups,mine,soon,finished,recent}=libraryModel(items,k=>deviceStore.getItem('wp:'+k),x=>watched.has(x.id),x=>totals[x.id],x=>episodes(x).length)
 const group=groups.find(g=>g.key===section)
 const current=group?collectionBack:section
 nav.innerHTML=['home','movies','shows','anime','saved'].map(k=>{
  const name=k==='saved'?'<span><span class="wp-library-prefix">My </span>Library</span>':destinations[k]
  const on=k===(current==='explore'?'home':current==='stats'?'saved':current)
  return `<button ${on?'class="on" aria-current="page"':''} onclick="hub('${k}')">${wpIcon(k)}${name}</button>`
 }).join('')+'<button id="wp-schedule" type="button" aria-haspopup="dialog" onclick="openCatalog(\'schedule\')">'+wpIcon('calendar')+'Schedule</button>'
 const releases=soon.length?wpHeading('Upcoming releases')+soon.map(({f,when})=>`<button class="line plain spread" onclick="why('${f.id}')"><b>${wpTitle(f)}</b><span class="green">${when}</span></button>`).join(''):''
 const categoryView=Object.hasOwn(titleKinds,section)
 const browse=section==='explore'||(categoryView&&showPaths)
 if(categoryView&&!showPaths){
  const kind=titleKinds[section]
  if($('wp-title-grid')?.dataset.kind===kind){updateBrowseSaved();return}
  $('library').innerHTML=browseHeader()+'<iframe id="wp-title-grid" data-kind="'+kind+'" title="Browse '+destinations[section]+'" src="'+catalogURL+'&amp;browse='+kind+'"></iframe>'
  return
 }
 let html=''
 if(group)html=wpPath(group)
 else if(section==='stats'){
  html='<button class="plain wp-back" onclick="hub(\'saved\')">← My Library</button>'+wpHeading('Watch statistics')+watchDashboard()+wpHeading('Watch history')+recentPlays()+(mine.length?wpHeading('By collection')+wpShelves(mine):'')
 }else if(section==='saved'){
  homeSaved=deviceStore.getItem('wp:catalog')||'{}'
  html=savedLibrary(mine,recent,releases)
 }else if(browse){
  html=(categoryView?browseHeader():wpHeading('Watch paths','saved','My Library'))+`<div class="wp-search"><label>${wpIcon('search')}<input id="exploreQuery" type="search" placeholder="Search paths and titles" aria-label="Search paths and titles"></label>${section==='anime'?'':`<select id="exploreCategory" aria-label="Category">${browseCategories.map(k=>'<option value="'+k+'">'+(k==='All'?'All categories':k)+'</option>').join('')}</select>`}</div><div id="exploreResults"></div>`
 }else{
  html=discoverHome(recent,groups)
 }
 $('library').innerHTML=html+((section==='home'||section==='saved')?'<p class="wp-note">TMDB · This product uses the TMDB API but is not endorsed or certified by TMDB. Episode data from '+external('https://www.tvmaze.com/','TVmaze')+(feedRevision?' · Checked '+new Date(feedRevision).toISOString().slice(0,10):'')+'</p>':'')
 if(section==='home'){paintTrending();fetchDiscover('trending',true)}
 if(section==='saved'&&libraryTab==='titles'){
  const search=$('wp-saved-search')
  search.value=libraryTerm
  search.oninput=()=>{libraryTerm=search.value;libraryLimit=24;paintSaved()}
  $('wp-more-saved').onclick=()=>{libraryLimit+=24;paintSaved()}
  libraryAnime();paintSaved()
 }
 if(!browse)return
 const q=$('exploreQuery'),category=section==='anime'?null:$('exploreCategory')
 q.value=browseTerm
 if(category)category.value=browseCategory
 function refresh(reset){
  if(reset)browseLimit=15
  browseTerm=q.value;browseCategory=category?.value||'All'
  const candidates=groups.map(g=>{
   const list=g.list.filter(f=>wpMatches(f,section))
   return {...g,list,cover:list.some(f=>f.id===g.cover)?g.cover:list[0]?.id,finished:list.filter(f=>watched.has(f.id)).length}
  }).filter(g=>g.list.length)
  const matches=browseMatches(candidates,section==='anime'?'Anime':browseCategory,browseTerm)
  const count=matches.length
  $('exploreResults').innerHTML=`<p class="wp-count" role="status">${count?count+(count===1?' path':' paths'):'No matches. Try a different title or category.'}</p>${wpShelves(matches.slice(0,browseLimit))}${count>browseLimit?'<button id="wp-more">Show more paths</button>':''}`
  if(count>browseLimit)$('wp-more').onclick=()=>{browseLimit+=15;refresh(false)}
 }
 q.oninput=()=>refresh(true)
 if(category)category.onchange=q.oninput
 refresh(false)
}
function profileButton(){
 const v=profiles.info(personalData(),profileId).people[profileId]
 return (v?.photo?'':v?.icon||'🎬')+' '+(v?.name||'Main')+' · Profiles'
}
function profileImage(){
 const url=profiles.info(personalData()).people[profileId]?.photo
 return url?'<img width="28" height="28" alt="" class="wp-profile-photo" src="'+url+'">':''
}
function guideCache(){
 try{const list=JSON.parse(deviceStore.getItem('wp:offline-guides')||'[]');return Array.isArray(list)?list:[]}catch{return []}
}
function cacheGuide(value){
 try{
  const next=watchExtras.put(guideCache(),value)
  if(next)deviceStore.setItem('wp:offline-guides',JSON.stringify(next))
 }catch{/* A full cache must never prevent library and progress changes. */}
}
function offlineText(id){
 return watchExtras.offline(id,JSON.parse(deviceStore.getItem('wp:catalog')||'{}'),guideCache())
}
function showOffline(text){
 const dialog=document.createElement('dialog')
 dialog.className='wp-offline'
 dialog.setAttribute('aria-label','Offline library')
 dialog.innerHTML='<div class="wp-heading"><h2>Offline library</h2><button class="plain">Close</button></div><p></p><small>Reconnect for live listings and playback.</small>'
 dialog.querySelector('p').textContent=text||'Your saved titles and watch paths are available in My Library.'
 dialog.querySelector('button').onclick=()=>dialog.close()
 dialog.onclose=()=>dialog.remove()
 document.body.append(dialog);dialog.showModal()
}
function openCatalog(kind,selected=null){
 const offline=selected?.row?offlineText(selected.row[0]):''
 if(navigator.onLine===false)return showOffline(offline)
 let started=false
 const dialog=document.createElement('dialog'),frame=document.createElement('iframe')
 dialog.className='catalog-window';frame.allow='autoplay; fullscreen; picture-in-picture; encrypted-media';frame.allowFullscreen=true;frame.title='WatchPath catalog'
 const close=document.createElement('button')
 close.textContent='×';close.setAttribute('aria-label','Close catalog')
 close.onclick=()=>dialog.close()
 function receive(e){
  if(e.origin!==location.origin||e.source!==frame.contentWindow)return
  const {action,id,value}=e.data||{}
  if(action==='private'){
   if(!accountId||typeof value!=='object'||!value||!Number.isInteger(id))return
   cloud.tools(value,accountId).then(result=>{
    if(!dialog.open||cloud.owner()!==accountId)return
    if(result.status==='ok'&&value.op==='enter'){writePersonal('switch',value.slot,dialog);return}
    frame.contentWindow.postMessage({action:'reply',id,result},location.origin)
   }).catch(()=>frame.contentWindow?.postMessage({action:'reply',id,result:{status:'offline'}},location.origin))
   return
  }
  if(action==='save'&&id==='offline-guide'){cacheGuide(value);return}
  if(action==='save'&&id==='switch'&&accountId)return
  if(action==='exit'){dialog.close();return}
  if(action==='watchPath'&&selected?.candidates?.some(c=>c.groups.some(g=>g.key===id))){
   dialog.close();hub(id)
   return
  }
  const saved=JSON.parse(deviceStore.getItem('wp:catalog')||'{}')
  if(action==='save'&&typeof id==='string'&&typeof value==='string'&&/^(?:switch$|restore$|reset-title$|p:)/.test(id)){writePersonal(id,value,dialog);return}
  if(action==='ready'){started=true;close.hidden=true;frame.contentWindow.postMessage({action:'start',saved,kind,personal:getPersonal(kind),offline,selected,countdown:Number(deviceStore.getItem('wp:delay')),paths:scheduledPaths(items,k=>deviceStore.getItem('wp:'+k),f=>f.im||guide[f.id]?.im?.[0]),player:new URLSearchParams(location.search).get('player')==='bingeapi',autoplay:deviceStore.getItem('wp:auto')==='1',animeLabels:episodeTypes.data,animeFeed:episodeTypes.feed},location.origin)}
  if(action==='save'&&id==='delay'&&[3,5,10,15,30].includes(+value)){saveActivity('delay',+value);return}
  if(action==='save'&&/^elapsed-[mt][1-9]\d{0,9}$/.test(id)){
   recordViewing(id.slice(8),Number(value));if(accountId)exchange()
   return
  }
  if(action!=='save'||!/^([mt][1-9]\d{0,9})(?:-\d{1,4}-\d{1,5})?$/.test(id)||typeof value!=='string'||value.length>3200)return
  if(value)saved[id]=value;else delete saved[id]
  deviceStore.setItem('wp:catalog',JSON.stringify(saved))
  if(/^[mt][0-9]+$/.test(id)){episodeAlerts.sync();episodeInbox.refresh()}
  if(accountId){
   clock=Math.max(clock+1,Date.now())
   outbox['p:catalog:'+id]=[clock,crypto.randomUUID(),value]
   deviceStore.setItem(pendingKey,JSON.stringify(outbox));exchange()
  }
 }
 dialog.onclose=()=>{window.removeEventListener('message',receive);dialog.remove();updateBrowseSaved();refreshDiscover();episodeInbox.refresh()}
 window.addEventListener('message',receive)
 frame.src=catalogURL+(selected||['profiles','history','reviews','soon','lists','surprise','moods','reminders'].includes(kind)||kind.startsWith('review:')?'&detail=1':'')
 if(offline){
  const fallback=()=>{if(!started&&dialog.open){dialog.close();showOffline(offline)}}
  frame.addEventListener('load',()=>setTimeout(fallback,450),{once:true})
  setTimeout(fallback,10000)
 }
 dialog.append(frame,close);document.body.append(dialog);dialog.showModal()
}

function refreshDiscover(){
 if(section==='stats'&&homeSaved!==(deviceStore.getItem('wp:catalog')||'{}')){showHub();return}
 if((section==='home'||section==='saved')&&homeSaved!==(deviceStore.getItem('wp:catalog')||'{}'))showHub()
}
addEventListener('storage',refreshDiscover)
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&section==='home')fetchDiscover('trending',true)})
const initialBrowse=navigator.onLine===false?'saved':new URLSearchParams(location.search).get('browse')
if(initialBrowse==='saved'||Object.hasOwn(titleKinds,initialBrowse))addEventListener('DOMContentLoaded',()=>{
 const u=new URL(location.href);u.searchParams.delete('browse');history.replaceState(null,'',u)
 hub(initialBrowse)
})
const initialCatalog=new URLSearchParams(location.search).get('catalog')
if(['movie','schedule'].includes(initialCatalog))addEventListener('DOMContentLoaded',()=>{const u=new URL(location.href);u.searchParams.delete('catalog');history.replaceState(null,'',u);openCatalog(initialCatalog)})

if(new URLSearchParams(location.search).has('alerts'))addEventListener('DOMContentLoaded',()=>{
 const u=new URL(location.href);u.searchParams.delete('alerts');history.replaceState(null,'',u)
 episodeInbox.open()
})

// In-app notices are independent from push permission and watch progress.
const episodeInbox=(()=>{
 const storage='wp:read-episodes:1',deletedStorage='wp:deleted-episodes:1'
 const bell=$('wp-notifications')
 const readSet=key=>{try{return new Set(JSON.parse(deviceStore.getItem(key)||'[]'))}catch{return new Set()}}
 let seen=readSet(storage),dismissed=readSet(deletedStorage),undoTimer,rows=[],identity='',checked=0,epoch=0,message='',loading=false
 let box=null,filter='all'
 const active=()=>{
  const reminders=watchExtras.reminders(JSON.parse(deviceStore.getItem('wp:catalog')||'{}'),profiles.info(personalData()).reminders)
  const time=v=>v.time?new Date(v.time).getTime():Date.parse(v.day)
  return [...rows,...reminders].filter(v=>!dismissed.has(v.key)).sort((a,b)=>time(b)-time(a))
 }
 const unread=()=>active().filter(v=>!seen.has(v.key))
 function paint(){
  const count=unread().length
  const title='Notifications · '+count+' unread'
  bell.setAttribute('aria-label',title);bell.title=title
  bell.classList.toggle('has-notices',count>0)
  const badge=bell.querySelector('span')
  badge.hidden=!count;badge.textContent=count>99?'99+':String(count)
  if(!box)return
  const list=box.querySelector('.wp-notices'),previous=list.scrollTop
  const all=active(),visible=filter==='all'?all:unread()
  const clear=box.querySelector('.wp-clear-all')
  clear.hidden=!all.length
  clear.title='Delete all notifications, including read and unread'
  box.querySelector('.wp-notice-info').textContent=count+' unread · Last 30 days'
  box.querySelector('.wp-read-all').disabled=!count
  box.querySelector('.wp-reload').disabled=loading
  box.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===filter)))
  list.replaceChildren()
  const add=(parent,tag,text,cls)=>{
   const n=document.createElement(tag)
   if(cls)n.className=cls
   if(text)n.textContent=text
   parent.append(n)
   return n
  }
  if(message||loading)add(list,'div',loading?'Checking for new episodes…':message,'wp-notice-message')
  if(!visible.length&&!loading&&!message){
   const empty=add(list,'div','','wp-notice-empty')
   const caughtUp=filter==='unread'&&all.length
   add(empty,'strong',caughtUp?'You’re all caught up':'No recent episodes')
   add(empty,'p',caughtUp?'Choose All to see episodes you’ve read.':'New releases from your saved shows, anime and followed watch paths will appear here.')
  }
  let date=''
  for(const v of visible){
   const day=(v.time?new Date(v.time):new Date(v.day+'T12:00:00')).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})
   if(date!==day){date=day;add(list,'h3',day)}
   const fresh=!seen.has(v.key)
   const line=add(list,'div','',fresh?'wp-notice-line fresh':'wp-notice-line')
   const b=add(line,'button','',fresh?'wp-notice fresh':'wp-notice')
   const episode=v.watchlist?'Watchlist reminder':'Season '+v.s+' episode '+v.n
   b.type='button';b.setAttribute('aria-label',(fresh?'Unread · ':'')+v.title+' · '+episode+' · '+(v.name||''))
   const art=add(b,'span','','wp-notice-art')
   if(/^\/[\w-]+\.(jpg|png|webp)$/.test(v.poster)){
    const image=add(art,'img')
    image.alt='';image.loading='lazy';image.src='https://image.tmdb.org/t/p/w185'+v.poster
   }
   const copy=add(b,'span','','wp-notice-copy')
   add(copy,'strong',v.title).dir='auto'
   add(copy,'span',v.watchlist?v.name:'S'+v.s+' E'+v.n+(v.name?' · '+v.name:'')).dir='auto'
   add(b,'span','','wp-notice-dot')
   const action=add(line,'button','','wp-notice-mark')
   const label=fresh?'Mark as read':'Mark as unread'
   action.type='button'
   action.title=label
   action.setAttribute('aria-label',label+' · '+v.title+' '+episode)
   action.innerHTML=wpIcon(fresh?'read':'unread')
   const change=()=>{
    const index=[...list.querySelectorAll('.wp-notice-mark')].indexOf(action)
    mark([v],fresh)
    const buttons=list.querySelectorAll('.wp-notice-mark')
    const next=buttons[index]||buttons[index-1]||box.querySelector('[data-view="all"]')
    next.focus({preventScroll:true})
   }
   action.onclick=change
   const trash=add(line,'button','','wp-notice-delete')
   trash.type='button';trash.title='Delete notification'
   trash.setAttribute('aria-label',trash.title+' · '+v.title+' '+episode)
   trash.innerHTML=wpIcon('trash')
   trash.onclick=()=>deleteNotice(v)
   b.oncontextmenu=e=>{
    e.preventDefault()
    const menu=document.createElement('dialog')
    menu.className='wp-notice-menu'
    menu.setAttribute('aria-label','Notification actions')
    const option=add(menu,'button',label)
    option.type='button'
    option.insertAdjacentHTML('afterbegin',action.innerHTML)
    const remove=add(menu,'button',trash.title,'wp-menu-delete')
    remove.type='button'
    remove.insertAdjacentHTML('afterbegin',trash.innerHTML)
    remove.onclick=()=>{menu.close();deleteNotice(v)}
    box.append(menu)
    menu.onclose=()=>menu.remove()
    menu.onclick=ev=>{if(ev.target===menu)menu.close()}
    option.onclick=()=>{menu.close();if(active().some(row=>row.key===v.key))change()}
    menu.showModal()
    const rect=b.getBoundingClientRect()
    menu.style.left=Math.max(8,Math.min(e.clientX||rect.left,innerWidth-menu.offsetWidth-8))+'px'
    menu.style.top=Math.max(8,Math.min(e.clientY||rect.top,innerHeight-menu.offsetHeight-8))+'px'
   }
   b.onclick=()=>{mark([v]);if(v.watchlist){openCatalog(v.id[0]==='t'?'tv':'movie',{row:[v.id,v.title]});return}openCatalog('episode:'+v.id+':'+v.s+':'+v.n)}
  }
  list.scrollTop=previous
 }
 function mark(entries,read=true){updateFlags('notice',entries,read)}
 function updateFlags(kind,entries,value){
  const flags=kind==='notice'?seen:dismissed
  for(const v of entries){
   if(flags.has(v.key)===value)continue
   if(value)flags.add(v.key);else flags.delete(v.key)
   if(accountId){
    clock=Math.max(clock+1,Date.now())
    outbox['p:'+kind+':'+v.key]=[clock,crypto.randomUUID(),value]
   }
  }
  deviceStore.setItem(kind==='notice'?storage:deletedStorage,JSON.stringify([...flags]))
  paint()
  if(accountId){deviceStore.setItem(pendingKey,JSON.stringify(outbox));exchange()}
 }
 function restore(records){
  const changed=new Set()
  for(const [k,row] of Object.entries(records)){
   const match=/^p:(notice|dismiss):(t[1-9]\d{0,8}-\d{1,4}-\d{1,5}|watch-[mt][1-9]\d{0,8}-\d{1,15})$/.exec(k)
   if(!match||typeof row[2]!=='boolean')continue
   const [,kind,key]=match,flags=kind==='notice'?seen:dismissed
   if(flags.has(key)===row[2])continue
   if(row[2])flags.add(key);else flags.delete(key)
   changed.add(flags)
  }
  if(changed.has(seen))deviceStore.setItem(storage,JSON.stringify([...seen]))
  if(changed.has(dismissed))deviceStore.setItem(deletedStorage,JSON.stringify([...dismissed]))
  if(changed.size)paint()
  refresh()
 }
 function deleteNotice(v){deleteNotices(active().filter(row=>row.key===v.key),false)}
 function deleteNotices(entries,bulk){
  if(!box||!entries.length)return
  const panel=box,bar=panel.querySelector('.wp-deleted'),undo=bar.querySelector('button')
  const index=bulk?-1:(filter==='all'?active():unread()).findIndex(row=>row.key===entries[0].key)
  updateFlags('dismiss',entries,true)
  bar.querySelector('span').textContent=entries.length===1?'Notification deleted':entries.length+' notifications cleared'
  clearTimeout(undoTimer)
  bar.hidden=false
  const finish=restore=>{
   if(box!==panel)return
   clearTimeout(undoTimer)
   const focused=document.activeElement===undo
   bar.hidden=true
   undo.onclick=null
   if(restore)updateFlags('dismiss',entries,false)
   if(focused){
    const buttons=panel.querySelectorAll('.wp-notice-delete')
    const next=bulk&&restore?panel.querySelector('.wp-clear-all'):buttons[Math.min(index,buttons.length-1)]
    const fallback=panel.querySelector('[data-view="'+filter+'"]')
    const target=next&&!next.hidden?next:fallback
    target.focus({preventScroll:true})
   }
  }
  undo.onclick=()=>finish(true)
  undo.focus({preventScroll:true})
  undoTimer=setTimeout(()=>finish(false),8000)
 }
 async function refresh(force=false){
  const lib=episodeAlerts.library()
  const key=JSON.stringify(lib)
  if(key===identity&&!force&&(loading||Date.now()-checked<300000)){paint();return}
  if(key!==identity)rows=[]
  identity=key
  const seq=++epoch
  loading=true;message='';paint()
  try{
   const result=await episodeAlerts.request({action:'inbox',...lib})
   if(seq!==epoch)return
   if(!Array.isArray(result.items))throw Error()
   rows=result.items.filter(v=>/^t[1-9]\d{0,8}$/.test(v.id)&&Number.isInteger(v.s)&&Number.isInteger(v.n)&&v.key===v.id+'-'+v.s+'-'+v.n)
   if(result.partial)message='Some listings could not refresh.'
   checked=Date.now()
  }catch{
   if(seq!==epoch)return
   checked=Date.now()-240000
   message='Unable to refresh. Check your connection and try again.'
  }finally{if(seq===epoch){loading=false;paint();if(section==='home')paintTrending()}}
 }
 function open(){
  if(box)return
  filter='all'
  const d=box=document.createElement('dialog')
  d.id='wp-inbox';d.setAttribute('aria-labelledby','wp-inbox-title')
  d.innerHTML='<div class="wp-inbox-top"><div><h2 id="wp-inbox-title">Notifications</h2><small class="wp-notice-info" role="status"></small></div><button type="button" class="plain wp-clear-all" hidden>Clear all</button><button type="button" class="plain wp-bell-close" aria-label="Close notifications">×</button></div>'+
   '<div class="wp-inbox-controls"><button data-view="all">All</button><button data-view="unread">Unread</button><button class="plain wp-read-all">Mark all as read</button></div>'+
   '<div class="wp-notices"></div><div class="wp-deleted" hidden><span role="status">Notification deleted</span><button type="button" class="plain">Undo</button></div><div class="wp-inbox-bottom"><button class="plain wp-manage">Alerts</button><button class="plain wp-reminders">Reminders</button><button class="plain wp-reload">Refresh</button></div>'
  d.querySelector('.wp-bell-close').onclick=()=>d.close()
  d.querySelector('.wp-manage').onclick=episodeAlerts.open
  d.querySelector('.wp-reminders').onclick=()=>openCatalog('reminders')
  d.querySelector('.wp-read-all').onclick=()=>mark(unread())
  d.querySelector('.wp-clear-all').onclick=()=>deleteNotices(active(),true)
  d.querySelector('.wp-reload').onclick=()=>refresh(true)
  d.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{filter=b.dataset.view;paint();d.querySelector('.wp-notices').scrollTop=0})
  d.onclose=()=>{clearTimeout(undoTimer);d.remove();box=null;bell.focus()}
  document.body.append(d)
  paint();d.showModal();refresh()
 }
 bell.innerHTML=wpIcon('bell')+'<span hidden aria-hidden="true"></span>'
 bell.onclick=open
 addEventListener('storage',e=>{
  if(e.key?.endsWith(storage)||e.key?.endsWith(deletedStorage)){
   seen=readSet(storage);dismissed=readSet(deletedStorage);paint()
  }else refresh()
 })
 addEventListener('online',()=>refresh(true))
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
 setInterval(()=>{if(!document.hidden)refresh()},60000)
 addEventListener('DOMContentLoaded',()=>refresh())
 return {open,restore,refresh,latest:()=>rows}
})()

document.addEventListener('load',e=>{if(e.target instanceof HTMLImageElement)e.target.dataset.ready='1'},true)
