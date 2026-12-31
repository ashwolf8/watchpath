// TV shell. Account access and title checks are shared with the mobile and web players.
import {editors} from '../catalog/personal.mjs?v=3505'
import {metadata,picture,runtime} from '../catalog/metadata.mjs?v=3490'
import {makePlayer,episodeQueue,episodePlan,playableDate,playableEpisode} from '../catalog/playback.mjs?v=3512'
import {tvControls} from './transport.mjs?v=3513'
import {tvMemory,picksFor} from './personalize.mjs?v=3513'
import {fresh,active as filtered,filteredPage,countries,genres,label as filterLabel} from './filters.mjs?v=3502'
import {seriesId} from '../catalog/series.mjs?v=3502'
import {mergeRows,lookupRepair,withRepairs} from '../catalog/repairs.mjs?v=3503'
const db=Object.create(null)
const tv=document.querySelector('#tv'),header=tv.querySelector('header'),content=tv.querySelector('#content'),overlay=tv.querySelector('#dialog')
const paths={play:'M6 3v18l15-9z',plus:'M12 4v16M4 12h16',check:'M4 12l5 5L20 6',info:'M12 11v6M12 7h.01M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',right:'M9 5l7 7-7 7',star:'M12 1l3.2 7 7.7.8-5.7 5.3L18.8 22 12 18l-6.8 4 1.6-7.9L1 8.8 8.8 8z',bell:'M18.5 8a6.5 6.5 0 0 0-13 0c0 6-2.5 7-2.5 9h18c0-2-2.5-3-2.5-9M10 20q2 3 4 0',search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0m-2 6 6 6',back:'M20 12H4m7-7-7 7 7 7'}
function icon(name,size=26){return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="'+(['star','play'].includes(name)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.95" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[name]+'"/></svg>'}
function esc(v){return String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')}
function image(id,kind='backdrop',size='w500'){
 const art=picture(db[id][kind]||db[id].poster,size)
 return art?'<img alt="" referrerpolicy="no-referrer" src="'+esc(art)+'">':''
}
function btn(action,label,cls='',aria=''){return '<button class="'+cls+'" data-do="'+action+'" '+(aria?'aria-label="'+esc(aria)+'"':'')+'>'+label+'</button>'}
const logo='<div class="brand"><svg viewBox="0 0 36 36" width="42" height="42" fill="#c1fa65"><path d="M3 4Q3 1 6 3L29 16Q33 18 29 20L6 33Q3 35 3 32L3 24L14 18L3 12Z"/><path fill="#0c0e12" d="M3 9L19 18L3 27Z"/><path d="M1 13L10 18L1 23Z"/></svg>WatchPath</div>'
const pages=['Discover','Movies','TV Shows','Anime','My Library','Schedule']
const family=document.querySelector('#family')
Object.assign(paths,{lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 15v2',edit:'M4 15L16 3l5 5L9 20l-6 1zM13 6l5 5',shield:'M12 2l9 4v6c0 5-5 8-9 10-4-2-9-5-9-10V6z M8 12l3 3 5-6',ban:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0M5 5l14 14',del:'M9 5h13v14H9l-7-7zM13 9l6 6m0-6-6 6'})
function avatar(i){
 const colors=[['#9983ff','#4f42ad'],['#ffb46c','#cb4a5e'],['#86e9d8','#168478'],['#f69abd','#733ab6'],['#8fbeff','#3244b8'],['#ffe87f','#ed823b']][i%6]
 const art=[
 '<path d="M24 162Q27 113 79 110Q134 110 137 162" fill="#e0e5fc"/><rect x="20" y="65" width="120" height="36" rx="11" fill="#abaee5"/><circle cx="80" cy="81" r="53" fill="#d5dbfb"/><ellipse cx="80" cy="75" rx="51" ry="48" fill="#fff"/><rect x="37" y="47" width="86" height="64" rx="31" fill="#201d53"/><path d="M49 72 Q54 56 76 56" stroke="#6867ae" fill="none" stroke-width="6" stroke-linecap="round"/><path d="M66 77v11m28-11v11" stroke="#bafa68" stroke-width="7" stroke-linecap="round"/><path fill="#747cb6" d="M61 144h38v16H61z"/><path d="M71 152h4" stroke="#bbff85" stroke-width="4"/>',
 '<path d="M35 166Q36 112 80 112T125 166" fill="#252238"/><path d="M29 80L27 32Q28 23 57 47Q80 40 103 47Q132 23 133 32L131 80C153 155 7 155 29 80" fill="#252238"/><path d="M35 44l1 20 13-12m76-8-1 20-13-12" fill="#f88a81"/><ellipse cx="58" cy="85" rx="13" ry="15" fill="#ffce63"/><ellipse cx="102" cy="85" rx="13" ry="15" fill="#ffce63"/><path d="M60 80v11m40-11v11" stroke="#292538" stroke-width="8" stroke-linecap="round"/><path fill="#fda585" d="M74 99h12l-6 6z"/><path d="M71 107q5 6 9-2 4 8 9 2" stroke="#fff" stroke-width="2" fill="none"/><path fill="#fd7f45" d="M43 125q40 14 74 0l-2 14q-34 14-70 0z"/>',
 '<path d="M26 168Q31 110 80 111T134 168" fill="#8bcb58"/><circle cx="53" cy="64" r="25" fill="#bdf17c"/><circle cx="107" cy="64" r="25" fill="#bdf17c"/><ellipse cx="80" cy="93" rx="60" ry="41" fill="#bdf17c"/><circle cx="53" cy="65" r="16" fill="#fff"/><circle cx="107" cy="65" r="16" fill="#fff"/><path d="M55 63v6m50-6v6" stroke="#223139" stroke-width="14" stroke-linecap="round"/><path d="M59 100q21 23 42 0" stroke="#234042" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M37 94h8m70 0h8" stroke="#ff9787" stroke-width="9" stroke-linecap="round"/><ellipse cx="80" cy="165" rx="34" ry="24" fill="#edffa1"/>'
 ][i%3]
 const key='g'+i
 return '<span class="avatar"><svg viewBox="0 0 160 160" style="border-radius:50%"><defs><linearGradient id="'+key+'" x2="0" y2="1"><stop stop-color="'+colors[0]+'"/><stop offset="1" stop-color="'+colors[1]+'"/></linearGradient></defs><rect width="160" height="160" fill="url(#'+key+')"/><path fill="#ffffffbb" d="M30 20l2 7 6 2-6 2-2 7-2-7-6-2 6-2zM127 22l1 4 5 1-5 1-1 5-1-5-5-1 5-1zM138 108l2 6 5 1-5 1-2 6-2-6-5-1 5-1z"/>'+art+'</svg></span>'
}

const valid=id=>/^[mt][1-9]\d{0,8}$/.test(id)
const parse=value=>{try{return JSON.parse(value)||{}}catch{return {}}}
const unique=ids=>[...new Set(ids)].filter(valid)
const frow=body=>'<div data-row>'+body+'</div>'
const wrap=body=>'<div class="centered">'+body+'</div>'
const err=r=>({wrong:'Incorrect PIN. Try again.',cooldown:'Too many attempts. Try again in 15 minutes.',missing:'Sync the profile before opening it.',signin:'Sign in again to continue.',blocked:'This title is unavailable on your profile.'}[r?.status]||'Could not verify your account. Check your connection.')
let owner='',slot='',screen='',people={},remote={},pending={},rules={},state={},stamp=0,chain=Promise.resolve()
let selected,rows=[],previous=[],backFamily,dialogFocus,turn=0,pinEntry='',challenge
let slide=0,page=0,category=0,detail='',range=0,episodeOffset=0,episodes=[],focus=1,total=0
let historyRows=new Map(),marks=new Map(),released={},browseAt=1
const memory=()=>tvMemory(owner+':'+slot)
let saved={},current={},resume=[],library=new Set(),titles=[],trend=[],heroes=[],anime=[],noticeIDs=[],airings={}
const client=crypto.randomUUID()
const viewer=value=>cloud.tools(value,owner).catch(()=>({status:'offline'}))
function select(el){
 if(!el)el=rows[0]?.[0]
 if(!el)return
 selected?.classList.remove('sel');selected=el;el.classList.add('sel');el.focus({preventScroll:true})
 if(el.closest('.people'))el.closest('.people').scrollLeft=Math.max(0,el.offsetLeft-650)
 if(screen||overlay.childElementCount)return
 const r=selected.closest('.strip')
 if(r){let x=Math.max(0,selected.offsetLeft+selected.offsetWidth-1448);r.style.transform='translateX(-'+x+'px)'}
 let y=0
 if(!header.contains(el)){
  let it=el;while(it&&it!==content){y+=it.offsetTop;it=it.offsetParent}
  if(el.closest('.numbers')){
   content.querySelector('.numbers .cursor')?.classList.remove('cursor')
   el.classList.add('cursor')
   browseAt=Number(el.dataset.do.split(':')[2])
   preview(browseAt)
   const blocks=[...content.querySelectorAll('.numbers')],idx=blocks.indexOf(el.closest('.numbers'))
   episodeOffset=Math.max(0,idx<episodeOffset?idx:idx>episodeOffset+2?idx-2:episodeOffset)
   content.querySelector('.episode-scroll').style.transform='translateY(-'+episodeOffset*81+'px)'
   y=0
  }
  else if(y+el.offsetHeight<899)y=0
  else y=Math.max(0,y-255)
 }
 tv.classList.toggle('scrolled',y>0)
 content.style.top=-y+'px'
}
function resize(){
 // Android WebView can include the overflowing 1600×900 stage in innerWidth.
 const root=document.documentElement
 const scale=Math.min(root.clientWidth/tv.offsetWidth,root.clientHeight/tv.offsetHeight)
 if(scale>0)tv.style.transform='translate(-50%,-50%) scale('+scale+')'
}
function buttons(root){return [...root.querySelectorAll('[data-row]')].map(row=>[...row.querySelectorAll('button,input')]).filter(r=>r.length)}
function position(){return rows.map((r,i)=>[i,r.indexOf(selected)]).find(a=>a[1]!==-1)||[1,0]}
function close(){overlay.innerHTML='';rows=buttons(tv);select(dialogFocus);dialogFocus=null
 if(!detail&&facets[page]?.dirty)render(position())
}
function dialog(title,body){
 if(!overlay.childElementCount)dialogFocus=selected
 overlay.innerHTML='<div class="panel" role="dialog"><h2>'+esc(title)+'</h2>'+body+'<div class="actions" data-row>'+btn('close',icon('back',22)+'Back','primary')+'</div></div>'
 rows=buttons(overlay);select(rows[0][0])
}

function scene(name,html,back=null,target=''){
 ++turn;backFamily=back;screen=name
 header.innerHTML=content.innerHTML=overlay.innerHTML='';header.removeAttribute('data-row')
 family.innerHTML=logo+html
 rows=buttons(family)
 select([...family.querySelectorAll('button')].find(b=>b.dataset.do===target)||rows[0]?.[0])
}
function loading(text,back){scene('loading',wrap('<h1>'+esc(text)+'</h1>'+frow(btn('back','Cancel','fbtn'))),back)}
function fail(text,retry){scene('error',wrap('<h1>WatchPath</h1><p class="lead">'+esc(text)+'</p><div class="actions" data-row style="margin-top:42px">'+btn('back','Try again','primary')+btn('logout','Sign out')+'</div>'),retry)}
function login(message=''){
 owner=slot='';remote={};pending={};state={};saved={};people={};previous=[]
 scene('login',wrap('<h1>Sign in to WatchPath</h1><p class="lead">Use the same account as your phone and website.</p><div class="login">'+frow('<input type="email" maxlength="255" autocomplete="username" placeholder="Email address" aria-label="Email address">')+frow('<input type="password" autocomplete="current-password" placeholder="Password" aria-label="Password">')+frow(btn('login','Sign in','pill primary'))+'<p role="status" class="error">'+esc(message)+'</p></div><p class="lead">New here? Create an account at getwatchpath.com/account.html</p>')+'<div class="note">Use your email and password. For a social login, set a password on the website first.</div>')
}
async function submit(){
 const [email,password]=family.querySelectorAll('input'),label=family.querySelector('.error'),b=family.querySelector('button')
 if(b.disabled)return
 if(!email.value.trim()||!password.value||!email.reportValidity()){label.textContent='Enter your email and password.';return}
 b.disabled=true;label.textContent='Connecting…'
 try{await cloud.login(email.value.trim(),password.value,false,true);await boot()}
 catch{password.value='';b.disabled=false;label.textContent='Sign-in failed. Check your email, password and network.';select(password)}
}
function values(slot){
 return profiles.split(Object.fromEntries(Object.entries(remote).map(([k,v])=>[k,v[2]])),slot).current
}
function sync(){
 const id=owner
 const task=chain.catch(()=>{}).then(async()=>{
  if(id!==owner||!id)throw Error('Account changed')
  const delta={...pending}
  const response=await cloud.exchange(delta,id)
  if(owner!==id)throw Error('Account changed')
  for(const [key,value] of Object.entries(delta))if(pending[key]===value)delete pending[key]
  remote={...response,...pending}
  people=profiles.info(values('main')).people
 })
 chain=task
 return task
}
function put(key,value){
 const k=profiles.wire(slot||'main',key)
 stamp=Math.max(stamp+1,Date.now(),Number(remote[k]?.[0]||0)+1)
 pending[k]=remote[k]=[stamp,client,value]
 return sync()
}
async function boot(){
 if(!cloud.owner())return login()
 owner=cloud.owner()
 loading('Connecting…',logout)
 const n=turn
 try{await sync();if(n===turn)await chooser()}catch(e){
  if(n!==turn)return
  if([400,401,403].includes(e.status))return logout()
  fail('Unable to load your profiles.',boot)
 }
}
function logout(){cloud.logout();sessionStorage.removeItem('wp:family:unlock');login()}
async function chooser(){
 const old=slot;slot='';detail='';previous=[];challenge=null
 loading('Loading profiles…',logout)
 const n=turn
 if(old)await viewer({op:'family-leave',slot:old})
 sessionStorage.removeItem('wp:family:unlock')
 if(n!==turn)return
 try{await sync()}catch{return fail('Unable to refresh your account.',boot)}
 if(n!==turn)return
 const ids=Object.keys(people),cards=await Promise.all(ids.map(async (id,i)=>{
  const p=people[id],r=await viewer({op:'family-info',slot:id})
  if(r.status==='ok')rules[id]=r
  const label=id==='main'?'Owner':({teen:'Up to PG-13',older:'Up to TV-14',family:'Family',only:'Approved only',all:'All titles'}[r.mode]||'Check connection')
  return btn('person:'+id,'<div class="face">'+(p.photo?'<img class="avatar" alt="" src="'+esc(p.photo)+'">':avatar(i))+(r.locked?'<span class="flock">'+icon('lock',22)+'</span>':'')+'</div><strong>'+esc(p.name)+'</strong><small>'+label+'</small>','person')
 }))
 if(n!==turn)return
 scene('choose',wrap('<h1>Who’s watching?</h1><p class="lead">Choose your profile to pick up where you left off.</p><div class="people" data-row>'+cards.join('')+'</div><div class="footer" data-row>'+btn('manage',icon('edit',24)+'Manage profiles','fbtn')+btn('logout','Sign out','fbtn')+'</div>'),null,'person:'+old)
}
function pin(id,message='',size){
 const digits=(size??rules[id]?.pinDigits)===4?4:6
 pinEntry='';challenge={id,digits}
 let html=''
 const keys=['1','2','3','4','5','6','7','8','9','back','0','del']
 for(let i=0;i<12;i+=3)html+='<div class="keys" data-row>'+keys.slice(i,i+3).map(k=>btn('digit:'+k,k==='del'||k==='back'?icon(k):k,'',k==='del'?'Delete digit':k)).join('')+'</div>'
 scene('pin','<div class="centered pin">'+avatar(Object.keys(people).indexOf(id))+'<h1>Unlock '+esc(people[id].name)+'</h1><p class="lead">Enter the '+digits+'-digit profile PIN</p><div class="dots">'+'<b></b>'.repeat(digits)+'</div><div id="error">'+esc(message)+'</div>'+html+'</div>',chooser)
}
function digit(v){
 if(v==='back')return chooser()
 if(v==='del')pinEntry=pinEntry.slice(0,-1)
 else if(/^\d$/.test(v))pinEntry+=v
 family.querySelectorAll('.dots b').forEach((b,i)=>b.classList.toggle('filled',i<pinEntry.length))
 if(pinEntry.length===challenge.digits)unlock(challenge.id,pinEntry)
}
async function unlock(id,code=''){
 loading('Checking access…',chooser)
 const n=turn,r=await viewer({op:'family-enter',slot:id,pin:code})
 pinEntry=''
 if(n!==turn)return
 if(['required','wrong'].includes(r.status))return pin(id,r.status==='wrong'?err(r):'',r.pinDigits)
 if(r.status!=='ok')return fail(err(r),chooser)
 slot=id
 return loadHome()
}

function manage(){
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n}
 const button=(label,click,cls)=>{const b=el('button',label,cls);b.onclick=click;return b}
 const send=async msg=>{
  if(msg.action==='private'){
   const r=await viewer(msg.value);window.watchReply(msg.id,r)
  }
 }
 // Native selects consume remote arrows. Keep a single source of truth
 // in the shared editor and expose the choices as focusable TV buttons.
 function choiceField(label,select){
  const group=el('div',null,'tv-picks')
  group.setAttribute('role','group');group.setAttribute('aria-label',label)
  group.append(el('strong',label))
  const options=[...select.options]
  const buttons=options.map(option=>{
   const b=button(option.text,()=>{
    if(option.disabled)return
    select.value=option.value
    select.dispatchEvent(new Event('change'))
   })
   b.setAttribute('aria-label',option.text)
   group.append(b);return b
  })
  const paint=()=>buttons.forEach((b,i)=>{
   b.hidden=options[i].disabled
   b.setAttribute('aria-pressed',String(options[i].selected))
  })
  select.addEventListener('change',paint)
  select.addEventListener('refresh',paint)
  paint()
  return group
 }
 const tools=editors({el,btn:button,send,personal:{...profiles.info(values('main')),connected:true,choiceField}})
 const cards=Object.entries(people).map(([id,p],i)=>btn('edit:'+id,'<div class="face">'+avatar(i)+'</div><strong>'+esc(p.name)+'</strong>','person')).join('')
 scene('manage',wrap('<h1>Manage profiles</h1><p class="lead">Select a viewer. Saving changes requires the owner PIN.</p><div class="people" data-row>'+cards+'</div><div data-row class="footer">'+btn('add','Add profile','fbtn')+btn('back','Done','fbtn')+'</div>'),chooser)
 editProfile=id=>tools.familyEditor(id)
}
let editProfile
function add(){
 scene('name',wrap('<h1>Add profile</h1><div class="namebox">'+frow('<input aria-label="Profile name" maxlength="24" placeholder="Profile name">')+'<div data-row class="actions">'+btn('create','Create','primary')+btn('back','Cancel')+'</div></div>'),manage)
}
async function create(){
 const name=family.querySelector('input').value.trim()
 if(!name)return
 const id=crypto.randomUUID().replaceAll('-','').slice(0,12)
 loading('Adding profile…',chooser)
 const n=turn
 try{
  await put('p:avatar:'+id,JSON.stringify({name,icon:profiles.avatars[Object.keys(people).length%profiles.avatars.length]}))
  if(n===turn){manage();editProfile(id)}
 }catch{if(n===turn)fail('Could not save this profile.',chooser)}
}
function details(item){
 if(!item?.title||!valid(item.id))return
 const prior=db[item.id]
 db[item.id]={...prior,...item,date:item.date||prior?.date||'',plot:item.overview||prior?.plot||'',rating:Number(item.rating)||0,genres:item.genres||prior?.genres||[],backdrop:item.backdrop||prior?.backdrop}
}
async function populate(ids){
 const missing=unique(ids).filter(id=>!db[id]?.poster)
 for(let i=0;i<missing.length;i+=6){
  const part=missing.slice(i,i+6)
  const r=await metadata('cards',{ids:part.join(',')},'en').catch(()=>null)
  for(const item of r?.items||[])details(item)
 }
}
async function filter(ids,rule,id){
 const candidates=unique(ids).filter(k=>!rule.blocked.includes(k))
 if(rule.mode==='all')return candidates
 if(rule.mode==='only')return candidates.filter(k=>rule.approved.includes(k))
 const out=[]
 for(let i=0;i<candidates.length;i+=10){
  if(id!==slot)return []
  const r=await viewer({op:'family-list',slot:id,ids:candidates.slice(i,i+10)})
  if(r.status!=='ok')throw Error('Access unavailable')
  out.push(...r.ids)
 }
 return out
}
function refreshState(){
 state=values(slot)
 saved=Object.fromEntries(Object.entries(state).filter(([k,v])=>k.startsWith('p:catalog:')&&v).map(([k,v])=>[k.slice(10),v]))
 marks=watchProgress.parse(saved)
 historyRows=watchProgress.summaries(marks)
 current={}
 for(const x of discovery.catalog(saved)){
  if(!valid(x.id))continue
  const [s,n]=[x.target.s,x.target.n]
  const mark=parse(saved[x.id+'-'+s+'-'+n])
  const partial=mark.seconds>0&&mark.duration>mark.seconds&&mark.duration<86400
  const time=partial?runtime(Math.ceil((mark.duration-mark.seconds)/60))+' left':x.upNext?'Up next':'Resume'
  const progress=partial?Math.max(1,Math.min(99,Math.round(100*mark.seconds/mark.duration))):0
  current[x.id]=[x.sub||'Movie',progress,time,x.target]
  if(!db[x.id])details({id:x.id,title:x.title,poster:x.poster})
 }
}
function isAnime(item){return item?.genreIds?.includes(16)&&(item.origin?.includes('JP')||item.language==='ja')}
let visible=new Set(),rule,fix,partRows=[],movieList=[],showList=[],animeList=[]
const player=makePlayer(({id,value})=>{
 if(!slot)return
 if(valid(id.split('-')[0]))saved[id]=value
 else if(id!=='delay')return
 put(id==='delay'?'p:delay':'p:catalog:'+id,id==='delay'?Number(value):value).catch(()=>{})
},()=>subtitleMode,(...args)=>tvControls(...args,{modes,get:()=>subtitleMode,set:setSubtitle},()=>rule,memory()))
async function loadHome(){
 loading('Loading WatchPath…',chooser)
 const turnId=turn,id=slot
 try{
  await sync()
  if(turn!==turnId)return
  const info=await viewer({op:'family-info',slot:id})
  if(turn!==turnId)return
  if(info.status!=='ok')throw Error()
  rule=info
  refreshState()
  const bookmarks=Object.keys(saved).filter(k=>valid(k)&&parse(saved[k]).state)
  for(const k of bookmarks)if(!db[k])details({...parse(saved[k]),id:k})
  const requests=info.mode==='only'?[]:await Promise.all([
   metadata('trending',{kind:'movie',page:1},'en'),metadata('trending',{kind:'tv',page:1},'en'),
   metadata('filter',{kind:'tv',genre:16,country:'JP',page:1},'en')
  ].map(p=>p.catch(()=>({items:[]}))))
  const [movies=[],shows=[],series=[]]=requests.map(r=>r.items.map(item=>{details(item);return item.id}))
  const picks=movies.flatMap((x,i)=>[x,shows[i]]).concat(shows)
  const suggestions=info.mode==='family'?['m1184918','t82728','m862','t60572','m10681','m354912','m150540','m2062','m277834']:[]
  const candidates=unique([...Object.keys(current),...bookmarks,...(info.mode==='only'?info.approved:[]),...suggestions,...picks.slice(0,24),...series.slice(0,12)])
  const ids=await filter(candidates,info,id)
  if(turnId!==turn)return
  await populate(ids.filter(k=>!db[k]?.title||!db[k]?.poster))
  if(turnId!==turn)return
  visible=new Set(ids.filter(k=>db[k]?.title))
  titles=[...visible];library=new Set(bookmarks.filter(k=>visible.has(k)))
  resume=Object.keys(current).filter(k=>visible.has(k))
  trend=unique([...suggestions,...picks,...titles]).filter(k=>visible.has(k))
  anime=unique([...series,...titles.filter(k=>isAnime(db[k]))]).filter(k=>visible.has(k))
  heroes=trend.filter(k=>db[k].backdrop&&playableDate(db[k].date)).slice(0,5)
  if(!heroes.length)heroes=trend.slice(0,5)
  if(heroes.length){
   const item=await metadata('detail',{id:heroes[0]},'en').catch(()=>null)
   if(turnId!==turn)return
   if(item)details(item)
  }
  movieList=titles.filter(k=>k[0]==='m');showList=titles.filter(k=>k[0]==='t'&&!anime.includes(k));animeList=anime.slice()
  airings={};noticeIDs=[];released={}
  resetBrowse()
  pagesLoaded=[0,1,1,1];slide=page=category=range=0;previous=[];detail=''
  render()
  schedule(id,info)
 }catch{if(turn===turnId)fail('Unable to load this profile. Check your connection.',chooser)}
}
async function schedule(id,policy){
 const today=new Date().toISOString().slice(0,10),cutoff=new Date(Date.now()-7*86400000).toISOString().slice(0,10)
 const ids=unique([...resume,...library]).filter(k=>k[0]==='t')
 for(let i=0;i<ids.length;i+=4){
  await Promise.all(ids.slice(i,i+4).map(async key=>{
   const r=await metadata('schedule',{id:key},'en').catch(()=>null)
   if(id!==slot||policy!==rule||!r)return
   if(r.next?.[2]>=today)airings[key]=r.next
   if(r.last?.[2]>=cutoff&&r.last[2]<=today&&r.last[3]>0&&r.last[0]>0){
    released[key]=r.last
    noticeIDs.push(key)
   }
  }))
  if(id!==slot||policy!==rule)return
 }
 noticeIDs.sort((a,b)=>released[b][2].localeCompare(released[a][2]))
 const freshShelf=content.querySelector('#recent')
 if(freshShelf&&!screen&&!detail&&page===0){
  freshShelf.innerHTML=newEpisodes()
  if(!overlay.childElementCount){rows=buttons(tv);select(selected)}
 }
 const count=header.querySelector('.badge')
 if(count){count.textContent=noticeIDs.length;count.hidden=!noticeIDs.length}
 if(page===5&&!detail&&!screen&&!overlay.childElementCount)render(position())
}
const sub=id=>[db[id].date.slice(0,4),anime.includes(id)?'Anime':id[0]==='t'?'TV show':'Movie'].filter(Boolean).join(' · ')
function facts(id){
 const d=db[id]
 const list=[d.rating?'<b class="score">'+icon('star',20)+d.rating.toFixed(1)+'</b>':'',d.date.slice(0,4),id[0]==='m'?runtime(d.runtime):anime.includes(id)?'Anime':'TV series',...d.genres.slice(0,2).map(esc)]
 return '<div class="line">'+list.filter(Boolean).join('<i></i>')+'</div>'
}

function back(id){return '<div class="backdrop">'+image(id,'backdrop','w1280')+'</div>'}
function saveButton(id){return btn('save:'+id,icon(library.has(id)?'check':'plus',29),'square',library.has(id)?'Remove from library':'Add to library')}
function actions(id,full=false){
 const x=current[id]
 const title=x?(x[2]==='Up next'?'Play next':'Resume')+(x[3].s?' · S'+x[3].s+' E'+x[3].n:''):'Watch now'
return '<div class="actions" data-row>'+btn('play:'+id,icon('play',24)+title,'primary')+(full&&id.startsWith('t')&&total?btn('seasons','Seasons'):'')+(full?btn('back',icon('back',23)+'Back'):btn('open:'+id,icon('info',25)+'More info'))+saveButton(id)+(full?btn('captions','Subtitles'+(subtitleMode?' · Arabic':'')):'')+'</div>'}
function card(id,wide){let d=db[id],x=current[id];return btn((wide&&x?'play:':'open:')+id,'<div class="thumb">'+(wide?image(id):image(id,'poster','w342'))+(wide&&x?'<span class="quick">'+icon('play',20)+'</span><em>'+esc(x[2])+'</em>'+(x[1]?'<div class="track"><div style="width:'+x[1]+'%"></div></div>':''):'')+'</div><strong>'+esc(d.title)+'</strong><small>'+esc(wide&&x?x[0]:sub(id))+'</small>','card'+(wide?'':' portrait'))}
function shelf(name,ids,wide=false,misc=''){if(!ids.length)return '';return '<section class="shelf"><div class="spread"><h2>'+name+'</h2>'+misc+'</div><div class="strip" data-row>'+ids.map(id=>card(id,wide)).join('')+'</div></section>'}
function newEpisodes(){
 const ids=noticeIDs.filter(id=>{
  const [n,,,s]=released[id]
  return visible.has(id)&&!watchProgress.get(marks,id,s,n)?.done
 })
 if(!ids.length)return ''
 return '<section class="shelf"><div class="spread"><h2>New episodes this week</h2></div><div class="strip" data-row>'+ids.map(id=>{
  const [n,title,,s]=released[id]
  return btn('new:'+id,'<div class="thumb">'+image(id)+'<em>S'+s+' E'+n+'</em></div><strong>'+esc(db[id].title)+'</strong><small>'+esc(title||'Episode '+n)+'</small>','card')
 }).join('')+'</div></section>'
}
function home(){
 if(!heroes.length)return '<main class="top"><h1>No picks yet</h1><p>Try search or ask the owner to approve titles for this profile.</p><div data-row class="actions" style="margin-top:30px">'+btn('search',icon('search')+'Search','primary')+btn('profile','Switch profile')+'</div></main>'
 const picks=picksFor(titles.filter(k=>visible.has(k)),db,historyRows,library,playableDate)
 let id=heroes[slide],d=db[id]
 return back(id)+'<main><section class="hero">'+('<h1>'+esc(d.title)+'</h1>')+facts(id)+'<p class="overview">'+esc(d.plot)+'</p>'+actions(id)+'<div class="steps">'+heroes.map((v,i)=>btn('slide:'+i,'',slide===i?'active':'',db[v].title)).join('')+'</div></section>'+shelf('Continue Watching',resume,true,'<small>OK to play</small>')+'<div id="recent">'+newEpisodes()+'</div>'+shelf('Picked for you',picks)+shelf('Trending this week',trend.filter(k=>!picks.includes(k)))+shelf('Anime picks',anime)+'</main>'
}

function grid(ids){let s='';for(let i=0;i<ids.length;i+=6)s+='<div class="tiles" data-row style="margin-bottom:30px">'+ids.slice(i,i+6).map(id=>card(id,false)).join('')+'</div>';return s||'<p class="muted">Nothing here yet. Use + on a title to save it.</p>'}
let facets=[],subtitleMode=''
const subtitleKey=()=>'wp:tv:subs:'+owner+':'+slot
const modes=[['','Player default'],['ara','Arabic · Built-in only'],['ara-os','Arabic + OpenSubtitles']]
function resetBrowse(){
 facets=[null,...[1,2,3].map(()=>fresh())]
 subtitleMode=''
 try{subtitleMode=localStorage.getItem(subtitleKey())||''}catch{}
}
function setSubtitle(value){
 subtitleMode=value
 memory().setCaptions(value?'ar':'')
 try{localStorage.setItem(subtitleKey(),value)}catch{}
}
function captions(){
 dialog('Subtitles','<p>Choose a preference for this profile on this TV. Arabic tracks vary by episode and server. OpenSubtitles can fill in missing Arabic tracks, but timing may vary.</p>'+
  modes.map(([key,name])=>frow(btn('subs:'+key,(key===subtitleMode?icon('check'):'')+name,'choice'+(key===subtitleMode?' chosen':'')))).join(''))
 select(overlay.querySelector('.chosen'))
}
function filterBar(f){
 const choice=(key,text,options)=>btn('pick:'+key,(f[key]?esc(filterLabel(options,f[key])):text)+icon('right',19),f[key]?'on':'')
 return '<div class="pills facets" data-row>'+
  (page===3?'':choice('country','Country',countries))+choice('genre','Genre',genres(page))+
  btn('term',icon('search',21)+'<span dir="auto">'+esc(f.term||'Search titles')+'</span>',f.term?'on':'')+
  (f.country==='TR'?btn('turkish',(f.turkish?icon('check',21):'')+'Turkish originals only',f.turkish?'on':''):'')+
  (filtered(f)?btn('reset','Clear all'):'')+'</div>'
}
function picker(key,num){
 const options=key==='country'?countries:genres(page),current=facets[page][key]
 const size=20,start=num===undefined?Math.floor(options.findIndex(([id])=>id===current)/size):Number(num)
 const choices=options.slice(start*size,(start+1)*size),count=Math.ceil(options.length/size)
 let html=''
 for(let i=0;i<choices.length;i+=4){
  html+='<div data-row class="options">'+choices.slice(i,i+4).map(([id,name])=>
   btn('set:'+key+':'+id,(current===id?icon('check',21):'')+esc(name),current===id?'chosen':'')).join('')+'</div>'
 }
 if(count>1)html+='<div class="actions" data-row>'+
  (start?btn('pick:'+key+':'+(start-1),icon('back',22)+'Previous'):'')+
  (start<count-1?btn('pick:'+key+':'+(start+1),'Next'+icon('right',22)):'')+'</div>'
 dialog((key==='country'?'Country':'Genre')+(count>1?' · '+(start+1)+' of '+count:''),html)
 overlay.querySelector('.panel').classList.add('picker')
 select(overlay.querySelector('.chosen'))
}
function termDialog(){
 const f=facets[page]
 dialog('Search '+pages[page],frow('<input id="term" dir="auto" type="search" maxlength="120" placeholder="Enter a title" aria-label="Search titles" value="'+esc(f.term)+'">')+
  '<div class="actions" data-row>'+btn('apply',icon('search',24)+'Show results')+(f.term?btn('clearTerm','Clear title'):'')+'</div>')
}
function refine(change){
 if(overlay.childElementCount)close()
 const [row,col]=position()
 const f={...facets[page],...change,ids:[],next:1,pages:1,busy:false,error:false}
 facets[page]=f
 if(filtered(f))return fetchMatches([1,row===1?col:(page===3?1:2)])
 render([1,0])
}
async function fetchMatches(at){
 const tab=page,f=facets[tab],id=slot,policy=rule
 if(f.busy||f.next>f.pages)return
 f.busy=true;f.error=false
 render(at)
 const stale=()=>id!==slot||facets[tab]!==f||policy!==rule
 try{
  const result=await filteredPage(tab,f,f.next,metadata,policy.mode==='only'?policy.approved:null)
  if(stale())return
  const allowed=await filter(result.items.map(x=>x.id),policy,id)
  if(stale())return
  for(const item of result.items){
   if(!allowed.includes(item.id))continue
   details(item);visible.add(item.id)
   if(isAnime(item)&&!anime.includes(item.id))anime.push(item.id)
   if(!f.ids.includes(item.id))f.ids.push(item.id)
  }
  f.pages=result.pages;f.next++
 }catch{f.error=true}
 f.busy=false
 if(stale()||screen||detail||page!==tab)return
 if(overlay.childElementCount)f.dirty=true
 else {
  const at=position()
  render(at)
  if(at[0]>1&&header.contains(selected))select(rows.at(-1)[0])
 }
}
function results(f){
 const more=f.next<=f.pages
 const message=f.error?'Couldn’t load results. Try again.':f.busy?'Finding titles…':f.ids.length?'':more?
  'No matches on this page. Try the next page.':'No matches for this profile. Try changing a filter.'
 return (f.ids.length?grid(f.ids):'')+(message?'<p role="status" class="muted">'+message+'</p>':'')+
  (more&&(!f.busy||f.ids.length||f.next>1)?'<div class="actions next-page" data-row>'+btn('matches',f.error?'Retry':f.busy?'Loading…':f.ids.length?'Load more':'Next page')+'</div>':'')
}
function browse(){
 if(page!==4){
  const f=facets[page]
  f.dirty=false
  const list=[null,movieList,showList,animeList][page]
  const body=filtered(f)?results(f):grid(list)+(rule.mode!=='only'?'<div data-row class="actions">'+btn('more','Load more')+'</div>':'')
  return '<main class="top"><h1>'+pages[page]+'</h1>'+filterBar(f)+body+'</main>'
 }
 const list=category===1?resume:[...library]
 const filters=['All','Watching','Plan to Watch','Movies','TV Shows','Anime']
 const ids=list.filter(id=>[true,!!current[id],!current[id],id[0]==='m',id[0]==='t'&&!anime.includes(id),anime.includes(id)][category])
 return '<main class="top"><h1>'+pages[page]+'</h1><div class="pills" data-row>'+filters.map((x,i)=>btn('filter:'+i,x,category===i?'on':'')).join('')+'</div>'+grid(ids)+'</main>'
}

function calendar(){
 const list=Object.keys(airings).sort((a,b)=>airings[a][2].localeCompare(airings[b][2]))
 return '<main class="top"><h1>Schedule</h1>'+(list.length?list.map(id=>{
  const [episode,,day,s]=airings[id]
  return frow(btn('open:'+id,image(id)+esc(db[id].title)+' · S'+s+' E'+episode+' · '+day,'choice'))
 }).join(''):'<p>No upcoming dates yet. Saved shows appear here when a date is confirmed.</p>')+'</main>'
}
function seasons(start){
 const parts=episodePlan(db[detail].seasons||[]).parts
 const current=parts.findIndex(p=>browseAt>p.before&&browseAt<=p.before+p.count)
 const first=start===undefined?Math.floor(Math.max(0,current)/16)*16:Number(start)
 let html=''
 for(let i=first;i<Math.min(first+16,parts.length);i+=4){
  html+='<div data-row class="options">'+parts.slice(i,i+4).map((p,j)=>
   btn('season:'+(p.before+1),'Season '+p.s+' · '+p.count+' ep',i+j===current?'chosen':'')).join('')+'</div>'
 }
 if(parts.length>16)html+='<div data-row class="actions">'+(first?btn('seasons:'+(first-16),'Previous'):'')+
  (parts.length>first+16?btn('seasons:'+(first+16),'Next'):'')+'</div>'
 dialog('Choose a season',html)
 overlay.querySelector('.panel').classList.add('picker')
 const chosen=overlay.querySelector('.chosen')
 if(chosen)select(chosen)
}
function preview(number){
 const panel=content.querySelector('.ep-preview')
 if(!panel)return
 const ep=episodes.find(r=>r.number===number)
 if(!ep){panel.textContent='Episode '+number+' · Details unavailable';return}
 const still=picture(ep.still||db[detail].backdrop,'w500')
 const state=player.watched(detail,ep.s,ep.n)?'Watched':playableEpisode(ep)?player.label(detail,ep.s,ep.n):'Upcoming'
 const meta=['S'+ep.s+' E'+ep.n,runtime(ep.minutes),ep.tag,state].filter(Boolean)
 panel.innerHTML=(still?'<img alt="" referrerpolicy="no-referrer" src="'+esc(still)+'">':'')+
  '<div><small>'+esc(meta.join(' · '))+'</small><strong dir="auto">'+esc(ep.title||'Episode '+number)+'</strong>'+
  '<p dir="auto">'+esc(ep.overview||ep.date||'')+'</p></div>'
}
function titlePage(id){
 let d=db[id],isSeries=id[0]==='t'
 let base=back(id)+'<main><div class="detail"><h1>'+esc(d.title)+'</h1>'+facts(id)+'<p class="overview">'+esc(d.plot)+'</p>'+actions(id,true)+'</div>'
 if(!isSeries)return base+shelf('More like this',titles.filter(v=>v!==id&&v[0]==='m').slice(0,8))+'</main>'
 base+='<aside class="ep-preview"></aside>'
 let n=total
 const isAnime=anime.includes(id),numPages=Math.ceil(n/100),first=Math.max(0,Math.min(range-3,numPages-7))
 const colors=isAnime?'<span><b style="background:#ff9c4f"></b>Filler</span><span><b style="background:#b78aff"></b>Recap</span>':''
 base+='<section class="episodes"><div class="spread"><h2>Episodes &nbsp;<small>'+n.toLocaleString('en-US')+'</small></h2><div class="legend"><span style="color:#c1fa65">'+icon('check',20)+'Watched</span>'+colors+'</div></div>'
 if(numPages>1)base+='<div class="ranges" data-row>'+Array.from({length:Math.min(numPages,7)},(_,i)=>{let r=first+i;return btn('range:'+r,(r*100+1)+'–'+Math.min(n,r*100+100),range===r?'on':'')}).join('')+'</div>'
 base+='<div class="episode-window" style="padding:7px 8px 0;margin:-7px -8px 0;height:245px;overflow:hidden"><div class="episode-scroll">'
 episodeOffset=range===Math.floor((browseAt-1)/100)?Math.max(0,Math.min(Math.floor((browseAt-1)%100/10)-1,Math.ceil((n-range*100)/10)-3,7)):0
 for(let j=range*100+1;j<=Math.min(n,range*100+100);j+=10){
 base+='<div class="numbers" data-row style="margin-bottom:16px">'
 for(let k=j;k<j+10&&k<=Math.min(n,range*100+100);k++){
 const ep=episodes.find(r=>r.number===k),done=ep&&player.watched(id,ep.s,ep.n)
 let kind=(ep?.tag?.toLowerCase()||(done?'done':''))+(k===focus?' next':'')+(k===browseAt?' cursor':'')
 base+=btn((ep&&playableEpisode(ep)?'play:':'unavailable:')+id+':'+k,(done?icon('check',17):'')+k,kind,'Episode '+k+' '+kind)
 }
 base+='</div>'
 }
 return base+'</div></div></section></main>'
}
function render(at){
 family.innerHTML='';screen='';header.innerHTML=logo+'<nav>'+pages.map((v,i)=>btn('page:'+i,v,i===page?'on':'')).join('')+'</nav><div class="right">'+btn('search',icon('search',30),'','Search')+btn('alerts',icon('bell',29)+'<span class="badge" '+(noticeIDs.length?'':'hidden')+'>'+noticeIDs.length+'</span>','','Notifications')+btn('profile',avatar(Object.keys(people).indexOf(slot)),'profile','Profile')+'</div>'
 header.dataset.row=''
 content.innerHTML=detail?titlePage(detail):page===0?home():page===5?calendar():browse()
 if(detail)preview(browseAt)
 if(content.querySelector('.episode-scroll'))content.querySelector('.episode-scroll').style.transform='translateY(-'+episodeOffset*81+'px)'
 rows=buttons(tv)
 select(at?rows[at[0]]?.[at[1]]:page===0||detail?rows[1][0]:rows[0][page])
}

async function getRows(id,part){
 if(!part)return []
 const data=await metadata('season',{id,season:part.s},'en').catch(()=>({episodes:[]}))
 const seasons=db[id].seasons
 const rows=mergeRows(data.episodes,fix?.parts?.find(p=>p.s===part.s))
 return episodeQueue(rows,part.s,seasons,episodeTypes.season(id,part.s,seasons))
}
async function loadRange(index){
 const id=detail,parts=episodePlan(db[id].seasons||[]).parts
 range=index
 const key=++turn
 const chunks=await Promise.all(parts.filter(p=>p.before<(index+1)*100&&p.before+p.count>index*100).map(p=>getRows(id,p)))
 if(key!==turn||detail!==id)return false
 episodes=chunks.flat();return true
}
let restore
function leaveDetail(){
 const at=restore;detail='';range=0;episodes=[];turn++;render(at)
}
async function open(id,playNow=false,requested=null){
 if(!visible.has(id))return
 if(overlay.childElementCount)close()
 if(!detail)restore=position()
 const stamp=++turn
 try{
  const original=seriesId(id)
  if(original!==id){
   // Opening an older bookmark must still pass the current profile's checks.
   const allowed=await filter([original],rule,slot)
   if(stamp!==turn)return
   if(!allowed.includes(original))return dialog('Unavailable','<p>The full series is unavailable on this profile.</p>')
   id=original
  }
  const [item,patch]=await Promise.all([metadata('detail',{id},'en'),lookupRepair(id)])
  if(stamp!==turn)return
  const full=withRepairs(item,patch)
  details(full);visible.add(id);detail=id;fix=full.fix
  const d=db[id]
  const plan=episodePlan(d.seasons||[])
  total=plan.total
  const target=current[id]?.[3],wanted=requested||target
  async function locate(point){
   if(!point?.s)return 1
   const part=plan.parts.find(p=>p.s===point.s)
   if(!part)return 0
   // Some series continue numbering across seasons. Look up the exact
   // provider coordinate before choosing the 100-episode window.
   return (await getRows(id,part)).find(e=>e.n===point.n)?.number||0
  }
  const number=await locate(wanted)
  if(stamp!==turn)return
  const resumeNumber=requested?await locate(target):number
  if(stamp!==turn)return
  focus=resumeNumber||1
  browseAt=number||focus
  player.setup({player:true,saved,autoplay:state['p:auto']===1,countdown:state['p:delay'],viewer:{slot,request:viewer}})
  player.describe(d)
  if(!await loadRange(Math.floor((browseAt-1)/100)))return
  render([1,0])
  if(!number&&wanted)return dialog('Episode unavailable','<p>Couldn’t match the episode. Choose it from the season list.</p>')
  if(requested)select(content.querySelector('.numbers .cursor'))
  if(playNow)play(id,focus)
 }catch{if(stamp===turn)dialog('Unable to open title','<p>Check your connection and retry.</p>')}
}
async function play(id,n){
 if(id!==detail)return open(id,true)
 if(id[0]==='t'&&range!==Math.floor((n-1)/100)){
  if(!await loadRange(Math.floor((n-1)/100)))return
  browseAt=n;render([1,0])
 }
 const d=db[id],movie=id[0]==='m'
 const available=movie?[{n:0,s:0,date:d.date}]:episodes
 const index=movie?0:available.findIndex(r=>r.number===n)
 if(index<0||!playableEpisode(available[index]))return dialog('Unavailable','<p>This episode or movie has no confirmed release yet.</p>')
 const after=async last=>{
  if(detail!==id||screen)return
  refreshState();resume=Object.keys(current).filter(k=>visible.has(k))
  const target=current[id]?.[3]
  if(!movie&&last){
   const point=player.summary(id)?.target
   focus=Number.isSafeInteger(point?.number)&&point.number>0&&point.number<=total?point.number:last.number
   if(!episodes.some(e=>e.number===focus)){
    if(!await loadRange(Math.floor((focus-1)/100)))return
   }
   focus=episodes.find(e=>e.s===target?.s&&e.n===target?.n)?.number||focus
   browseAt=focus
  }
  const grid=selected?.closest('.numbers')
  render([1,0])
  if(grid)select(content.querySelector('.numbers .cursor'))
 }
 const following=async last=>{
  const plan=episodePlan(d.seasons)
  const part=plan.locate(last.number+1)
  return part?(await getRows(id,part)).filter(r=>r.number>last.number):[]
 }
 player.start(id,d.title,available[index].s,available,index,after,movie?null:following,total)
}
function goBack(){
 if(screen)return backFamily?.()
 if(overlay.childElementCount)return close()
 if(detail)return leaveDetail()
 if(page||slide){page=category=slide=0;turn++;render()}
 else chooser()
}
function choices(ids){return ids.filter(id=>visible.has(id)).map(id=>frow(btn('open:'+id,image(id)+esc(db[id].title),'choice'))).join('')}
function search(){
 dialog('Search','<div data-row><input type="search" placeholder="Find a movie, show or anime" aria-label="Search titles"></div><div id="matches"></div>')
 const input=overlay.querySelector('input'),box=overlay.querySelector('#matches')
 let seq=0
 input.oninput=async()=>{
  const term=input.value.trim(),n=++seq
  box.textContent='';rows=buttons(overlay)
  if(!term)return
  await new Promise(r=>setTimeout(r,310))
  if(n!==seq||!input.isConnected)return
  try{
   const results=await Promise.all([
    metadata('search',{kind:'movie',query:term,page:1},'en'),
    filteredPage(2,{...fresh(),term},1,metadata)
   ])
   if(n!==seq||!input.isConnected)return
   const hits=results.flatMap(r=>r.items.slice(0,5))
   const ids=await filter(hits.map(x=>x.id),rule,slot)
   if(n!==seq||!input.isConnected)return
   for(const x of hits)if(ids.includes(x.id)){details(x);visible.add(x.id)}
   box.innerHTML=choices(ids.slice(0,5))||'<p>No matches for this profile.</p>'
   rows=buttons(overlay)
  }catch{box.textContent='Search unavailable. Try again.'}
 }
}
let pagesLoaded=[0,1,1,1]
async function more(){
 const i=page,key=turn
 const n=pagesLoaded[i]+1
 const result=await metadata(i===3?'filter':'trending',{page:n,kind:i===1?'movie':'tv',...(i===3?{genre:16,country:'JP'}:{})},'en')
 const ids=await filter(result.items.map(v=>v.id),rule,slot)
 if(i!==page||turn!==key||filtered(facets[i])||overlay.childElementCount)return
 for(const v of result.items)if(ids.includes(v.id)){visible.add(v.id);details(v)}
 const list=[null,movieList,showList,animeList][i]
 const at=position()
 for(const k of ids)if(!list.includes(k))list.push(k)
 pagesLoaded[i]=n;render(at)
 if(!ids.length)dialog('No more matches on this page','<p>Try the next page or search by title.</p>')
}
async function act(action){
 const [op,v,ep]=action.split(':')
 if(op==='back'||op==='close')return goBack()
 if(screen){
  if(op==='login')return submit()
  if(op==='logout')return logout()
  if(op==='person')return unlock(v)
  if(op==='manage')return manage()
  if(op==='digit')return digit(v)
  if(op==='edit')return editProfile(v)
  if(op==='add')return add()
  if(op==='create')return create()
  return
 }
 if(!slot||cloud.owner()!==owner)return login('Sign in to continue.')
 if(op==='profile')return chooser()
 if(op==='page'||op==='watching'){
  page=op==='watching'?4:+v;category=op==='watching'?1:0;detail='';turn++;render([0,page]);return
 }
 if(op==='slide'){slide=+v;render([1,0]);return}
 if(op==='filter'){category=+v;render([1,category]);return}
 if(op==='captions')return captions()
 if(op==='subs'){
  setSubtitle(v)
  close();render(position());return
 }
 if(!detail&&facets[page]){
  if(op==='pick')return picker(v,ep)
  if(op==='set')return refine(v==='country'?{country:ep,turkish:ep==='TR'}:{genre:ep})
  if(op==='term'||op==='search')return termDialog()
  if(op==='apply')return refine({term:overlay.querySelector('#term').value.trim()})
  if(op==='clearTerm')return refine({term:''})
  if(op==='turkish')return refine({turkish:!facets[page].turkish})
  if(op==='reset')return refine(fresh())
  if(op==='matches')return fetchMatches(position())
  if(op==='more')return more()
 }
 if(op==='seasons')return seasons(v)
 if(op==='season'||op==='jump'){
  if(op==='season')close()
  if(await loadRange(Math.floor((+v-1)/100))){
   browseAt=+v;render([1,0]);select(content.querySelector('.numbers .cursor'))
  }
  return
 }
 if(op==='range'){
  if(await loadRange(+v)){browseAt=range*100+1;render([2,0]);select(content.querySelector('.ranges .on'))}
  return
 }
 if(op==='search')return search()
 if(op==='alerts')return dialog('New episodes',choices(noticeIDs)||'<p>No new releases from your saved shows this week.</p>')
 if(!visible.has(v))return
 if(op==='new'&&released[v])return open(v,false,{n:released[v][0],s:released[v][3]})
 if(op==='open')return open(v)
 if(op==='play')return play(v,Number(ep)||focus)
 if(op==='unavailable')return dialog('Episode unavailable','<p>This episode has no confirmed release yet.</p>')
 if(op==='save'){
  const d=db[v],added=!library.has(v)
  const value=added?JSON.stringify({title:d.title.slice(0,240),poster:d.poster,release:d.date,state:1,addedAt:Date.now(),rating:d.rating,...(anime.includes(v)?{kind:'anime'}:{})}):''
  saved[v]=value
  if(added)library.add(v);else library.delete(v)
  render(position())
  await put('p:catalog:'+v,value)
 }
}

function go(key){
 let [i,j]=position(),r=rows[i]

 if(key==='ArrowLeft'||key==='ArrowRight'){
  let step=key==='ArrowLeft'?-1:1
  if(r[j+step])select(r[j+step])
  else if(selected.closest('.numbers')){
   const dest=browseAt+step
   if(dest<1||dest>total)return
   if(Math.floor((dest-1)/100)!==range)invoke('jump:'+dest)
   else select(content.querySelector('.numbers [data-do$=":'+dest+'"]'))
  }
  else if(selected.closest('.ranges')){
   const dest=Number(selected.dataset.do.split(':')[1])+step
   if(dest>=0&&dest<Math.ceil(+(content.querySelector('.episodes small').textContent.replace(/\D/g,''))/100))act('range:'+dest)
  }
  else if(selected.closest('.hero'))act('slide:'+((slide+step+heroes.length)%heroes.length))
  return
 }
 let next=rows[i+(key==='ArrowUp'?-1:1)]
 if(!next)return
 if(next[0].closest('header'))return select(next[page])
 if(selected.closest('header'))return select(next.find(b=>b.classList.contains('on'))||next[0])
 if(next[0].closest('.ranges'))return select(content.querySelector('.ranges .on'))
 if(next[0].closest('.numbers')&&!selected.closest('.numbers'))return select(content.querySelector('.numbers .cursor')||next[0])
 select(next[Math.min(j,next.length-1)])
}

function invoke(action){
 act(action).catch(()=>{if(!screen)dialog('Unable to complete this step','<p>Check your connection and retry.</p>');else fail('Please reconnect.',boot)})
}
function modal(){return [...document.querySelectorAll('dialog[open]')].at(-1)}
function modalMove(d,key){
 const controls=[...d.querySelectorAll('button,input,select,iframe')].filter(v=>v.offsetWidth&&!v.disabled)
 const index=controls.indexOf(document.activeElement)
 if(key==='ArrowUp'||key==='ArrowLeft')controls[Math.max(0,index-1)]?.focus()
 else controls[Math.min(controls.length-1,index+1)]?.focus()
}
window.tvBack=()=>{
 const d=modal()
 if(d){if(!d.tvBack?.())d.close();return true}
 if(screen==='login'||screen==='choose')return false
 goBack();return true
}
addEventListener('keydown',e=>{
 const k=e.key,d=modal(),field=['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)
 if(d){
  if(k.startsWith('Arrow')&&e.target.tagName!=='SELECT'&&(!field||k==='ArrowUp'||k==='ArrowDown')){e.preventDefault();modalMove(d,k)}
  if(k==='Backspace'&&!field){e.preventDefault();d.close()}
  return
 }
 if(screen==='pin'&&/^\d$/.test(k)){e.preventDefault();if(!e.repeat)digit(k);return}
 if(screen==='pin'&&k==='Backspace'){e.preventDefault();digit('del');return}
 if(field&&k==='Enter'&&/; wv\)/.test(navigator.userAgent))return
 if(field&&!['Escape','ArrowDown','ArrowUp','Enter'].includes(k))return
 if(k.startsWith('Arrow'))go(k)
 else if(['Escape','Backspace'].includes(k))goBack()
 else if(k==='Enter'||k===' '){
  if(e.repeat)return
  if(field&&screen==='login'&&e.target.type==='password')invoke('login')
  else if(field&&screen==='name')invoke('create')
  else if(field&&e.target.id==='term')invoke('apply')
  else if(field)go('ArrowDown')
  else if(selected?.isConnected&&selected.dataset.do)invoke(selected.dataset.do)
 }else return
 e.preventDefault()
})
tv.addEventListener('click',e=>{
 const node=e.target.closest('button,input')
 if(!node)return
 if(node.closest('[data-row]'))select(node)
 if(node.dataset.do)invoke(node.dataset.do)
})
let hiddenAt=0
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){hiddenAt=Date.now();return}
 if(hiddenAt&&Date.now()-hiddenAt>60000&&owner)location.reload()
})
setInterval(async()=>{
 if(!owner||!slot||screen||document.hidden)return
 const id=slot
 const latest=await viewer({op:'family-info',slot:id})
 if(id!==slot||screen)return
 if(latest.status!=='ok'||latest.revision!==rule.revision||latest.locked!==rule.locked||latest.guarded!==rule.guarded){
  for(const d of document.querySelectorAll('dialog[open]'))d.close()
  chooser()
 }
},60000)
addEventListener('resize',resize);resize();boot()
fetch(episodeTypes.url,{credentials:'omit',redirect:'error'}).then(r=>r.ok?r.text():'').then(data=>episodeTypes.install(data)).catch(()=>{})
