// Preferences and the device's management token stay on this browser.
const episodeAlerts=(()=>{
 const endpoint='https://apyhjqyeltqkddwlwyfg.supabase.co/functions/v1/watchpath-alerts'
 const apikey='sb_publishable_S2f52nRIijmElyHEtIivNg_rPWYcDXR'
 const key='wp:episode-alerts:1',owner=accountId||'guest'
 const supported='serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window&&window.isSecureContext
 let registration,publicKey,busy=false,note='',pending=false,init
 const config=()=>{try{return JSON.parse(rawStore.getItem(key)||'null')}catch{return null}}
 const active=()=>config()?.owner===owner
 function library(){
  const saved=JSON.parse(deviceStore.getItem('wp:catalog')||'{}')
  const tv=Object.keys(saved).filter(k=>/^t[1-9]\d{0,8}$/.test(k)&&saved[k]).sort()
  const paths=scheduledPaths(items,k=>deviceStore.getItem('wp:'+k),f=>f.im||guide[f.id]?.im?.[0]).sort()
  return {tv,paths,zone:Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'}
 }
 function render(){
  const ios=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
  const unsupported=ios?'Add WatchPath to your Home Screen in Safari, then open it there to enable alerts.':'This browser does not support push notifications.'
  const help=!supported?unsupported:Notification.permission==='denied'?'Notifications are blocked. Allow them in your browser settings.':
    'For saved shows and watch paths. Timed premieres use local time. Date-only reminders arrive at 9 AM. Enabling shares series IDs, time zone and a browser push subscription with WatchPath.'
  const on=active()
  return '<section class="wp-alerts"><div><strong>Episode alerts</strong><p>'+help+'</p></div>'+
   '<button type="button" aria-label="Episode alerts" aria-pressed="'+on+'" '+(busy||(!on&&(!supported||Notification.permission==='denied'))?'disabled':'')+' onclick="episodeAlerts.toggle()">'+
   (busy?'Updating…':on?'Turn off':'Enable')+'</button><small role="status">'+note+'</small></section>'
 }
 function paint(){
  const current=document.querySelector('.wp-alerts')
  if(current)current.outerHTML=render()
 }
 async function request(body){
  const r=await fetch(endpoint,{method:body?'POST':'GET',headers:{apikey,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,credentials:'omit',redirect:'error',signal:AbortSignal.timeout(16000),keepalive:!!body})
  if(!r.ok)throw Error('server')
  return r.json()
 }
 async function prepare(){
  registration=await navigator.serviceWorker.register('/episode-worker.js',{scope:'/'})
  await navigator.serviceWorker.ready
  const data=await request()
  const value=data.key.replaceAll('-','+').replaceAll('_','/')
  publicKey=Uint8Array.from(atob(value.padEnd(Math.ceil(value.length/4)*4,'=')),c=>c.charCodeAt(0))
 }
 async function stop(){
  const old=config()
  if(!old)return
  rawStore.removeItem(key)
  const remote=request({action:'remove',secret:old.secret}).then(()=>true,()=>false)
  let local=false
  try{
   const reg=registration||await navigator.serviceWorker.getRegistration('/')
   const sub=await reg?.pushManager.getSubscription()
   local=!sub||await sub.unsubscribe()
  }catch{}
  if(!await remote&&!local){
   rawStore.setItem(key,JSON.stringify(old))
   throw Error('unsubscribe')
  }
  note='Alerts are off on this browser.'
  paint()
 }
 async function register(enable){
  if(!publicKey||!registration)await (init||=prepare())
  let sub=await registration.pushManager.getSubscription()
  if(!sub&&enable)sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:publicKey})
  if(!sub){await stop();note='Select Enable to renew browser permission.';return}
  const old=config()
  if(!enable&&old?.owner!==owner)return
  const secret=old?.secret||crypto.randomUUID()+crypto.randomUUID()
  const lib=library()
  const state={secret,owner,updated:Date.now(),list:JSON.stringify(lib)}
  await request({action:'subscribe',secret,subscription:sub.toJSON(),...lib})
  if(!enable&&config()?.secret!==secret){await request({action:'remove',secret});return}
  rawStore.setItem(key,JSON.stringify(state))
  note='Alerts are on for this browser.'
 }
 async function toggle(){
  if(busy)return
  busy=true;note='';paint()
  try{
   if(active())await stop()
   else{
    if(!supported||window.localStorage!==rawStore)throw Error('storage')
    const allowed=await Notification.requestPermission()
    if(allowed!=='granted'){note='Permission was not granted. Alerts remain off.';return}
    if(config())await stop()
    await register(true)
   }
  }catch(e){
   init=null
   note=e.message==='storage'?'Allow site storage to enable alerts.':e.message==='unsubscribe'?'Could not turn off alerts. Check your connection and retry.':'Could not enable alerts. Check your connection and browser permissions, then retry.'
  }finally{busy=false;paint();if(pending)sync()}
 }
 async function sync(){
  if(!supported||!config())return
  if(busy){pending=true;return}
  pending=false
  const old=config()
  busy=true
  try{
   if(!active()||Notification.permission!=='granted'){await stop();return}
   if(old.list!==JSON.stringify(library())||Date.now()-old.updated>=6*3600000)await register(false)
  }catch{init=null;note='Alerts could not refresh. WatchPath will retry.'}
  finally{busy=false;paint();if(pending)sync()}
 }
 if(supported){
  navigator.serviceWorker.addEventListener('message',e=>{
   if(e.data?.action==='episodeSchedule'&&!document.querySelector('.catalog-window[open]'))openCatalog('schedule')
  })
  window.addEventListener('storage',e=>{if(e.key===key)paint();else sync()})
  window.addEventListener('online',sync)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})
  setInterval(()=>{if(!document.hidden)sync()},60000)
  queueMicrotask(sync)
 }
 return {render,toggle,sync,stop}
})()
