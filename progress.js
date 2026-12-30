const pendingKey='watchpath-sync-outbox-v1', bootKey='watchpath-synced-v1'
const outbox=JSON.parse(deviceStore.getItem(pendingKey)||'{}')
let before, busy=false, timer, clock=0
const syncTargets=()=>[...ui.target.options].map(o=>o.value)
function snapshot(){
 const state={'p:target':currentTarget,'p:order':orderMode,'p:group':grouped,'p:path':pathMode,'p:type':contentMode}
 for(const x of items){
  if(totals[x.id])for(const n of episodes(x))state['e:'+x.id+':'+n]=true
  else if(watched.has(x.id))state['w:'+x.id]=true
  if(myScores[x.id])state['r:'+x.id]=myScores[x.id]
 }
 for(const [target,ids] of Object.entries(historyData.skips))for(const id of ids)state['s:'+target+':'+id]=true
 return state
}
// Playback keys live outside the watchlist snapshot so filters and rating
// edits cannot accidentally delete positions received from the other device.
let lastPositionPush=0
function recordViewing(id,n){
 if(!Number.isInteger(n)||n<1||n>120)return
 const log=JSON.parse(deviceStore.getItem('wp:watchtime')||'{}')
 const k=watchStats.key(id)
 log[k]=Math.min(86400,(log[k]||0)+n)
 deviceStore.setItem('wp:watchtime',JSON.stringify(log))
 if(accountId){
  clock=Math.max(clock+1,Date.now())
  outbox['p:'+k]=[clock,crypto.randomUUID(),log[k]]
  deviceStore.setItem(pendingKey,JSON.stringify(outbox))
 }
}
function savePlayback(id,episode,seconds,flush,length,elapsed){
 if(elapsed)recordViewing('path-'+id,elapsed)
 if(seconds!==null){
  const entries=[['resume:'+id+':'+episode,seconds]]
  const key=id+':'+episode
  if(Number.isFinite(length)&&length>0&&length<86400)entries.push(['length:'+key,Math.ceil(length)])
  const played='played:'+key
  if(Date.now()-Number(deviceStore.getItem('wp:'+played)||0)>30000||!seconds)entries.push([played,Date.now()])
  if(episode)entries.push(['last:'+id,seconds?episode:0])
  for(const [key,value] of entries){
   const local='wp:'+key
   if(deviceStore.getItem(local)===String(value))continue
   deviceStore.setItem(local,String(value))
   if(accountId){
    clock=Math.max(clock+1,Date.now())
    outbox['p:'+key]=[clock,crypto.randomUUID?.()||Math.random().toString(36),value]
   }
  }
  if(accountId)deviceStore.setItem(pendingKey,JSON.stringify(outbox))
 }
 if(accountId&&Object.keys(outbox).length&&(flush||Date.now()-lastPositionPush>=5000)){
  lastPositionPush=Date.now()
  exchange()
 }
}
function saveActivity(key,value=Date.now()){
 deviceStore.setItem('wp:'+key,String(value))
 if(!accountId)return
 clock=Math.max(clock+1,Date.now())
 outbox['p:'+key]=[clock,crypto.randomUUID(),value]
 deviceStore.setItem(pendingKey,JSON.stringify(outbox))
 clearTimeout(timer);timer=setTimeout(exchange,180)
}
function restorePlayback(records){
 storePersonal(records)
 let changed=false
 const favorites=JSON.parse(deviceStore.getItem('wp:catalog')||'{}')
 const times=JSON.parse(deviceStore.getItem('wp:watchtime')||'{}')
 let updatedCatalog=false,timeChanged=false
 for(const [k,row] of Object.entries(records)){
  if(k.startsWith('p:time:')&&watchStats.valid.test(k.slice(2))&&Number.isInteger(row[2])&&row[2]>=0&&row[2]<=86400){
   if(times[k.slice(2)]!==row[2]){times[k.slice(2)]=row[2];timeChanged=true}
   continue
  }
  if(/^p:catalog:[mt][1-9]\d{0,9}(?:-\d{1,4}-\d{1,5})?$/.test(k)&&typeof row[2]==='string'&&row[2].length<=3200){
   const id=k.slice(10)
   if((favorites[id]||'')===row[2])continue
   if(row[2])favorites[id]=row[2];else delete favorites[id]
   updatedCatalog=true
   continue
  }
  if(!/^p:(delay|auto|showWatched|hide:[a-z0-9-]+|activity:[a-z0-9-]+|follow:[a-z0-9-]+|(?:resume|played|length):[a-z0-9-]+:\d+|last:[a-z0-9-]+)$/.test(k))continue
  const value=row[2],local='w'+k
  if(!Number.isSafeInteger(value)||value<0||value>=(/^p:(played|hide|activity):/.test(k)?8640000000000000:86400))continue
  if(deviceStore.getItem(local)!==String(value)){
   deviceStore.setItem(local,String(value))
   changed=true
  }
 }
 if(timeChanged){deviceStore.setItem('wp:watchtime',JSON.stringify(times));if(section==='stats')changed=true}
 if(updatedCatalog){
  deviceStore.setItem('wp:catalog',JSON.stringify(favorites))
  if(typeof refreshDiscover==='function')refreshDiscover()
 }
 if(typeof episodeInbox!=='undefined')episodeInbox.restore(records)
 if((updatedCatalog||changed)&&typeof episodeAlerts!=='undefined')episodeAlerts.sync()
 if(changed){
  window.dispatchEvent(new Event('wp-position'))
  if(typeof draw==='function'&&!$('modal').open&&!$('options').open)draw()
 }
}
function reportSync(msg){$('syncStatus').textContent=msg}
function recordChanges(){
 if(!before)return
 const now=snapshot()
 let changed=false
 for(const k of new Set([...Object.keys(before),...Object.keys(now)])){
  if(before[k]===now[k])continue
  clock=Math.max(clock+1,Date.now())
  outbox[k]=[clock,crypto.randomUUID?.()||Math.random().toString(36),now[k]??false]
  changed=true
 }
 before=now
 if(changed){
  deviceStore.setItem(pendingKey,JSON.stringify(outbox))
  reportSync('Saving…')
  clearTimeout(timer);timer=setTimeout(exchange,180)
 }
}
function restore(remote){
 const read=k=>remote[k]?.[2]
 for(const x of items){
  const id=x.id,n=totals[id]
  if(n){
   const list=Array.from({length:n},(_,i)=>i+1).filter(i=>read('e:'+id+':'+i)===true)
   if(list.length===n)watched.add(id);else watched.delete(id)
   if(list.length&&list.length<n)historyData.episodes[id]=list
   else delete historyData.episodes[id]
  }else if(read('w:'+id)===true)watched.add(id);else watched.delete(id)
  const score=read('r:'+id)
  if([1,2,3,4,5].includes(score))myScores[id]=score;else delete myScores[id]
 }
 for(const t of syncTargets())historyData.skips[t]=items.filter(x=>read('s:'+t+':'+x.id)===true&&!watched.has(x.id)).map(x=>x.id)
 if(syncTargets().includes(read('p:target')))ui.target.value=currentTarget=read('p:target')
 if(['release','timeline'].includes(read('p:order')))orderMode=read('p:order')
 if(typeof read('p:group')==='boolean')grouped=read('p:group')
 if(['minimum','recommended','completionist'].includes(read('p:path')))pathMode=read('p:path')
 if(['all','movies','series'].includes(read('p:type')))contentMode=read('p:type')
 ui.view.value=selectedMode()
 const next=snapshot()
 if(JSON.stringify(next)===JSON.stringify(before))return
 before=next
 save();saveTarget()
 for(const [k,v] of [[TRACK,JSON.stringify(historyData)],['watchpath-scores',JSON.stringify(myScores)],[ORDER_MODE_STORE,orderMode],[GROUP_STORE,grouped?'on':'off'],[PATH_MODE_STORE,pathMode],[CONTENT_MODE_STORE,contentMode]])deviceStore.setItem(k,v)
 draw()
}
let exchangePromise
function exchange(){
 if(exchangePromise)return exchangePromise
 exchangePromise=exchangeOnce().finally(()=>{exchangePromise=null})
 return exchangePromise
}
async function exchangeOnce(){
 busy=true
 const sent={...outbox},send=Object.keys(sent).length>0
 try{
  const changes=profiles.pack(sent,profileId)
  // A profile switch can happen before the prior tab has finished sending.
  const waiting=[]
  for(const id of Object.keys(profiles.info(personalData()).people)){
   if(id===profileId)continue
   const key=accountBase+(id==='main'?'':'pf:'+id+':')+pendingKey
   const prior=rawStore.getItem(key)
   if(!prior||prior==='{}')continue
   const delta=profiles.pack(JSON.parse(prior),id)
   for(const [k,row] of Object.entries(delta))if(!changes[k]||changes[k][0]<row[0])changes[k]=row
   waiting.push({key,prior,delta})
  }
  const response=await cloud.exchange(changes,accountId)
  for(const {key,prior,delta} of waiting)if(rawStore.getItem(key)===prior&&Object.keys(delta).every(k=>response[k]))rawStore.setItem(key,'{}')
  const remote=profiles.split(response,profileId).current
  if(!Object.keys(sent).every(k=>remote[k]))throw Error()
  if(!remote||Array.isArray(remote)||typeof remote!=='object')throw Error()
  $('signIn').textContent='Account'
  for(const [k,v] of Object.entries(sent))if(outbox[k]===v)delete outbox[k]
  for(const v of Object.values(remote))clock=Math.max(clock,v[0])
  restorePlayback({...remote,...outbox})
  if(!$('modal').open&&!$('options').open)restore({...remote,...outbox})
  deviceStore.setItem(bootKey,'1')
  deviceStore.setItem(pendingKey,JSON.stringify(outbox))
  if(Object.keys(outbox).length)setTimeout(exchange,100)
  else {rawStore.setItem(accountBase+'wp:lastSync',String(Date.now()));reportSync('Synced')}
 }catch(err){if(err.status===401||err.status===400)$('signIn').textContent='Sign in';reportSync('Saved on device · Retry sync')}
 finally{busy=false}
}
function beginSync(){
 before=snapshot()
 $('localNotice').textContent=cloud.read().user.email
 $('syncStatus').onclick=e=>{e.preventDefault();exchange()}
 if(profileId==='main'&&!deviceStore.getItem('importDecision')){
  const guest=JSON.parse(rawStore.getItem('wpGuest')||'{}')
  if(Object.keys(guest).length&&confirm('Add guest progress from this browser to your account? Existing cloud choices take priority.')){
   for(const [k,v] of Object.entries(guest))outbox[k]??=[1,'import',v]
   deviceStore.setItem(pendingKey,JSON.stringify(outbox))
  }
  deviceStore.setItem('importDecision','1')
 }
 addEventListener('offline',()=>reportSync('Offline · Saved on this device'))
 addEventListener('online',exchange)
 addEventListener('focus',exchange)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden||Object.keys(outbox).length)exchange()})
 setInterval(()=>{if(!document.hidden&&navigator.onLine!==false)exchange()},30000)
 exchange()
}

function signOutWP(){
 const d=document.createElement('dialog')
 d.setAttribute('aria-labelledby','logoutTitle')
 d.innerHTML='<h2 id="logoutTitle">Sign out of WatchPath?</h2><p>Your synced progress will stay in your account.</p><form method="dialog" class="row"><button autofocus value="cancel">Cancel</button><button value="logout" style="color:#ff9696">Sign out</button></form>'
 document.body.append(d)
 d.onclose=()=>{d.remove();if(d.returnValue==='logout')confirmSignOut()}
 d.showModal()
}
async function confirmSignOut(){
 if(busy||Object.keys(outbox).length){alert('Sync your pending changes before signing out.');exchange();return}
 try{await episodeAlerts.stop()}catch{alert('Turn off episode alerts in browser settings before leaving a shared device.')}
 cloud.logout();location.reload()
}

function playbackInfo(sec,length,minutes,count){
 if(!(sec>0&&sec<86400))return null
 const exact=length>sec&&length<86400
 const total=exact?length:Math.round(minutes*60/(count||1))
 if(!(total>sec))return {pct:0,text:Math.floor(sec/60)+'m played'}
 const m=Math.ceil((total-sec)/60)
 return {pct:Math.max(1,Math.min(99,Math.round(100*sec/total))),text:(exact?'':'≈ ')+(m>=60?Math.floor(m/60)+'h ':'')+(m%60?m%60+'m ':'')+'left'}
}
function viewing(x){
 const read=k=>Number(deviceStore.getItem('wp:'+k))
 if(watched.has(x.id))return null
 const last=read('last:'+x.id)
 const n=totals[x.id]?(last&&!episodes(x).includes(last)?last:nextEp(x)):0,k=x.id+':'+n
 const info=playbackInfo(read('resume:'+k),read('length:'+k),estimatedRuntime(x),totals[x.id])
 if(info&&n)info.text=epName(x,n)+' · '+info.text
 return info
}
function posterMeter(x){
 const info=viewing(x)||totals[x.id]&&{pct:100*episodes(x).length/totals[x.id]}
 return info?.pct?'<i class="wp-meter" aria-label="'+info.pct+'% played"><i style="width:'+info.pct+'%"></i></i>':''
}
function historyRows(){
 return libraryTools.history(JSON.parse(deviceStore.getItem('wp:catalog')||'{}'),items.map(f=>({id:f.id,title:f.title,episodes:totals[f.id],episodeOffset:f.episodeOffset})),k=>deviceStore.getItem('wp:'+k),personalData())
}
function recentPlays(){
 const rows=historyRows()
 const html=rows.slice(0,15).map(({date,title})=>
  '<div class="line row spread"><b>'+wpSafe(title)+'</b><small class="mut">'+new Date(date).toLocaleString(undefined,{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'})+'</small></div>').join('')
 return html?'<button class="plain" onclick="openCatalog(\'history\')">Manage history →</button>'+html:'<p class="mut">Movies and episodes you play will appear here.</p>'
}
function applyAccent(){
 const person=profiles.info(personalData()).people[profileId]
 document.body.style.setProperty('--green',person?.color||libraryTools.colors[0])
}
addEventListener('DOMContentLoaded',applyAccent)
function setAuto(on){
 deviceStore.setItem('wp:auto',on?'1':'0')
 if(!accountId)return
 clock=Math.max(clock+1,Date.now())
 outbox['p:auto']=[clock,crypto.randomUUID(),Number(on)]
 deviceStore.setItem(pendingKey,JSON.stringify(outbox))
 exchange()
}

function personalData(){
 return {...JSON.parse(deviceStore.getItem('wp:personal')||'{}'),...JSON.parse(rawStore.getItem(accountBase+'wp:people')||'{}')}
}
function getPersonal(kind){
 const data=profiles.info(personalData(),profileId)
 data.synced=Number(rawStore.getItem(accountBase+'wp:lastSync'))||0
 data.connected=!!accountId
 if(kind==='reviews')for(const f of items){
  const id='path-'+f.id
  if(!data.journal[id]&&myScores[f.id])data.journal[id]={title:f.title,rating:2*myScores[f.id],note:'',replays:0,seed:(totals[f.id]?'t':'m')+(f.im||guide[f.id]?.im?.[0])}
 }
 data.pending=!!Object.keys(outbox).length
 if(kind==='profiles')data.backup=portableLibrary()
 if(kind==='history')data.history=historyRows()
 if(kind==='moods')data.hideWatched=hideWatched()
 if(kind==='surprise')data.choices=discovery.surprises(discoverData(),webProfile())
 if(kind.startsWith('review:')){
  const f=items.find(f=>'review:'+f.id===kind)
  if(f)data.path={id:'path-'+f.id,title:f.title,rating:2*(myScores[f.id]||0),seed:(totals[f.id]?'t':'m')+(f.im||guide[f.id]?.im?.[0])}
 }
 return data
}
function portableLibrary(){
 const data={...snapshot(),...personalData()}
 for(const [id,value] of Object.entries(JSON.parse(deviceStore.getItem('wp:catalog')||'{}')))data['p:catalog:'+id]=value
 for(const [key,n] of Object.entries(JSON.parse(deviceStore.getItem('wp:watchtime')||'{}')))data['p:'+key]=n
 for(let i=0;i<rawStore.length;i++){
  const k=rawStore.key(i)
  if(k.startsWith(storeBase+'wp:')&&/^(played|resume|length|activity|last|follow):/.test(k.slice(storeBase.length+3)))data[k.slice(storeBase.length+1)]=Number(rawStore.getItem(k))
 }
 return profiles.portable(data)
}
function storePersonal(records){
 const a=JSON.parse(deviceStore.getItem('wp:personal')||'{}'),b=JSON.parse(rawStore.getItem(accountBase+'wp:people')||'{}')
 let changed=false
 for(const [key,row] of Object.entries(records)){
  if(!/^p:(journal:|reminders$|avatar:|forgot:|avoid:|list:|member:)/.test(key)||!profiles.clean(key,row[2]))continue
  const store=key.startsWith('p:avatar:')?b:a
  if(store[key]!==row[2]){store[key]=row[2];changed=true}
 }
 if(changed){
  deviceStore.setItem('wp:personal',JSON.stringify(a));rawStore.setItem(accountBase+'wp:people',JSON.stringify(b))
  if(typeof episodeAlerts!=='undefined')episodeAlerts.sync()
  applyAccent()
  if(['home','saved','stats'].includes(section))showHub()
 }
}
function writePersonal(key,value,dialog){
 const info=profiles.info(personalData(),profileId)
 if(key==='switch'){
  if(!profiles.valid(value)||!info.people[value])return
  rawStore.setItem(accountBase+'wp:active',value)
  location.reload();return
 }
 let changes={}
 if(key==='reset-title'){
  if(!(/^(?:[mt]\d+|path-[a-z0-9-]{1,150})$/.test(value)))return
  changes=libraryTools.reset(portableLibrary(),value)
  if(value.startsWith('path-')){
   const id=value.slice(5)
   watched.delete(id);delete historyData.episodes[id]
   deviceStore.setItem(TRACK,JSON.stringify(historyData));before=snapshot();save()
  }
 }else if(key==='restore'){
  const existing=portableLibrary()
  for(const [k,v] of Object.entries(profiles.portable(JSON.parse(value))))if(!(k in existing))changes[k]=v
  const merged={...snapshot(),...changes}
  restore(Object.fromEntries(Object.entries(merged).map(([k,v])=>[k,[0,'',v]])))
  before=snapshot()
 }else if(profiles.clean(key,value))changes[key]=value
 else return
 const rows={}
 for(const [k,v] of Object.entries(changes)){
  clock=Math.max(clock+1,Date.now())
  rows[k]=[clock,crypto.randomUUID(),v]
  if(accountId)outbox[k]=rows[k]
 }
 if(accountId){deviceStore.setItem(pendingKey,JSON.stringify(outbox));exchange()}
 restorePlayback(rows)
 if(key==='restore'||key==='reset-title'){dialog.close();if(key==='reset-title'&&$('modal').open)$('modal').close();draw()}
 if(key.startsWith('p:journal:path-')&&$('ratingArea'))$('ratingArea').innerHTML=stars(key.slice(15))
}
