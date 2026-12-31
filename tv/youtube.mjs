// Verified Güneşin Kızları channel, full 4K episodes in broadcast order.
// https://www.youtube.com/playlist?list=PLo03MOjWKDURGhmcYLLxHJbntw5sxWATX
const episodes=[
 'oj783ThPoiw','OiMXybv1qJ0','uN5BjNNvi-c','ChY7GRuGbYo','C2kwzEx_RmU','jzDKEyTIn7Y',
 'Rt9ihttfP4U','cdyCStygBh4','VmDnysHPYL0','B6kZ37hrj4s','6Hw66tKzXTo','gVFqsFMQ7UE',
 'qqTHrswRRwg','aL2LdgOql50','YrCuc9TZLsE','qSoHAA8BF8c','1wBxMKmRbfM','dlG8T8Tsei0',
 'ML8TqTuMNPQ','COAUrbgDq-o','GGjYU5RiKZA','9ZmTcxi-9to','FHxCtny-Aro','1HPdZxCnec8',
 '8_do6MmNIJc','GaAKI1zy3ts','5w6to4dYeOY','eu1tDSztBpU','hZWuIBGeS9k','50-DwHCxH-U',
 '8Q1Wzu16Sn0','i8ItIml9EdY','0Pg7Qqe1GHY','CjoYLiKV4bE','Rq_9lKeLux0','s0sqetxGxlI',
 's3J8tFqZhd0','fMad_iOL9O0','J0x5Di0dULU'
]
export function officialEpisode(id,season,n,rule){
 if(id!=='t64164'||season!==1||!Number.isInteger(n)||rule?.mode!=='all'||rule.blocked?.length!==0)return ''
 return episodes[n-1]||''
}

// A seek can report its target while the video is still buffering. Only
// release time samples to the progress tracker after the clock advances.
export function resumeGuard(start,retry,fail,clock=globalThis){
 let goal=Number.isSafeInteger(start)&&start>0&&start<86400?start:0
 let first,attempt=0,timer,waiting=false,held=false,paused=false
 function arm(){
  clock.clearTimeout(timer)
  if(!waiting||!goal||paused||held)return
  timer=clock.setTimeout(()=>{
   if(attempt++===0){
    first=undefined
    retry(goal)
    arm()
   }else{
    waiting=false
    fail()
   }
  },12000)
 }
 function cancel(){goal=0;arm()}
 return {
  pending:()=>goal,
  begin(){if(goal&&!waiting){waiting=true;arm()}},
  hold(on){if(held!==on){held=on;arm()}},
  pause(on){if(paused!==on){paused=on;arm()}},
  accept(t){
   if(!goal)return true
   if(!waiting||!Number.isFinite(t)||t<goal-4||t>goal+10)return false
   if(first===undefined||t<first)first=t
   if(t-first<.4||t<goal)return false
   cancel()
   return true
  },
  cancel
 }
}

const origin='https://www.youtube.com'
// Keep YouTube inside the sandboxed frame. No third-party scripts run in
// the account page. Only accept messages for this frame and this episode.
export function youtubePlayer(video,language='',start=0){
 if(!episodes.includes(video))throw Error('Unknown episode')
 const url=new URL('/embed/'+video,origin)
 // WatchPath handles the remote. Keep YouTube's video and attribution intact.
 url.search=new URLSearchParams({
  enablejsapi:1,controls:0,playsinline:1,rel:0,autoplay:1,origin:location.origin,
  ...(['ar','en','tr'].includes(language)?{cc_load_policy:1,cc_lang_pref:language}:{})
 })
 let frame,listener,timer,ready=false,state,muted,other=false,emit,failed=false,sought=false
 const guard=resumeGuard(start,goal=>{
  sought=true
  emit('resuming',true)
  invoke('loadVideoById',video,goal)
 },()=>{failed=true;invoke('pauseVideo');emit('error','resume')})
 function resume(){
  if(!ready||!guard.pending()||sought||state!==1)return
  sought=true
  invoke('seekTo',guard.pending(),true)
  emit('resuming',false)
 }
 function send(data){frame.contentWindow?.postMessage(JSON.stringify(data),origin)}
 function invoke(func,...args){send({event:'command',func,args})}
 function command(action,value){
  if(!ready||failed)return
  if(action==='seek'){
   guard.cancel()
   invoke('seekTo',value,true)
  }
  else if(action==='toggle')invoke(state===1||state===3?'pauseVideo':'playVideo')
  else if(action==='play')invoke('playVideo')
  else if(action==='pause')invoke('pauseVideo')
  else if(action==='mute')invoke('mute')
  else if(action==='unmute')invoke('unMute')
 }
 function connect(target,receive){
  frame=target;emit=receive
  function listen(){send({event:'listening',id:1,channel:'widget'})}
  let tries=0
  timer=setInterval(()=>{
   if(++tries>=60){clearInterval(timer);failed=true;emit('error',guard.pending()?'resume':'load');return}
   listen()
  },300)
  listener=e=>{
   if(failed||e.origin!==origin||e.source!==frame.contentWindow||!frame.isConnected||typeof e.data!=='string')return
   let msg
   try{msg=JSON.parse(e.data)}catch{return}
   if(msg?.event==='onReady'){
    clearInterval(timer);ready=true
    invoke('addEventListener','onError')
    emit('ready')
    guard.begin()
    resume()
    return
   }
   if(msg?.event==='onError'){
    clearInterval(timer);failed=true;guard.cancel();emit('error');return
   }
   if(!['initialDelivery','infoDelivery'].includes(msg?.event)||!msg.info)return
   const {videoData,playerState,currentTime,duration}=msg.info
   if(videoData?.video_id)other=videoData.video_id!==video
   if(other)return
   if(Number.isFinite(duration)&&duration>0)emit('duration',duration)
   if(typeof msg.info.muted==='boolean'&&muted!==msg.info.muted){
    muted=msg.info.muted;emit(muted?'mute':'unmute')
   }
   if(Number.isInteger(playerState)&&playerState!==state){
    state=playerState
    if(state===1){
     guard.pause(false)
     emit('play')
     resume()
    }
    if(state===2){guard.pause(true);emit('pause')}
    if(state===-1&&ready)emit('ready')
    if(state===3)emit('buffering',true)
    if(state===0)emit('ended')
   }
   if(guard.pending()&&(state===1||state===3)&&playerState!==undefined)emit('resuming',false)
   if(state===1&&Number.isFinite(currentTime)){
    const pending=guard.pending()
    if(!guard.accept(currentTime))return
    if(pending)emit('play')
    emit('time',currentTime)
   }
  }
  window.addEventListener('message',listener)
 }
 return {
  name:'YouTube',handlesResume:true,pending:guard.pending,hold:guard.hold,
  url:url.href,
  command,connect,
  clear(){guard.cancel();clearInterval(timer);window.removeEventListener('message',listener)}
 }
}
