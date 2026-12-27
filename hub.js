for(const f of expansionFilms){
 items.push(f)
 if(f.episodes)totals[f.id]=f.episodes
 posters[f.id]=f.poster
 detailsById[f.id]={story:f.story,genre:f.phase}
 guide[f.id]={im:[f.im,''],rows:[],sources:[],status:''}
}
let browseTerm='',browseCategory='All'
section='home';let collectionBack='home',collectionOrder='release'
function hub(to){
 if(franchises.some(g=>g.key===to)&&['home','explore','stats'].includes(section))collectionBack=section
 section=to
 if(to==='planner')page=0
 draw();scrollTo(0,0)
}
function followGroup(key,n){
 const k='follow:'+key
 deviceStore.setItem('wp:'+k,String(n))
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
 if(b?.textContent.includes('Resume'))b.click()
}
function showHub(){
 const active=section!=='planner'
 $('planner').hidden=active;$('library').hidden=!active
 if(!active){
  document.querySelector('nav').insertAdjacentHTML('afterbegin','<button onclick="hub(\'home\')">‹ Library</button>')
  return
 }
 const {groups,mine,soon,finished,recent}=libraryModel(items,k=>deviceStore.getItem('wp:'+k),x=>watched.has(x.id),x=>totals[x.id])
 const group=groups.find(g=>g.key===section)
 const nav=[['home','Home','home'],['explore','Explore','list'],['stats','My Progress','chart']]
 document.querySelector('nav').innerHTML=nav.map(([k,name,i])=>`<button class="${section===k?'on':''}" onclick="hub('${k}')">${icon(i)}${name}</button>`).join('')
 const pin=g=>`<button class="pin" aria-pressed="${g.following}" aria-label="${g.following?'Remove':'Add'} ${g.name} ${g.following?'from':'to'} library" onclick="followGroup('${g.key}',${+!g.following})">${g.following?'✓ In library':'+ Add'}</button>`
 const tiles=list=>'<div class="shelves">'+list.map(g=>`<div class="shelf"><button class="browse" onclick="hub('${g.key}')"><img loading="lazy" alt="" src="${posterURL(g.cover)}" referrerpolicy="no-referrer" onerror="this.hidden=true"><b>${g.name}</b><small>${g.finished} of ${g.list.length} watched</small><div class="track"><div style="width:${100*g.finished/g.list.length}%"></div></div></button>${pin(g)}</div>`).join('')+'</div>'
 const path='<button class="primary" onclick="hub(\'planner\')">Open Marvel watch path →</button>'
 const releases='<h2>Upcoming releases</h2>'+ (soon.map(({f,when})=>`<button class="line plain spread" onclick="why('${f.id}')"><b>${displayTitle(f.title)}</b><span class="green">${when}</span></button>`).join('')||'<p class="mut">No upcoming releases in your library.</p>')
 let html=''
 if(group){
  const list=collectionOrder==='release'?group.list:collectionTimeline(group)
  html=`<button class="plain green" onclick="hub('${collectionBack}')">‹ Back</button><div class="row spread"><h2>${group.name}</h2>${pin(group)}</div>${group.key==='marvel'?path:''}<div class="row spread section"><b>${group.finished} of ${list.length} watched</b><select aria-label="Collection order" onchange="collectionOrder=this.value;draw()"><option value="release">Release</option><option value="timeline" ${collectionOrder==='timeline'?'selected':''}>Timeline</option></select></div>${group.key==='dc'?'<p class="mut">Timeline groups separate continuities. Release order mixes them by premiere date.</p>':''}${group.category==='Anime'||group.key==='pokemon'?'<p class="mut">Episode numbers follow the series where shown. Providers may group seasons differently.</p>':''}${cards(list)}`
 }else if(section==='stats'){
  html=`<h2>My Progress</h2><div class="numbers"><b>${finished} titles watched</b><b>${recent.length} resumable</b><b>${mine.length} collections</b></div><h2>Watch history</h2>${recentPlays()}<h2>By collection</h2>${tiles(mine)}`
 }else if(section==='explore'){
  html=`<h2>Explore collections</h2><div class="row" style="flex-wrap:wrap;gap:10px;margin-bottom:16px"><input type="search" id="exploreQuery" placeholder="Search collections and titles" aria-label="Search collections and titles" style="flex:1;min-width:180px"><select id="exploreCategory" aria-label="Category">${browseCategories.map(k=>'<option>'+k+'</option>').join('')}</select></div><div id="exploreResults"></div>`
 }else{
  if(recent.length)html+='<h2>Continue Watching</h2><div class="shelves">'+recent.slice(0,6).map(x=>`<button class="browse playcard" onclick="resumeFromHome('${x.id}')"><img alt="" src="${posterURL(x.id)}"><b>${displayTitle(x.title)}</b><small>▶ ${viewing(x)?.text||'Resume'}</small>${posterMeter(x)}</button>`).join('')+'</div>'
  if(mine.some(g=>g.key==='marvel'))html+=`<div class="route"><div><div class="cap green">Marvel · Your watch path</div><h2>${displayTitle(currentTarget)}</h2>${path}</div><div class="covers">${['iron-man','avengers-endgame','thor-ragnarok'].map(id=>'<img alt="" src="'+posterURL(id)+'">').join('')}</div></div>`
  html+='<div class="row spread"><h2>My Library</h2><button class="plain green" onclick="hub(\'explore\')">Explore all →</button></div>'+(mine.length?tiles(mine):'<p>Add a collection from Explore to get started.</p>')
  const more=groups.filter(g=>!g.following).slice(0,4)
  if(more.length)html+='<h2>Explore</h2>'+tiles(more)
  html+=releases
 }
 $('library').innerHTML=html
 if(section==='explore'){
  const q=$('exploreQuery'),category=$('exploreCategory')
  q.value=browseTerm;category.value=browseCategory
  const refresh=()=>{
   browseTerm=q.value;browseCategory=category.value
   const matches=browseMatches(groups,browseCategory,browseTerm)
   $('exploreResults').innerHTML='<p class="mut" role="status">'+(matches.length?matches.length+' collections':'No matches. Try a different title or category.')+'</p>'+tiles(matches)
  }
  q.oninput=category.onchange=refresh
  refresh()
 }
}
