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
function savePlayback(id,episode,seconds,flush){
 if(seconds!==null){
  const entries=[['resume:'+id+':'+episode,seconds]]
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
function restorePlayback(records){
 let changed=false
 for(const [k,row] of Object.entries(records)){
  if(!/^p:(resume:[a-z0-9-]+:\d+|last:[a-z0-9-]+)$/.test(k))continue
  const value=row[2],local='w'+k
  if(!Number.isSafeInteger(value)||value<0||value>=86400)continue
  if(deviceStore.getItem(local)!==String(value)){
   deviceStore.setItem(local,String(value))
   changed=true
  }
 }
 if(changed)window.dispatchEvent(new Event('wp-position'))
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
  const remote=await cloud.exchange(sent,accountId)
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
  else reportSync('Synced')
 }catch(err){if(err.status===401||err.status===400)$('signIn').textContent='Sign in';reportSync('Saved on device · Retry sync')}
 finally{busy=false}
}
function beginSync(){
 before=snapshot()
 $('localNotice').textContent=cloud.read().user.email
 $('syncStatus').onclick=e=>{e.preventDefault();exchange()}
 if(!deviceStore.getItem('importDecision')){
  const guest=JSON.parse(rawStore.getItem('wpGuest')||'{}')
  if(Object.keys(guest).length&&confirm('Add guest progress from this browser to your account? Existing cloud choices take priority.')){
   for(const [k,v] of Object.entries(guest))outbox[k]??=[1,'import',v]
   deviceStore.setItem(pendingKey,JSON.stringify(outbox))
  }
  deviceStore.setItem('importDecision','1')
 }
 addEventListener('online',exchange)
 addEventListener('focus',exchange)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden||Object.keys(outbox).length)exchange()})
 setInterval(()=>{if(!document.hidden)exchange()},15000)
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
function confirmSignOut(){
 if(busy||Object.keys(outbox).length){alert('Sync your pending changes before signing out.');exchange();return}
 cloud.logout();location.reload()
}
