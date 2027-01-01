'use strict';
let db,F,G,state,pending,stamp,device,online=false,sent=null,syncLabel='Sign in',screen='Discover',previous='Home',detail='',query='',goalSearch='',filters={},selected=new Set(),expanded=new Set(),confirmation='',actions=[],elements=[],y=0;
let localGuides=[]
let profileId='main',otherProfiles={},lastSync=0
function allProfiles(){return {...otherProfiles,...profiles.pack(state,profileId)}}
function activateProfile(id,all){
 profileId=profiles.valid(id)?id:'main'
 const data=profiles.split(all,profileId)
 state=data.current;otherProfiles=data.rest
}
function setup(data,saved,uuid){
 db=JSON.parse(data);db.films.push(...expansionFilms);datedReleases(db.films);F=Object.fromEntries(db.films.map(x=>[x.id,x]));G=Object.fromEntries(db.targets.map(x=>[x.canonical,x]));
 const d=JSON.parse(saved||'{}');activateProfile(d.profile,d.state||{});lastSync=d.lastSync||0;pending=d.pending||{};stamp=d.stamp||0;device=uuid;
 localGuides=Array.isArray(d.localGuides)?d.localGuides:[]
 searchHistory=d.searchHistory||{};held=d.held||{};remembered=true;owner=d.owner||"";guest=d.guest||null;linked=!!owner;if(linked)syncLabel='Connecting…'
 return linked
}
let remembered=true,held={},searchHistory={}
let linked=false,owner='',guest=null
function accountOwner(){return owner}
function leaveAccount(){
 activateProfile('main',guest||{});lastSync=0;guest=null;owner='';linked=false;pending={};online=false;syncLabel='Sign in';screen='Library';selected.clear();return true
}
function save(){
 if(owner&&!remembered){
  const backup={...held}
  if(dirty())backup[owner]=pending
  return JSON.stringify({state:guest||{},pending:{},stamp,held:backup,searchHistory})
 }
 return JSON.stringify({localGuides,state:allProfiles(),profile:profileId,lastSync,pending,stamp,linked,guest,owner,held,searchHistory})
}
function set(k,v){if(state[k]===v)return;stamp=Math.max(stamp+1,Date.now());state[k]=v;pending[profiles.wire(profileId,k)]=[stamp,device,v]}
function begin(){
 if(sent)return ''
 sent=online?{...pending}:{}
 return JSON.stringify(sent)
}
function finish(payload){
 const outgoing=sent;sent=null
 if(!payload){syncLabel='Retry sync';online=false;return false}
 try{
 const {remote,id,merge,remember}=JSON.parse(payload)
 if(!id||(owner&&owner!==id))throw Error()
 if(!remote||typeof remote!=='object'||Array.isArray(remote)||Object.values(remote).some(v=>!Array.isArray(v)||v.length!==3||!Number.isSafeInteger(v[0])))throw Error()
 if(!owner){
  owner=id;guest=allProfiles();activateProfile('main',{});pending=held[id]||{};delete held[id]
  for(const [k,v] of Object.entries(pending))state[k]=v[2]
  if(merge)for(const [k,v] of Object.entries(guest))if(!remote[k]&&!pending[k]){state[k]=v;pending[k]=[1,'import',v]}
 }
 for(const [k,v] of Object.entries(outgoing||{}))if(pending[k]===v&&remote[k]&&remote[k][0]>=v[0])delete pending[k]
 let change=false
 const all=allProfiles()
 for(const [k,v] of Object.entries(remote)){
  stamp=Math.max(stamp,v[0])
  if(pending[k]&&(pending[k][0]>v[0]||(pending[k][0]===v[0]&&pending[k][1]>v[1])))continue
  if(all[k]!==v[2])change=true
  all[k]=v[2]
 }
 activateProfile(profileId,all);lastSync=Date.now()
 remembered=remember!==false;online=true;linked=true;syncLabel='Synced'
 return change
 }catch(e){syncLabel='Retry sync';online=false;return false}
}
function connected(){return online}
function disconnected(label){sent=null;online=false;syncLabel=label}
function dirty(){return Object.keys(pending).length>0}
function target(){return G[state['p:target']]||db.targets[0]}
function skipKey(f,g=target()){return 's:'+g.canonical+':'+f.id}
function ep(f,n){return 'e:'+f.id+':'+n}
function count(f){let n=0;for(let i=1;i<=f.episodes;i++)if(state[ep(f,i)])n++;return n}
function watched(f){return f.episodes?count(f)===f.episodes:!!state['w:'+f.id]}
function skipped(f,g=target()){return !!state[skipKey(f,g)]&&!watched(f)}
function complete(f,yes){
 if(f.episodes){for(let i=1;i<=f.episodes;i++)set(ep(f,i),yes)}
 else set('w:'+f.id,yes)
 if(yes)for(let g of db.targets)if(state[skipKey(f,g)])set(skipKey(f,g),false)
}
function toggleEp(f,i){
 set(ep(f,i),!state[ep(f,i)])
 set('p:activity:'+f.id,Date.now())
 if(watched(f))complete(f,true)
}
function throughEpisode(id,value){
 const f=F[id],n=Number(value)-(f?.episodeOffset||0)
 if(!f?.episodes||f.upcoming||!Number.isInteger(n)||n<1||n>f.episodes)return false
 for(let i=1;i<=n;i++)set(ep(f,i),true)
 if(watched(f))complete(f,true)
 set('p:activity:'+id,Date.now())
 return true
}
function epLabel(f,i){if(f.episodeOffset!=null)return 'E'+(f.episodeOffset+i);if(f.id!=='legacy-x-men-the-animated-series-seasons-1-5')return 'E'+i;let s=1;for(let n of [13,13,19,17,14]){if(i<=n)return 'S'+s+' E'+i;s++;i-=n}}
const order=()=>state['p:order']||'timeline',phase=()=>state['p:group']!==false,path=()=>state['p:path']||'recommended',type=()=>state['p:type']||'all'
function rows(g=target(),full=false){
 const mode=order(),list=mode==='release'?g.releaseRows:g.rows
 return list.filter(r=>!F[r.id].upcoming).filter(r=>full||((path()==='completionist'||r.priority==='essential'||(path()==='recommended'&&r.priority==='useful'))&&(type()==='all'||F[r.id].kind===(type()==='movies'?'Movie':'Series')))).map(r=>({...F[r.id],...r})).sort((a,b)=>(phase()&&db.phases.indexOf(a.phase)-db.phases.indexOf(b.phase))||a[mode]-b[mode])
}
function go(to){screen=to;return 'top'}
function show(f){detail=f.id;previous=screen;expanded.clear();return go('Details')}
function clean(){filters={};query='';set('p:type','all')}
function choose(g){set('p:target',g.canonical);clean();goalSearch='';return go('Home')}
function norm(s){return s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g,'')}
function match(f){
 const status=watched(f)?'watched':skipped(f)?'skipped':'unwatched'
 return norm([f.title,f.fields,f.reason].join(' ')).includes(norm(query))&&Object.entries(filters).every(([k,v])=>!v||v===(k==='status'?status:f[k]))
}
function act(i){return actions[i]?.()||''}
let browseTerm='',browseCategory='All',browseLimit=12
function input(s){if(screen==='Library'){libraryTerm=s.trim().slice(0,120);libraryLimit=24}else if(screen==='Explore'){browseTerm=s.trim();browseLimit=12}else if(screen==='Movies')goalSearch=s;else query=s;return 'top'}
function add(k,t,x,yy,w,h,size,style,fn){
 let a=0;if(fn){actions.push(fn);a=actions.length-1}
 elements.push([k,String(t),x,yy,w,h,size,style,a])
}
const label=(s,x,yy,w,h,z=15,c='white')=>add('text',s,x,yy,w,h,z,c)
const button=(s,x,yy,w,h,fn,c='panel',z=14)=>add('button',s,x,yy,w,h,z,c,fn)
const image=(f,x,yy,w,h,fn)=>{
 add('image',f.artKey||f.id,x,yy,w,h,0,'',fn)
 const pct=viewing(f)?.pct||(f.episodes?100*count(f)/f.episodes:0)
 if(pct){
  add('bar','',x+7,yy+h-9,w-14,5,0,'panel')
  add('bar','',x+7,yy+h-9,(w-14)*pct/100,5,0,'lime')
 }
}
function line(s,fn,c='panel'){button(s,16,y,343,46,fn,c);y+=53}
function head(s){label(s,16,y,343,38,21);y+=44}
function para(s){if(!s)return;let h=22*(Math.ceil(s.length/35)+1);label(s,16,y,343,h,15,'mut');y+=h+4}
function segment(labels,values,value,fn){
 let w=(348/values.length)
 labels.forEach((s,i)=>button(s,16+w*i,y,w-5,39,()=>fn(values[i]),values[i]===value?'lime':'panel',12));y+=48
}
function link(s,url){if(url&&/^https:\/\//.test(url))line(s+'  ↗',()=>url,'link')}
function grid(list){
 list.forEach((f,i)=>{
 const x=16+117*(i%3),yy=y+Math.floor(i/3)*236
 image(f,x,yy,108,158,()=>show(f))
 if(!f.upcoming)button(watched(f)?'✓':'○',x+70,yy+4,34,34,()=>complete(f,!watched(f)),watched(f)?'lime':'panel',19)
 label(f.title,x,yy+160,108,39,13)
 label(f.upcoming?releaseLabel(f):screen!=='Collection'&&skipped(f)?'Skipped':viewing(f)?.text|| (f.episodes?count(f)+' / '+f.episodes+' episodes':f.year+' · '+f.duration),x,yy+201,108,20,11,'mut')
 })
 y+=236*Math.ceil(list.length/3)
}
function summary(plan){
 const active=plan.filter(f=>!skipped(f)),left=active.filter(f=>!watched(f)),finished=active.length-left.length
 const partial=f=>count(f)/(f.episodes||1),fraction=(finished+left.reduce((s,f)=>s+partial(f),0))/(active.length||1)
 const minutes=Math.round(left.reduce((s,f)=>s+(f.minutes||0)*(1-partial(f)),0))
 const unknown=left.filter(f=>!f.minutes).length
 y+=8;label('Your progress   '+Math.min(left.length?99:100,Math.round(fraction*100))+'%',16,y,343,25,17)
 label(finished+' of '+active.length+' finished  ·  ≈ '+Math.floor(minutes/60)+'h '+minutes%60+'m'+(unknown?' + '+unknown+' TBD':'')+' left',16,y+27,343,22,13,'mut')
 add('bar','',16,y+56,343,6,0,'panel');if(fraction)add('bar','',16,y+56,343*fraction,6,0,'lime')
 button('Already watched?',16,y+69,169,40,()=>{selected.clear();query='';return go('Quick')},'link')
 if(active.length<plan.length)button((plan.length-active.length)+' skipped · Review',190,y+69,169,40,()=>{clean();filters.status='skipped';return go('Watchlist')},'link')
 y+=123
}
function playable(f){
 return !f.upcoming&&/^tt\d+$/.test(f.im)&&(f.kind!=='Series'||f.episodes>0)
}
function position(f,i){
 if(f.episodes?state[ep(f,i+1)]:watched(f))return 0
 const n=state['p:resume:'+f.id+':'+(f.episodes?i+1:0)]
 return Number.isSafeInteger(n)&&n>0&&n<86400?n:0
}
function recordViewing(id,n){
 if(!Number.isInteger(n)||n<=0||n>120)return false
 const key='p:'+watchStats.key(id)
 set(key,Math.min(86400,(Number(state[key])||0)+n))
 return true
}
function savePosition(id,i,seconds,length,elapsed){
 const f=F[id]
 if(!f||!Number.isInteger(i)||i<0||i>=(f.episodes||1)||!Number.isSafeInteger(seconds)||seconds<0||seconds>=86400)return
 const n=f.episodes?i+1:0
 const k=id+':'+n
 recordViewing('path-'+id,elapsed)
 if(Number.isFinite(length)&&length>0&&length<86400)set('p:length:'+k,Math.ceil(length))
 if(Date.now()-(state['p:played:'+k]||0)>30000||!seconds)set('p:played:'+k,Date.now())
 set('p:resume:'+id+':'+n,seconds)
 if(n)set('p:last:'+id,seconds?n:0)
}
function firstVideo(f){
 const n=state['p:last:'+f.id]
 if(f.episodes&&n>0&&n<=f.episodes&&position(f,n-1))return n-1
 let i=0
 while(i<f.episodes&&state[ep(f,i+1)])i++
 return i<f.episodes?i:0
}
function formatClock(n){
 return (n>=3600?Math.floor(n/3600)+':':'')+String(Math.floor(n/60)%60).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
}
function playerButton(f){
 if(!playable(f))return
 const i=firstVideo(f),t=position(f,i)
 const label=(t?'Resume':'Watch Now')+(f.episodes?'  ·  '+epLabel(f,i+1):'')+(t?'  ·  '+formatClock(t):'')
 line('▶  '+label,()=> 'play:'+f.id,'lime')
}
function playback(id){
 const f=F[id]
 if(!f||!playable(f))return null
 const list=Array.from({length:f.episodes||1},(_,i)=>{
  const label=epLabel(f,i+1),pair=label.match(/^S(\d+) E(\d+)$/)
  const season=pair?.[1]||f.id.match(/-season-(\d+)$/)?.[1]||1
  return {seconds:position(f,i),path:f.episodes&&f.id.startsWith('lib-')?libraryEpisodePath(f,i+1):f.episodes?'tv/'+f.im+'/'+season+'/'+(pair?.[2]||i+1):'movie/'+f.im,label:[label,episodeTypes.path(f,i+1)].filter(Boolean).join(' · '),done:f.episodes?!!state[ep(f,i+1)]:watched(f)}
 })
 return JSON.stringify({slot:owner?profileId:null,delay:state["p:delay"],auto:state["p:auto"]===1,minutes:Math.round(f.minutes/list.length),title:f.title,series:!!f.episodes,list,start:firstVideo(f)})
}
function finishVideo(id,i){
 const f=F[id]
 if(!f||!Number.isInteger(i)||i<0||i>=(f.episodes||1))return
 if(f.episodes){if(!state[ep(f,i+1)])toggleEp(f,i+1)}
 else if(!watched(f))complete(f,true)
}
function details(f){
 line('‹  Back',()=>go(previous),'link')
 if(f.year!=='TBD'||f.id==='avengers-doomsday'){image(f,87,y,201,298);y+=312}
 if(artById[f.id])para(f.phase);head(f.title);para([f.year,viewing(f)?.text||(f.episodes&&!f.minutes?f.episodes+' episodes':f.duration),f.kind,f.genre,f.rating].filter(Boolean).join(' · '))
 if(f.episodes&&!f.upcoming)para(watchProgress.path(f,f.episodes,n=>!!state[ep(f,n)],k=>state['p:'+k]))
 if(f.upcoming)para('Upcoming · '+releaseLabel(f))
 playerButton(f)
 if(/^tt[0-9]{5,10}$/.test(f.im))line('TMDB  ·  Cast, trailers & more   ›',()=> 'catalog:'+(f.kind==='Series'?'tv':'movie')+':'+f.im,'link')
 if(!f.upcoming&&(f.id!==target().id||['Discover','Collection','Library','Stats'].includes(previous))){
 line(watched(f)?'Mark unwatched':f.episodes?'Mark all episodes watched':'Mark watched',()=>toggle(f),'panel')
 if(!['Discover','Collection','Library','Stats'].includes(previous)&&!watched(f))line(skipped(f)?'Restore to path':'Skip for this movie',()=>set(skipKey(f),!skipped(f)))
 if(f.episodes){
 head('Episodes · '+count(f)+' / '+f.episodes)
 add('bar','',16,y,343,6,0,'panel')
 if(count(f))add('bar','',16,y,343*count(f)/f.episodes,6,0,'lime')
 y+=16
 line('Mark watched through episode…',()=> 'through:'+f.id,'link')
 const tags=Array.from({length:f.episodes},(_,i)=>episodeTypes.path(f,i+1))
 if(tags.some(Boolean)){
  label('● F · Filler',16,y,165,26,14,'Filler')
  label('● R · Recap',190,y,165,26,14,'Recap')
  y+=34
 }
 for(let i=1;i<=f.episodes;i++){
  const tag=tags[i-1],done=state[ep(f,i)]
  button((done?'✓ ':'')+epLabel(f,i)+(tag?' '+tag[0]:''),16+87*((i-1)%4),y+45*Math.floor((i-1)/4),81,40,()=>toggleEp(f,i),tag||(done?'lime':'panel'),12)
 }
 y+=45*Math.ceil(f.episodes/4)
 }
 if(f.reason){line('Why watch this?',()=>reveal('why'));if(expanded.has('why'))para(f.reason+' '+f.confidence)}
 }
 if(f.trailer)line(f.preview?'▶  Preview':'▶  Trailer',()=> 'catalog:trailer:'+f.trailer)
 para(f.story);if(f.director)para('Directed by '+f.director);if(f.cast)para('Starring '+f.cast)
 const review=profiles.info(state).journal['path-'+f.id]
 const score=review?review.rating:2*(state['r:'+f.id]||0)
 line(score?'★ '+score+'/10 · Edit review':'Rate & review',()=> 'catalog:review:'+f.id,'link')
 if(f.kind==='Series')link('Episode data by TVmaze','https://www.tvmaze.com/')
 if(f.im)link('IMDb  '+(f.score||''),'https://www.imdb.com/title/'+f.im+'/')
 if(f.rt)link('Critics '+f.critics+'  ·  Audience '+f.audience,f.rt)
 if(f.credit){head('Credit scenes');para(f.credit+' '+f.note)}
 f.scenes.forEach((s,i)=>{line(s.when+(expanded.has(i)?' · Hide':' · Reveal spoilers'),()=>reveal(i));if(expanded.has(i))para(s.desc+(s.connect?'  → '+s.connect:''))})
 for(const url of f.sources)link(url.split('/')[2],url)
}
function toggle(f){complete(f,!watched(f))}
function reveal(k){if(expanded.has(k))expanded.delete(k);else expanded.add(k)}
function mainTabs(){return screen==='Inbox'||['Discover','Library','Explore','Stats','Collection'].includes(screen)||screen==='Details'&&['Discover','Library','Explore','Stats','Collection'].includes(previous)||screen==='Settings'&&['Discover','Library','Explore','Stats','Collection'].includes(settingsFrom)}
function mainNavigation(section=''){
 const items=[
  ['Discover','house',()=>go('Discover'),!section&&screen==='Discover'],
  ['Movies','film',()=> 'catalog:movie',section==='movie'],
  ['TV Shows','tv',()=> 'catalog:tv',section==='tv'],
  ['Anime','sparkles',()=> 'catalog:anime',section==='anime'],
  ['Downloads','arrow.down.circle',()=> 'downloads',section==='downloads'],
  ['Library','bookmark',()=>openLibrary(),section==='saved'||!section&&(screen==='Library'||screen==='Stats')],
  ['Schedule','calendar',()=> 'catalog:schedule',section==='schedule']
 ]
 const row={top:y,items:items.map(([title,symbol,fn,selected])=>[title,symbol,actions.push(fn)-1,!!selected])}
 y+=57
 return row
}
function render(section=''){
 y=10;actions=[null];elements=[]
 if(section&&!['movie','tv','anime','downloads','schedule'].includes(section))button('‹  Back',16,y,104,44,()=> 'backToApp','link',17)
 else label('WatchPath',16,y,120,44,21)
 button(online&&dirty()?'Saving…':syncLabel,137,y,79,44,()=> 'connect','link',13)
 const unread=unreadEpisodes().length
 button(unread+' unread notifications',224,y,44,44,openInbox,unread?'alertBellOn':'alertBellOff',20)
 button('Settings',282,y,77,42,()=>{if(screen!=='Settings')settingsFrom=screen;return go('Settings')},'panel',12);y+=55
 const navigation=section||mainTabs()?mainNavigation(section):null
 // The native host places its child directly beneath this same header.
 if(section)return [elements,y,section,true,navigation]
 const g=target(),plan=rows(),left=plan.filter(f=>!watched(f)&&!skipped(f))
 if(['Home','Watchlist','Progress'].includes(screen)){
 line('‹  My Library',()=>go('Library'),'link')
 label('ROAD TO',16,y,160,19,11,'green');y+=22
 button(F[g.id].title+'  ⌄',16,y,283,54,()=>go('Movies'),'panel',17)
 button('Info',305,y,54,54,()=>show(F[g.id]));y+=63
 segment(['Essentials','Recommended','Completionist'],['minimum','recommended','completionist'],path(),v=>{set('p:path',v);delete filters.priority})
 }
 if(screen==='Inbox'){inboxUI()}else if(['Discover','Library','Explore','Stats','Collection'].includes(screen)){libraryUI()}else if(screen==='Home'){
 const f=left[0]
 if(f){
 image(f,16,y,343,185,()=>show(f));y+=194
 label('UP NEXT   ·   '+f.phase+'   ·   '+(viewing(f)?.text||(f.episodes&&!f.minutes?f.episodes+' episodes':f.duration)),16,y,343,20,12,'green');y+=23
 label(f.title,16,y,343,54,21);y+=58
 let n=1;while(n<=f.episodes&&state[ep(f,n)])n++
 playerButton(f)
 button(f.episodes?'Mark '+epLabel(f,n)+' watched':'✓   Mark watched',16,y,208,45,()=>f.episodes?toggleEp(f,n):toggle(f),'panel',15)
 button('Details',232,y,127,45,()=>show(f));y+=51
 line('Skip for this movie',()=>set(skipKey(f),true),'link')
 }else head(plan.length?'All caught up':'No titles in this selection')
 summary(plan);head('Coming up');grid(left.slice(1,6));line('View watchlist',()=>go('Watchlist'))
 }else if(screen==='Movies'){
 line('‹  Cancel',()=>{goalSearch='';return go('Home')},'link');head('Choose a movie');line(goalSearch||'Search movies',()=> 'search')
 let group=''
 for(const o of db.targets.filter(o=>norm(o.label).includes(norm(goalSearch)))){
 if(group!==o.group){group=o.group;head(group)}
 line(o.label,()=>choose(o),o===g?'lime':'panel')
 }
 }else if(screen==='Details'){details(rows(g,true).find(x=>x.id===detail)||F[detail])}
 else if(screen==='Watchlist'){
 head('Watchlist');line(query||'Search titles',()=> 'search')
 segment(['All','Movies','Series'],['all','movies','series'],type(),v=>set('p:type',v))
 line((phase()?'Phase':'Strict')+' · '+(order()==='release'?'Release':'Timeline')+'    /    Filters',()=>go('Filters'))
 const visible=plan.filter(match)
 if(!visible.length){head('No matches');line('Clear filters',clean)}
 for(const k of phase()?[...new Set(visible.map(f=>f.phase))]:['Results']){
 const group=phase()?visible.filter(f=>f.phase===k):visible
 head(k+' · '+group.length)
 segment(['Mark watched','Clear checks'],[true,false],null,v=>{confirmation=()=>group.forEach(f=>complete(f,v));return 'confirm'})
 grid(group)
 }
 }else if(screen==='Progress'){
 summary(plan);recentPlays();head('Progress by target movie')
 for(const o of db.targets){const a=rows(o).filter(f=>!skipped(f,o));line(F[o.id].title+'   '+a.filter(watched).length+' / '+a.length,()=>choose(o))}
 }else if(screen==='Quick'){
 line('Mark selected ('+selected.size+')',()=>{for(const id of selected)complete(F[id],true);query='';return go('Home')},'lime')
 line(query||'Search titles',()=> 'search')
 for(const f of rows(g,true).filter(f=>!watched(f)&&norm(f.title).includes(norm(query))))line(f.title,()=>{if(selected.has(f.id))selected.delete(f.id);else selected.add(f.id)},selected.has(f.id)?'lime':'panel')
 }else{
 const filter=screen==='Filters'
 line(filter?'Show results':'Done',()=>go(filter?'Watchlist':settingsFrom),'lime')
 if(!filter){
  line('Profiles & backups',()=> 'catalog:profiles','link')
  head('Autoplay next episode')
  segment(['Off','On'],[0,1],state['p:auto']||0,v=>set('p:auto',v))
 }
 head('Watch order')
 segment(['Phase','Strict'],[true,false],phase(),v=>set('p:group',v))
 segment(['Timeline','Release'],['timeline','release'],order(),v=>set('p:order',v))
 if(filter){
 line('Clear filters',clean);head('Universe')
 segment(['All','MCU','Legacy'],['','core','legacy'],filters.scope||'',v=>{filters.scope=v})
 head('Priority');segment(['All','Essential','Useful','Completion'],['','essential','useful','completion'],filters.priority||'',v=>{filters.priority=v})
 head('Status');segment(['All','Unwatched','Watched','Skipped'],['','unwatched','watched','skipped'],filters.status||'',v=>{filters.status=v})
 head('Phase');for(let p of ['',...db.phases])line(p||'All phases',()=>{filters.phase=p},(filters.phase||'')===p?'lime':'panel')
 }else{
 head('Content');segment(['All','Movies','Series'],['all','movies','series'],type(),v=>set('p:type',v))
 if(owner){head('Account');line('Sign out',()=> 'logout');line(online?'Sync now':'Retry sync',()=> 'connect')}
 if(owner)para('Changes are saved on this iPhone while offline.')
 line('Reset all progress',()=>{confirmation=()=>{for(const k of Object.keys(state))if(/^[wes]:/.test(k)&&state[k])set(k,false)};return 'confirm'})
 }
 }
 return [elements,y+24,screen,!!navigation,navigation]
}
function confirmAction(){if(confirmation)confirmation();confirmation=null}
function tab(i){if(mainTabs())return i===2?openLibrary():go(['Discover','Explore'][i]);if(filters.status==='skipped'&&i!==1)delete filters.status;return go(['Home','Watchlist','Progress'][i])}

function playbackInfo(sec,length,minutes,count){
 if(!(sec>0&&sec<86400))return null
 const exact=length>sec&&length<86400
 const total=exact?length:Math.round(minutes*60/(count||1))
 if(!(total>sec))return {pct:0,text:Math.floor(sec/60)+'m played'}
 const m=Math.ceil((total-sec)/60)
 return {pct:Math.max(1,Math.min(99,Math.round(100*sec/total))),text:(exact?'':'≈ ')+(m>=60?Math.floor(m/60)+'h ':'')+(m%60?m%60+'m ':'')+'left'}
}
function viewing(f){
 const i=firstVideo(f),n=f.episodes?i+1:0
 const info=playbackInfo(position(f,i),state['p:length:'+f.id+':'+n],f.minutes,f.episodes)
 if(info&&n)info.text=epLabel(f,n)+' · '+info.text
 return info
}
function historyRows(){return libraryTools.history(catalogSaves(),db.films,k=>state['p:'+k],state)}
function recentPlays(){
 const rows=historyRows()
 head('Watch history')
 if(!rows.length)para('Movies and episodes you play will appear here.')
 else line('Manage history   ›',()=> 'catalog:history','link')
 for(const {date,title} of rows.slice(0,15)){
  label(title,16,y,343,38,15)
  label(new Date(date).toLocaleString(),16,y+38,343,21,12,'mut');y+=70
 }
}
function activeColor(){
 const key='p:avatar:'+profileId
 return parseInt((profiles.clean(key,state[key])?.color||libraryTools.colors[0]).slice(1),16)
}
let groupKey='marvel',groupFrom='Library',byTimeline=false,settingsFrom='Library'
function catalogSaves(){
 const out={}
 for(const [key,value] of Object.entries(state)){
  if(/^p:catalog:[mt][1-9]\d{0,9}(?:-\d{1,4}-\d{1,5})?$/.test(key)&&typeof value==='string'&&value.length<=3200&&value)out[key.slice(10)]=value
 }
 return out
}
function discoverUpdate(text,feed){return discovery.update(text,feed)}
function homeProfile(){
 const paths=db.films.filter(watched).map(f=>({id:(f.episodes?'t':'m')+f.im,title:f.title,
  at:state['p:activity:'+f.id]||state['p:played:'+f.id+':0']||0}))
 const {journal,dismissed}=profiles.info(state)
 return discovery.profile(catalogSaves(),paths,journal,dismissed)
}
function discoverMissing(){
 if(screen==='Stats')return watchStats.missing(catalogSaves())
 if(screen==='Library'&&libraryTab==='titles')return discovery.needed(libraryRows().slice(0,['added','title'].includes(librarySort)?libraryLimit:undefined),librarySort).join(',')
 if(screen==='Library'&&libraryTab==='paths')return ''
 const saved=catalogSaves(),keys=discovery.scanKeys(saved)
 if(keys)return 'scan:'+keys
 if(screen==='Discover'){
  const key=discovery.seedRequest(homeProfile())
  if(key)return key
 }
 return discovery.missing(saved).join(',')
}
function discoverChoice(id){
 const saved=catalogSaves()
 return discovery.bookmarks(saved).concat(discovery.picks(newestReleases(db.films)),discovery.catalog(saved)).find(x=>x.id===id)||discovery.card(id)
}
function remoteProgress(pct,x,y,w){
 if(!pct)return
 add('bar','',x,y,w,5,0,'panel')
 add('bar','',x,y,w*pct/100,5,0,'lime')
}
function discoverResume(entries,restore=false){
 if(!restore)head('Continue Watching')
 for(const r of entries){
  const f=r.f,open=()=>f?show(f):'catalog:pick:'+r.id
  if(f)image(f,16,y,56,82,open)
  else add('image',r.poster||'',16,y,56,82,0,'remote',open)
  if(!f)remoteProgress(r.pct,20,y+73,48)
  label(f?f.title:r.title,84,y,restore?190:225,36,15)
  if(restore)button('Restore',279,y,80,44,()=>set('p:'+r.hide,0),'link',14)
  else button('×',315,y,44,44,()=>set('p:'+r.hide,Math.max(Date.now(),r.at)),'removeResume',21)
  const action=f?viewing(f)?.text||(f.episodes?'Up next · '+epLabel(f,firstVideo(f)+1):'Resume'):(r.upNext?'Up next · ':'Resume · ')+r.sub
  button('▶  '+action,84,y+40,225,44,()=>f&&playable(f)?'play:'+f.id:open(),'panel',14)
  y+=94
 }
}
function discoverGrid(list){
 list.forEach((r,i)=>{
  const x=16+117*(i%3),yy=y+Math.floor(i/3)*218
  const open=()=>r.episode?'episode:'+r.id+':'+r.s+':'+r.n:r.f?show(r.f):'catalog:pick:'+r.id
  if(r.f)image(r.f,x,yy,108,148,open)
  else{
   add('image',r.poster||'',x,yy,108,148,0,'remote',open)
   elements[elements.length-1].push(r.title)
   remoteProgress(r.pct,x+5,yy+139,98)
  }
  label(r.f?r.f.title+recentLabel(r.f):r.title,x,yy+151,108,38,13)
  label((r.status?discovery.caption(r,librarySort)||libraryStatus.labels[r.status]:r.sub)||(r.f?r.date:(r.id[0]==='t'?'TV show':'Movie')+' · '+r.date.slice(0,4)),x,yy+190,108,18,12,'mut')
 })
 y+=218*Math.ceil(list.length/3)
}
let pathSection=''
function openPath(key,section=''){
 if(!franchises.some(g=>g.key===key))return false
 pathSection=['movie','tv','anime'].includes(section)?section:''
 groupKey=key;groupFrom=screen==='Collection'?groupFrom:screen
 go('Collection')
 return true
}
let cachedPaths
function pathDirectory(){
 if(cachedPaths)return cachedPaths
 const groups=franchises.map(g=>({key:g.key,name:g.name,anime:g.category==='Anime'||g.key==='pokemon'}))
 const titles=[]
 for(const f of db.films){
  if(!/^tt\d{5,10}$/.test(f.im))continue
  const keys=franchises.filter(g=>g.ids.includes(f.id)).map(g=>g.key)
  if(keys.length)titles.push([f.im,f.kind==='Series'?'tv':'movie',f.title,keys])
 }
 cachedPaths={groups,titles}
 return cachedPaths
}
let libraryTab='titles',libraryKind='all',libraryTerm='',libraryLimit=24,libraryList='',statusPicker=false,librarySort='added',sortPicker=false,showHidden=false
function openLibrary(tab='titles'){
 libraryTab=tab;libraryKind='all';libraryList='';statusPicker=false;sortPicker=false;showHidden=false;libraryTerm='';libraryLimit=24
 return go('Library')
}
function libraryAnime(text){return discovery.indexAnime(text)}
function libraryRows(){
 return discovery.sorted(discovery.bookmarks(catalogSaves(),libraryKind,libraryTerm,libraryList),librarySort)
}
function libraryTitles(){
 segment(['All','Movies','TV Shows','Anime'],['all','movie','tv','anime'],libraryKind,k=>{
  libraryKind=k;libraryLimit=24;return 'top'
 })
 button((libraryStatus.labels[libraryList]||'All statuses')+(statusPicker?'  ▴':'  ▾'),16,y,155,44,()=>{sortPicker=false;statusPicker=!statusPicker},'panel',14)
 button(discovery.sorts[librarySort]+(sortPicker?'  ▴':'  ▾'),179,y,180,44,()=>{statusPicker=false;sortPicker=!sortPicker},'panel',14)
 y+=51
 if(sortPicker)for(const [k,name] of Object.entries(discovery.sorts)){
  line(name,()=>{librarySort=k;sortPicker=false;libraryLimit=24;return 'top'},k===librarySort?'lime':'panel')
 }
 if(statusPicker){
  for(const [k,name] of Object.entries({'':'All statuses',...libraryStatus.labels})){
   line(name,()=>{libraryList=k;statusPicker=false;libraryLimit=24;return 'top'},k===libraryList?'lime':'panel')
  }
 }
 button(libraryTerm||'Search saved titles',16,y,libraryTerm?268:343,44,()=> 'search','panel')
 if(libraryTerm)button('Clear',288,y,71,44,()=>input(''),'link')
 y+=51
 const rows=libraryRows()
 if(!rows.length){
  if(libraryList){para('No titles match this status and filter.');return}
  if(libraryTerm){para('No saved titles match this search.');return}
  para('Use + Save on a title to see it here.')
  const kind=libraryKind==='all'?'movie':libraryKind
  line('Browse '+({movie:'Movies',tv:'TV Shows',anime:'Anime'})[kind]+'   ›',()=> 'catalog:'+kind,'lime')
  return
 }
 label(rows.length+(rows.length===1?' title':' titles'),16,y,343,26,13,'mut');y+=32
 discoverGrid(rows.slice(0,libraryLimit))
 if(rows.length>libraryLimit)line('Show more titles',()=>{libraryLimit+=24})
}
let statsYear=0
function watchDashboard(){
 const log={}
 for(const [k,v] of Object.entries(state))if(k.startsWith('p:time:'))log[k.slice(2)]=v
 const s=watchStats.report({saved:catalogSaves(),log,films:db.films,read:k=>state['p:'+k],
  seen:f=>Array.from({length:f.episodes||0},(_,i)=>i+1).filter(n=>state[ep(f,n)]),
  done:watched,size:f=>f.episodes,genre:f=>f.genre,year:statsYear})
 s.totals.forEach(([v,k],i)=>{
  const x=16+(i%3)*117,yy=y+Math.floor(i/3)*77
  label(v,x,yy,108,34,22,'green')
  label(k,x,yy+33,108,31,12,'mut')
 })
 y+=160
 if(s.equivalent)para(s.equivalent)
 function chart(title,rows){
  head(title)
  const max=Math.max(1,...rows.map(r=>r[1])),width=343/rows.length
  rows.forEach(([name,n],i)=>{
   const x=16+i*width,h=80*n/max
   add('bar','',x,y+94-h,width-7,Math.max(h,2),0,n?'lime':'panel')
   label(name,x,y+99,width-2,22,11,'mut')
   if(n)label(watchStats.clock(n),x,y+70-h,width-2,22,10)
  })
  y+=134
 }
 chart('Last 7 days',s.week)
 head('Year in review')
 const pos=s.years.indexOf(s.selected)
 if(pos<s.years.length-1)button('‹ Earlier',16,y,100,44,()=>{statsYear=s.years[pos+1]})
 label(s.selected,150,y,80,44,22,'green')
 if(pos>0)button('Later ›',259,y,100,44,()=>{statsYear=s.years[pos-1]})
 y+=51;para(s.review)
 chart('Monthly watch time',s.months)
 for(const [name,rows] of s.groups){
  head(name)
  if(!rows.length)para('No viewing data yet.')
  for(const [title,n] of rows){
   label(title,16,y,253,35,14)
   label(watchStats.clock(n),277,y,82,35,14,'mut')
   add('bar','',16,y+38,343,4,0,'panel')
   add('bar','',16,y+38,343*n/rows[0][1],4,0,'lime')
   y+=55
  }
 }
 para(s.note)
}

function libraryUI(){
 const {groups,mine,recent,soon,finished}=libraryModel(db.films,k=>state['p:'+k],watched,f=>f.episodes,count)
 const pathButton=()=>line('Open Marvel watch path  ›',()=>go('Home'),'lime')
 function shelf(g){
  const open=()=>{pathSection='';groupKey=g.key;groupFrom=screen;return go('Collection')}
  image(F[g.cover],16,y,84,124,open)
  button(g.name+'   ›',110,y,249,44,open,'panel',15)
  label(g.finished+' of '+g.list.length+' watched',114,y+45,244,25,13,'mut')
  add('bar','',114,y+70,240,4,0,'panel')
  if(g.finished)add('bar','',114,y+70,240*g.finished/g.list.length,4,0,'lime')
  button(g.following?'✓  In library':'+  Add to library',110,y+78,249,44,()=>set('p:follow:'+g.key,g.following?0:1),g.following?'link':'panel')
  y+=140
 }
 if(screen==='Collection'){
  const g=groups.find(g=>g.key===groupKey)
  line('‹  Back',()=>{
   go(groupFrom)
   const from=pathSection;pathSection=''
   return from?'catalog:'+from:'top'
  },'link')
  head(g.name);if(g.category==='Anime'||g.key==='pokemon')para('Episode numbers follow the series where shown. Providers may group seasons differently.')
  if(g.key==='dc')para('Timeline groups separate continuities. Release order mixes them by premiere date.')
  line(g.following?'Remove from library':'+ Add to library',()=>set('p:follow:'+g.key,g.following?0:1))
  if(g.key==='marvel')pathButton()
  segment(['Release','Timeline'],[false,true],byTimeline,v=>{byTimeline=v})
  grid(byTimeline?collectionTimeline(g):g.list)
 }else if(screen==='Explore'){
  head('Watch paths')
  line('Full catalog   ·   Movies, TV & anime   ›',()=> 'catalog','lime')
  line(browseTerm||'Search collections and titles',()=> 'search')
  if(browseTerm)line('Clear search',()=>input(''),'link')
  for(const names of [browseCategories.slice(0,3),browseCategories.slice(3)]){
   segment(names,names,browseCategory,v=>{browseCategory=v;browseLimit=12;return 'top'})
  }
  const matches=browseMatches(groups,browseCategory,browseTerm)
  para(matches.length?matches.length+' collections':'No matches. Try a different title or category.')
  matches.slice(0,browseLimit).forEach(shelf)
  if(matches.length>browseLimit)line('Show more collections',()=>{browseLimit+=12},'link')
 }else if(screen==='Stats'){
  head('Watch statistics')
  watchDashboard()
  recentPlays();head('By collection');mine.forEach(shelf)
 }else if(screen==='Discover'){
  const hide=state['p:showWatched']!==1
  label('Discover',16,y,99,42,21)
  button('Coming Soon',117,y,119,44,()=> 'catalog:soon','link',14)
  button((hide?'✓ ':'')+'Hide watched',239,y,120,44,()=>set('p:showWatched',hide?1:0),hide?'lime':'panel')
  y+=53
  button('Surprise me   ›',16,y,167,44,()=> 'catalog:surprise','link',15)
  button('Moods   ›',192,y,167,44,()=> 'catalog:moods','link',15)
  y+=53
  const entries=discovery.resume(recent,k=>state['p:'+k],catalogSaves())
  if(entries.length)discoverResume(entries.slice(0,3))
  if(entries.length>3)line('See all in My Library   ›',()=>openLibrary('resume'),'link')
  const latest=newestReleases(db.films),releases=latest.filter(({f})=>!hide||!watched(f))
  const {because,title,recommended,fresh,trends}=discovery.personalize(homeProfile(),hide,inboxItems,latest)
  if(fresh.length){head('Newly added episodes');discoverGrid(fresh)}
  if(recommended.length){head('Recommended for you');discoverGrid(recommended)}
  if(because.length){head('Because you watched');para(title);discoverGrid(because)}
  if(trends.length){head('Trending this week');discoverGrid(trends)}
  if(releases.length){head('New Releases');discoverGrid(releases)}
  head('Watch paths')
  line('Browse all watch paths   ›',()=>go('Explore'),'panel')
  link('Title data by TMDB','https://www.themoviedb.org/')
  label('This product uses the TMDB API but is not endorsed or certified by TMDB.',16,y,343,45,12,'mut');y+=48
  link('Episode data by TVmaze','https://www.tvmaze.com/')
 }else{
  label('My Library',16,y,138,44,21)
  button('My Progress',267,y,92,44,()=>go('Stats'),'link',12)
  y+=52
  const person=profiles.info(state).people[profileId]
  button((person?.photo?'     ':person?.icon||'🎬')+' '+(person?.name||'Main').slice(0,12)+' · Profiles',16,y,206,44,()=> 'catalog:profiles','panel',14)
  if(person?.photo)add('image',person.photo,22,y+6,32,32,0,'avatar')
  button('My ratings',230,y,129,44,()=> 'catalog:reviews','panel',14);y+=52
  line('My lists   ›',()=> 'catalog:lists','link')
  segment(['Saved titles','In progress','Watch paths'],['titles','resume','paths'],libraryTab,t=>{
   libraryTab=t;return 'top'
  })
  if(libraryTab==='titles'){libraryTitles();return}
  if(libraryTab==='resume'){
   const entries=discovery.resume(recent,k=>state['p:'+k],catalogSaves())
   const hidden=discovery.resume(recent,k=>state['p:'+k],catalogSaves(),undefined,true)
   if(hidden.length){
    line('Hidden from Continue Watching ('+hidden.length+') '+(showHidden?'▴':'▾'),()=>{showHidden=!showHidden},'link')
    if(showHidden)discoverResume(hidden,true)
   }
   if(entries.length)discoverResume(entries)
   else para('Movies and episodes you start will appear here.')
   return
  }
  head('Saved paths')
  if(mine.some(g=>g.key==='marvel'))pathButton()
  if(!mine.length)para('Save a watch path to find it here.')
  mine.forEach(shelf)
  line('Browse all watch paths  ›',()=>go('Explore'),'link')
  link('Episode data by TVmaze','https://www.tvmaze.com/')
  if(feedRevision)para('Checked '+new Date(feedRevision).toISOString().slice(0,10)+' UTC')
  head('Upcoming releases')
  if(!soon.length)para('No upcoming releases in your library.')
  for(const {f,when} of soon)line(f.title+'   ·   '+when,()=>show(f))
 }
}

function installAnimeLabels(text){return episodeTypes.install(text)?(screen==='Details'?2:1):0}
function updateCatalog(text){
 const rev=feedRevision
 const changed=applyReleases(db.films,text)
 if(changed)F=Object.fromEntries(db.films.map(x=>[x.id,x]))
 return changed?2:rev!==feedRevision?1:0
}
function refreshDates(){return datedReleases(db.films)}
function personalState(kind){
 const info=profiles.info(state,profileId)
 if(kind==='reviews')for(const f of db.films){
  const id='path-'+f.id
  if(!info.journal[id]&&state['r:'+f.id])info.journal[id]={title:f.title,rating:2*state['r:'+f.id],note:'',replays:0,seed:(f.episodes?'t':'m')+f.im}
 }
 info.connected=!!owner;info.pending=!!owner&&dirty();info.synced=lastSync
 if(kind==='profiles')info.backup=profiles.portable(state)
 if(kind==='history')info.history=historyRows()
 if(kind==='moods')info.hideWatched=state['p:showWatched']!==1
 if(kind==='surprise')info.choices=discovery.surprises(catalogSaves(),homeProfile())
 if(kind.startsWith('review:')){
  const f=F[kind.slice(7)]
  if(f)info.path={id:'path-'+f.id,title:f.title,rating:2*(state['r:'+f.id]||0),seed:(f.episodes?'t':'m')+f.im}
 }
 return info
}
function historyOwner(){return (owner||'guest')+(profileId==='main'?'':':'+profileId)}
// Media stays on this device. Only checkpoints enter the existing sync outbox.
function travelOwner(){return profileId==='main'?(owner||'guest'):''}
function travelItem(path,title,film,index){
 const scope=travelOwner()
 if(!scope||typeof path!=='string'||typeof title!=='string')return null
 const match=/^(?:movie\/((?:tt)?[1-9]\d{0,9}|tt0\d{4,9})|tv\/((?:tt)?[1-9]\d{0,9}|tt0\d{4,9})\/([1-9]\d{0,3})\/([1-9]\d{0,4}))$/.exec(path)
 if(!match)return null
 const s=+match[3]||0,n=+match[4]||0
 if(film){
  if(!F[film]||!Number.isInteger(index))return null
  const data=JSON.parse(playback(film))
  if(!data||data.list[index]?.path!==path)return null
  return {scope,path,film,index,title:data.title,label:s?'S'+s+' E'+n:'Movie'}
 }
 if((match[1]||match[2]).startsWith('tt'))return null
 const key=watchProgress.key(s?'t'+match[2]:'m'+match[1],s,n)
 return {scope,path,key,title:title.split(' · Episode ')[0].trim().slice(0,100),label:s?'S'+s+' E'+n:'Movie'}
}
function travelPosition(item){
 if(!item.scope||travelOwner()!==item.scope)return null
 if(item.film){
  const f=F[item.film]
  if(!f)return null
  const k=item.film+':'+(f.episodes?item.index+1:0)
  return {seconds:position(f,item.index),duration:state['p:length:'+k]||0}
 }
 const [id,s,n]=item.key.split('-')
 const p=watchProgress.get(watchProgress.parse(catalogSaves()),id,+s,+n)
 return {seconds:p&&!p.done?p.seconds:0,duration:p?.duration||0}
}
function travelSave(item,seconds,duration,ended){
 if(!item.scope||travelOwner()!==item.scope||!Number.isSafeInteger(seconds)||seconds<0||
    !Number.isSafeInteger(duration)||duration<=0||duration>=86400||seconds>duration)return false
 if(ended)seconds=0
 if(item.film){
  if(!F[item.film])return false
  savePosition(item.film,item.index,seconds,duration,0)
  if(ended)finishVideo(item.film,item.index)
  return true
 }
 const old=watchProgress.parse(catalogSaves()).get(item.key)
 return catalogWrite(item.key,JSON.stringify({...old,timed:true,title:item.title.slice(0,80),
  seconds,done:!!ended,at:Math.max(Date.now(),(old?.at||0)+1),duration}))
}
function catalogState(kind){
 const saved=catalogSaves()
 let selected=null
 if(kind.startsWith('pick:')){
  const id=kind.slice(5),item=discoverChoice(id)
  if(item)selected={row:[id,item.original||item.title],title:item.title,anime:item.kind==='anime',target:discovery.catalog(saved).find(r=>r.id===id)?.target}
  kind=id.startsWith('t')?'tv':'movie'
 }
 const directory=['profiles','history','reviews','soon','lists','surprise','moods','reminders'].includes(kind)||kind.startsWith('review:')?null:pathDirectory()
 const paths=scheduledPaths(db.films,k=>state['p:'+k],f=>f.im)
 const offline=selected?watchExtras.offline(selected.row[0],saved,localGuides):''
 return JSON.stringify({kind,offline,personal:personalState(kind),saved,paths,directory,selected,recents:searchHistory[historyOwner()]||[],player:true,countdown:state["p:delay"],autoplay:state['p:auto']===1,animeLabels:episodeTypes.data,animeFeed:episodeTypes.feed})
}
function catalogWrite(id,value){
 if(id==='offline-guide'){
  const list=watchExtras.put(localGuides,value)
  if(!list)return false
  localGuides=list;return true
 }
 if(id==='switch'&&profiles.valid(value)&&profiles.info(state).people[value]){
  activateProfile(value,allProfiles());openLibrary();selected.clear();inboxItems=[];query='';return true
 }
 if(id==='reset-title'){
  for(const [k,v] of Object.entries(libraryTools.reset(state,value)))set(k,v)
  return true
 }
 if(id==='restore'){
  try{
   const data=profiles.portable(JSON.parse(value)),existing=profiles.portable(state)
   for(const [k,v] of Object.entries(data))if(!(k in existing))set(k,v)
   return true
  }catch{return false}
 }
 if(profiles.clean(id,value)){set(id,value);return true}
 if(id==='delay'&&[3,5,10,15,30].includes(+value)){set('p:delay',+value);return true}
 if(/^elapsed-[mt][1-9]\d{0,9}$/.test(id))return recordViewing(id.slice(8),Number(value))
 if(id==='recent'){
  try{
   const list=JSON.parse(value)
   if(!Array.isArray(list)||list.length>8||!list.every(v=>typeof v==='string'&&v.length<=120))return false
   searchHistory[historyOwner()]=list
   return true
  }catch{return false}
 }
 if(/^[mt][1-9]\d{0,9}-\d{1,4}-\d{1,5}$/.test(id)){
  if(typeof value!=='string'||value.length>1200)return false
  try{
   const p=JSON.parse(value)
   if(!(Number.isSafeInteger(p.seconds)&&p.seconds>=0&&p.seconds<86400&&typeof p.done==='boolean'&&Number.isSafeInteger(p.at)&&p.at>0))return false
  }catch{return false}
  set('p:catalog:'+id,value);return true
 }
 if(!/^[mt][1-9]\d{0,9}$/.test(id)||typeof value!=='string'||value.length>3200)return false
 if(value){
  try{const r=JSON.parse(value);if(typeof r.title!=='string'||r.title.length>500||![1,2].includes(r.state))return false}catch{return false}
 }
 set('p:catalog:'+id,value);return true
}
let alertText='Off'
function alertSummary(){return alertText}
function alertStatus(value){alertText=value}
function alertLibrary(zone){
 const paths=scheduledPaths(db.films,k=>state['p:'+k],f=>f.im),saved=catalogSaves()
 const tv=Object.keys(saved).filter(id=>/^t[1-9]\d{0,8}$/.test(id)).sort()
 return JSON.stringify({action:'plan',...profiles.alerts(saved,profiles.clean('p:reminders',state['p:reminders'])||{}),zone,paths:paths.sort(),tv})
}

// Reading a release notice leaves the watched and playback keys untouched.
let inboxUnread=false,inboxItems=[],inboxMessage='Checking for new episodes…',inboxFrom='Library'
function openInbox(){
 if(screen!=='Inbox'){inboxFrom=screen;inboxUnread=false}
 screen='Inbox'
 return 'inbox'
}
function inboxRequest(){
 const {tv,paths}=JSON.parse(alertLibrary('UTC'))
 return JSON.stringify({action:'inbox',tv,paths,zone:'UTC'})
}
function updateInbox(json,reset){
 if(reset)inboxItems=[]
 if(!json){inboxMessage='Checking for new episodes…';return}
 try{
  const result=JSON.parse(json)
  if(!Array.isArray(result.items))throw Error()
  inboxItems=result.items.filter(v=>/^t[1-9]\d{0,8}$/.test(v.id)&&v.key===v.id+'-'+v.s+'-'+v.n&&
   Number.isInteger(v.s)&&v.s>0&&Number.isInteger(v.n)&&v.n>0&&typeof v.title==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v.day))
  inboxMessage=result.partial?'Some listings could not refresh.':''
 }catch{inboxMessage='Unable to refresh. Check your connection.'}
}
function inboxEpisodes(){
 const reminders=watchExtras.reminders(catalogSaves(),profiles.clean('p:reminders',state['p:reminders']))
 const time=v=>v.time?new Date(v.time).getTime():Date.parse(v.day)
 return [...inboxItems,...reminders].filter(v=>state['p:dismiss:'+v.key]!==true).sort((a,b)=>time(b)-time(a))
}
function unreadEpisodes(){return inboxEpisodes().filter(v=>!state['p:notice:'+v.key])}
function deleteNotice(key){
 if(screen!=='Inbox'||!inboxEpisodes().some(v=>v.key===key))return false
 set('p:dismiss:'+key,true)
 return true
}
function clearNotices(){
 if(screen!=='Inbox')return []
 const keys=inboxEpisodes().map(v=>v.key)
 for(const key of keys)set('p:dismiss:'+key,true)
 return keys
}
function undoNoticeDeletion(keys,account){
 if(owner!==account||screen!=='Inbox')return false
 let changed=false
 for(const key of Array.isArray(keys)?keys:[keys]){
  if(state['p:dismiss:'+key]!==true)continue
  set('p:dismiss:'+key,false)
  changed=true
 }
 return changed
}
function markNotice(key,read){
 if(typeof read==='boolean'&&inboxEpisodes().some(v=>v.key===key))set('p:notice:'+key,read)
}
function inboxUI(){
 button('‹  Back',16,y,73,42,()=>go(inboxFrom),'link')
 button('Alert settings',114,y,139,42,()=> 'alerts','link')
 button('Refresh',265,y,94,42,()=> 'inboxRefresh','panel')
 y+=52
 const all=inboxEpisodes(),unread=unreadEpisodes(),visible=inboxUnread?unread:all
 line('Reminders   ›',()=> 'catalog:reminders','link')
 label('Notifications',16,y,222,44,21)
 if(all.length)button('Clear all',247,y,112,44,()=> 'clearNotices','clearAll',14)
 y+=44
 label(unread.length+' unread  ·  Last 30 days',16,y,343,24,14,'mut')
 y+=33
 button('All',16,y,65,44,()=>{inboxUnread=false},inboxUnread?'panel':'lime',14)
 button('Unread',89,y,96,44,()=>{inboxUnread=true},inboxUnread?'lime':'panel',14)
 if(unread.length)button('Mark all as read',207,y,152,44,()=>{for(const v of unreadEpisodes())set('p:notice:'+v.key,true)},'link',14)
 y+=54
 if(inboxMessage)para(inboxMessage)
 if(!visible.length&&!inboxMessage)para(inboxUnread&&all.length?'You’re all caught up. Choose All to see episodes you’ve read.':'New episodes from saved shows, anime and followed paths will appear here.')
 let previous=''
 for(const v of visible){
  const when=v.time?new Date(v.time):new Date(v.day+'T12:00:00')
  const date=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][when.getMonth()]+' '+when.getDate()+', '+when.getFullYear()
  if(previous!==date){label(date,16,y,343,35,14,'mut');y+=37;previous=date}
  const read=!!state['p:notice:'+v.key]
  const code=v.watchlist?'Watchlist':'S'+v.s+' E'+v.n
  button(v.title+'\n'+(v.watchlist?v.name:code)+(v.name&&!v.watchlist?'  ·  '+v.name:''),16,y,285,76,()=>{
   markNotice(v.key,true)
   return v.watchlist?'catalog:pick:'+v.id:'episode:'+v.id+':'+v.s+':'+v.n
  },read?'noticeRead':'noticeNew',15)
  elements[elements.length-1].push(v.key)
  button((read?'Mark as unread':'Mark as read')+' · '+v.title+' '+code,309,y+13,50,50,()=>markNotice(v.key,!read),read?'markUnread':'markRead',19)
  y+=85
 }
}
