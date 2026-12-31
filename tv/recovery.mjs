// The embed may recover by itself. Let a new server or advancing playback
// cancel our pending switch. Never select the same preference twice in a run.
export function terminalError(message){
 if(typeof message!=='string')return ''
 if(/rate.limit|too many requests|\b429\b|cooldown|retry.after/i.test(message))return 'BingeAPI is busy. Please try again later.'
 if(/no (?:streaming )?sources?|no streams?|(?:episode|title|movie) (?:was )?(?:not found|could not be found|unavailable)|no servers? available/i.test(message))
  return 'No source from BingeAPI for this title. Try again later.'
 if(/all servers (?:have )?failed|all sources (?:have )?failed/i.test(message))return 'All servers failed. Please try again later.'
 return ''
}

export function serverRecovery(servers,switchTo,clock=globalThis){
 const tried=new Set()
 let timer,timeout,fallback,subsequent,phase='off',held=false,last=-1,active=0,terminal=''
 function stop(){
  clock.clearTimeout(timer)
  phase='off'
 }
 function arm(next){
  stop()
  phase=next
  if(held||next==='off')return
  // A failed server can still be followed by a native serverchange.
  if(next==='switch')timer=clock.setTimeout(()=>{
   if(fallback){stop();fallback();return}
   const candidate=servers.find(([id])=>id&&!tried.has(id))
   stop()
   if(candidate)switchTo(candidate[0])
   else timeout('All servers failed')
  },1500)
  else{
   // Give the first connection more time than subsequent failed attempts.
   const wait=next==='playing'?18000:next==='loading'&&subsequent?9000:12000
   timer=clock.setTimeout(()=>timeout(''),wait)
  }
 }
 return {
  stop,
  start(preference,automatic,fail,backup){
   fallback=backup;subsequent=automatic
   if(!automatic)tried.clear()
   if(preference)tried.add(preference)
   active=0;last=-1;terminal='';timeout=fail
   arm('loading')
  },
  hold(on){
   if(held===on)return
   held=on;arm(phase)
  },
  failure(message){
   terminal=terminal||terminalError(message)
   if(terminal&&!fallback){stop();return terminal}
   if(phase!=='switch')arm('switch')
   if(fallback)return 'Switching to YouTube shortly…'
   return 'Waiting for playback. Trying another server shortly…'
  },
  event(event,value){
   // A failing player can emit pause immediately after an error. Keep its retry.
   if(event==='pause'&&phase==='switch')return
   if(event==='pause'||event==='ended'){stop();return}
   if(event==='play'){
    if(phase==='switch')return
    terminal=''
    if(phase!=='playing'&&phase!=='starting')arm('starting')
    return
   }
   if(phase==='off')return
   if(event==='serverchange'&&typeof value==='string'){
    const id=servers.find(([id,name])=>id&&name.toLowerCase()===value.trim().toLowerCase())?.[0]
    if(!id||id===active||(active&&tried.has(id)))return
    tried.add(id);active=id;last=-1
    arm('loading')
   }
   if(event==='buffering'&&value===true&&phase==='playing')arm('buffering')
   if(event==='time'&&Number.isFinite(value)&&value>=0&&value<86400&&value!==last){
    const moving=last>=0&&value>last
    last=value
    if(moving){arm('playing');return true}
   }
  }
 }
}
