// Each provider returns playable sources on demand. Only full media can update progress.
const watchPlayer = (() => {
function nextCountdown(controls){
 let timer=null
 function stop(){
  if(timer!==null)clearInterval(timer)
  timer=null
 }
 function start(label,button,advance){
  stop()
  let seconds=controls.seconds()
  const cancel=()=>{stop();button.hidden=true;label.textContent='Autoplay cancelled'}
  button.hidden=false
  button.onclick=cancel
  const update=()=>{label.textContent='Next episode in '+seconds+'s'}
  update()
  timer=setInterval(()=>{
   if(document.hidden){cancel();return}
   if(--seconds>0){update();return}
   stop();button.hidden=true;advance()
  },1000)
 }
 return {start,stop}
}
// Save positions independently from watched flags. Never let the initial zero
// from a loading iframe erase the checkpoint before the seek is acknowledged.
function trackPosition(frame,origin,start,save,finish,status){
 let goal=Number.isSafeInteger(start)&&start>0&&start<86400?start:0
 let sample=0,carry=0
 let playing=false,duration=0,tries=0,last=-1,marked=false,ended=false
 function seek(){
  if(!goal||!playing||!duration)return
  if(goal>=duration){goal=0;return}
  frame.contentWindow.postMessage({source:'bingeapi_player_command',command:'seek',value:goal},origin)
  tries++
 }
 return (event,value)=>{
  if(event==='duration'&&Number.isFinite(value)&&value>0&&value<86400){
   duration=value;if(!tries)seek()
  }
  if(event==='play'){playing=true;ended=false;if(!tries)seek()}
  if(event==='pause'){playing=false;sample=0;save(null,true)}
  if(event==='ended'&&!ended&&duration&&!goal&&last>=duration*.9){
   ended=true;playing=false;save(0,true,duration);return true
  }
  if(event!=='time'||!playing||!duration||!Number.isFinite(value)||value<0||value>duration+1)return
  if(goal){
   if(Math.abs(value-goal)>5){
    if(tries<3)seek()
    else status('Could not resume automatically. Seek to '+formatClock(goal)+' to continue.')
    return
   }
   status("BingeAPI");goal=0
  }
  const sec=Math.floor(value)
  if(sec===last||sec===0)return
  // Credit elapsed playback, excluding pauses, large seeks and long gaps.
  const tick=Date.now(),wall=(tick-sample)/1000,step=sec-last
  if(sample&&wall>0&&wall<=30&&step>0&&step<=wall*2.25+1)carry+=Math.min(wall,step*2)
  const elapsed=Math.floor(carry)
  carry-=elapsed;sample=tick
  last=sec
  const complete=value>=duration*.9
  const nearEnd=duration-value<=Math.min(10,duration*.02)
  save(nearEnd?0:sec,nearEnd||(!marked&&complete),duration,elapsed)
  if(complete&&!marked){marked=true;finish()}
 }
}
function formatClock(n){
 return (n>=3600?Math.floor(n/3600)+':':'')+String(Math.floor(n/60)%60).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
}
 const origin='https://bingeapi.st'
 const optIn=new URLSearchParams(location.search).get('player')==='bingeapi'
 function binge(x){
  if(!optIn||x.upcoming)return []
  const id=guide[x.id]?.im?.[0]
  if(!/^tt[0-9]+$/.test(id))return []
  const count=totals[x.id]
  if(!count)return x.type==='Series'?[]:[{type:'binge',kind:'Movie',path:'movie/'+id}]
  return Array.from({length:count},(_,i)=>{
   const n=i+1
   const pair=epName(x,n).match(/^S(\d+) E(\d+)$/)
   const season=pair?.[1]||x.id.match(/-season-(\d+)$/)?.[1]||1
   return {type:'binge',kind:'Series',episode:n,path:x.id.startsWith('lib-')?libraryEpisodePath(x,n):'tv/'+id+'/'+season+'/'+(pair?.[2]||n)}
  })
 }
 const providers = [
  binge,
  (x,m) => /^[\w-]{11}$/.test(m.video || '') ? [{
   kind:m.preview?'Preview':'Trailer', type:'youtube', video:m.video,
   external:'https://www.youtube.com/watch?v='+m.video
  }] : []
 ]
 const style=document.createElement('style')
 style.textContent=`
 .film .wp-play{display:inline-flex;align-items:center;gap:7px;margin:10px 6px 0 0;padding:10px 14px;background:var(--green);color:#11160d;border:none;border-radius:10px;font-size:14px}
 .wp-play svg{width:14px;height:14px;fill:currentColor}
 .film .wp-play+.wp-play{background:transparent;color:#eee;border:1px solid #566070}
 #wp-screen .wp-status{flex:1;min-width:100px}
 #wp-screen{padding:0;width:min(940px,95vw,140dvh);max-width:96vw;max-height:95dvh;background:#13161d;line-height:1.4;box-shadow:0 24px 100px #000b}
 #wp-screen::backdrop{background:#05070aec;backdrop-filter:blur(8px)}
 #wp-screen .wp-bar{display:flex;align-items:center;gap:14px;padding:16px 20px}
 #wp-screen .wp-head{min-width:0;flex:1}
 #wp-screen .wp-kind{color:var(--green);font-size:11px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase}
 #wp-screen h2{margin:4px 0 0;font-size:clamp(16px,2vw,22px);overflow-wrap:anywhere}
 #wp-screen .wp-close{border-radius:50%;width:40px;height:40px;font:24px/1 Arial;flex:none;padding:0;justify-content:center;background:#252932}
 #wp-screen .wp-stage{aspect-ratio:16/9;position:relative;background:black}
 #wp-screen iframe,#wp-screen video{position:absolute;inset:0;width:100%;height:100%;border:0}
 #wp-screen footer{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding:15px 20px;color:#b9bfca;font-size:13px}
 #wp-screen footer:empty{display:none}
 #wp-screen a{color:var(--green);text-decoration:none;font-weight:bold}
 #wp-screen a:hover{text-decoration:underline}
 #wp-screen select{width:auto;margin:0;padding:8px}
 @media(max-width:600px){#wp-screen .wp-bar,#wp-screen footer{padding:13px 14px}#wp-screen{border-radius:14px}.film .wp-play{font-size:13px;padding:10px}}
 @media(orientation:landscape) and (max-height:530px){#wp-screen{width:116dvh}#wp-screen .wp-bar,#wp-screen footer{padding:6px 12px}}
 `
 document.head.append(style)
 function open(x,sources,source,trigger){
  const d=document.createElement('dialog')
  d.id='wp-screen'
  d.setAttribute('aria-labelledby','wp-name')
  d.innerHTML='<div class="wp-bar"><div class="wp-head"><div class="wp-kind"></div><h2 id="wp-name"></h2></div><button type="button" autofocus class="wp-close" aria-label="Close player">×</button></div><div class="wp-stage"></div><footer></footer>'
  const stage=d.querySelector('.wp-stage'), foot=d.querySelector('footer')
  const title=displayTitle(x.title)
  d.querySelector('h2').textContent=title
  d.querySelector('button').onclick=()=>d.close()
  d.onclick=e=>{if(e.target===d){
   const r=d.getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()
  }}
  let dispose=()=>{}
  const controls=watchControls(()=>d.close(),Number(deviceStore.getItem('wp:delay')),v=>saveActivity('delay',v))
  function show(s,automatic=false){
   dispose()
   stage.replaceChildren()
   foot.replaceChildren()
   d.querySelector('.wp-kind').textContent=s.kind+(s.episode?' · '+([epName(x,s.episode),episodeTypes.path(x,s.episode)].filter(Boolean).join(' · ')):'')
   if(s.type==='youtube'){
    const frame=document.createElement('iframe')
    frame.title=title+' '+s.kind
    frame.allow='autoplay; fullscreen; picture-in-picture; encrypted-media'
    frame.allowFullscreen=true
    frame.referrerPolicy='strict-origin-when-cross-origin'
    frame.src='https://www.youtube-nocookie.com/embed/'+s.video+'?autoplay=1&playsinline=1&rel=0'
    stage.append(frame)
    const a=document.createElement('a')
    a.href=s.external;a.target='_blank';a.rel='noopener noreferrer'
    a.textContent='Open on YouTube ↗'
    foot.append('Playback unavailable?',a)
    return
   }
   const select=document.createElement('select')
   if(s.episode){
    select.setAttribute('aria-label','Choose episode')
    for(const item of sources)select.add(new Option(([epName(x,item.episode),episodeTypes.path(x,item.episode)].filter(Boolean).join(' · ')),item.episode,false,item===s))
    select.onchange=()=>{show(sources[select.selectedIndex]);foot.querySelector('select').focus()}
    foot.append(select)
    const next=sources.find(item=>item.episode>s.episode&&!episodes(x).includes(item.episode))
    if(next){
     const b=document.createElement('button')
     b.textContent='Next episode →';b.onclick=()=>show(next);foot.append(b)
    }
   }
   if(s.type==='binge'){
    const frame=document.createElement('iframe')
    const status=document.createElement('span')
    status.className='wp-status'
    status.setAttribute('role','status')
    status.textContent='Loading BingeAPI…'
    const retry=document.createElement('button')
    retry.textContent='Reload player'
    retry.onclick=()=>show(s)
    retry.hidden=true
    const countdown=nextCountdown(controls),cancel=document.createElement('button')
    cancel.textContent='Cancel';cancel.hidden=true
    foot.append(status,retry,cancel)
    const key='wp:resume:'+x.id+':'+(s.episode||0)
    const flush=()=>savePlayback(x.id,s.episode||0,null,true)
    const remember=(seconds,force,length,elapsed)=>savePlayback(x.id,s.episode||0,seconds,force,length,elapsed)
    function mark(){
     if(s.episode){
      if(!episodes(x).includes(s.episode))markEpisode(x.id,s.episode)
     }else if(!watched.has(x.id)){
      complete(x.id,true);commit()
      if($('whole'))$('whole').textContent='Mark unwatched'
      if($('skipArea'))$('skipArea').innerHTML=''
     }
     status.textContent='Marked watched'
    }
    const track=trackPosition(frame,origin,(s.episode?episodes(x).includes(s.episode):watched.has(x.id))?0:Number(deviceStore.getItem(key)),remember,mark,msg=>status.textContent=msg)
    const timeout=setTimeout(()=>{status.textContent='If playback stalls, reload the player.';retry.hidden=false},22000)
    function receive(e){
     if(e.origin!==origin||!frame.contentWindow||e.source!==frame.contentWindow||e.data?.source!=='bingeapi_player')return
     const {event,info}=e.data
     controls.event(event,info,()=>show(s,true))
     if(event==='error'){
      status.textContent='Source error. Try another server or reload.'
      retry.hidden=false
      clearTimeout(timeout)
     }
     if(event==='play'){
      clearTimeout(timeout)
      status.textContent='BingeAPI'
      retry.hidden=true
     }
     if(event==='play'||event==='error'){countdown.stop();cancel.hidden=true}
     if(track(event,info)&&s.episode&&deviceStore.getItem('wp:auto')==='1'){
      const next=sources.find(v=>v.episode>s.episode&&!episodes(x).includes(v.episode))
      if(next)countdown.start(status,cancel,()=>{if(d.open)show(next)})
     }
    }
    frame.title=title+' · '+(s.episode?([epName(x,s.episode),episodeTypes.path(x,s.episode)].filter(Boolean).join(' · ')):'Movie')
    frame.allow='autoplay; fullscreen; picture-in-picture; encrypted-media'
    frame.allowFullscreen=true
    frame.referrerPolicy='strict-origin'
    frame.src=origin+'/embed/'+s.path+'?color=c1fa65&autoplay=1&resume=0&episodes=0&next=0&autonext=0'
    window.addEventListener('message',receive)
    dispose=()=>{countdown.stop();flush();clearTimeout(timeout);window.removeEventListener('message',receive);frame.remove()}
    stage.append(frame)
    controls.attach(stage,frame,s.episode>1?()=>show(sources[s.episode-2]):null,!!s.episode,automatic)
    return
   }
   const v=document.createElement('video')
   v.controls=v.playsInline=v.autoplay=true
   const key='wp:resume:'+x.id+':'+(s.episode||0)
   let finished=false,last=0,tick=0
   v.onloadedmetadata=()=>{
    const t=Number(deviceStore.getItem(key))
    if(t>0 && t<v.duration*.9)v.currentTime=t
   }
   const save=()=>{
    if(!v.currentTime||finished||!Number.isFinite(v.duration)||!v.duration)return
    if(v.currentTime>=v.duration*.9){
     finished=true
     savePlayback(x.id,s.episode||0,0,true,v.duration)
     if(s.episode){
      if(!episodes(x).includes(s.episode))markEpisode(x.id,s.episode)
     }else if(!watched.has(x.id)){
      complete(x.id,true);commit()
      if($('whole'))$('whole').textContent='Mark unwatched'
      if($('skipArea'))$('skipArea').innerHTML=''
     }
     trigger.textContent='Play again'
    }else savePlayback(x.id,s.episode||0,Math.floor(v.currentTime),false,v.duration)
   }
   v.onseeking=v.onpause=()=>{tick=0}
   v.ontimeupdate=()=>{
    if(!v.seeking&&!v.paused&&Math.abs(v.currentTime-last)>=1){
     const now=Date.now(),dt=Math.floor((now-tick)/1000)
     if(tick&&dt>0&&dt<=30)recordViewing('path-'+x.id,dt)
     tick=now;last=v.currentTime;save()
    }
   }
   v.onended=save
   v.onerror=()=>foot.prepend('Could not load this video. ')
   dispose=()=>{savePlayback(x.id,s.episode||0,null,true);v.onerror=v.ontimeupdate=v.onended=v.onloadedmetadata=null;v.pause();v.removeAttribute('src');v.load()}
   stage.append(v);v.src=s.url
  }
  d.onclose=()=>{
   controls.clear();dispose();d.remove()
   if(source.type==='binge')draw()
   if(source.type==='binge'&&trigger.parentElement){
    const host=trigger.parentElement
    attach(host,x,detailsById[x.id],false)
    host.querySelector('button')?.focus({preventScroll:true})
   }else trigger.focus({preventScroll:true})
  }
  document.body.append(d);d.showModal();show(source)
 }
 function attach(host,x,m,target){
  const sources=providers.flatMap(resolve=>resolve(x,m)||[])
  const full=sources.filter(s=>(s.type==='binge'||(s.type==='video'&&/^https:\/\//.test(s.url)))&&(!target||!totals[x.id])&&
   (totals[x.id]?Number.isInteger(s.episode)&&s.episode>=1&&s.episode<=totals[x.id]:!s.episode))
  const trailer=sources.find(s=>s.type==='youtube')
  if(!full.length&&!trailer)return
  host.replaceChildren()
  function action(label,resolve){
   const b=document.createElement('button')
   b.type='button';b.className='wp-play'
   b.innerHTML='<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M3 1.5v13L14 8z"/></svg>'
   b.append(label)
   b.onclick=async()=>{
    if(resolve().type==='binge'&&accountId){
     b.disabled=true
     try{await Promise.race([exchange(),new Promise(r=>setTimeout(r,1800))])}
     finally{b.disabled=false}
     if(!b.isConnected||!$('modal').open||$('wp-screen'))return
    }
    open(x,full,resolve(),b)
   }
   if(resolve().type==='binge')b.title='Play via BingeAPI'
   host.append(b)
  }
  if(full.length){
   const pick=()=>full.find(s=>s.episode&&!episodes(x).includes(s.episode)&&s.episode===Number(deviceStore.getItem('wp:last:'+x.id))&&Number(deviceStore.getItem('wp:resume:'+x.id+':'+s.episode))>0)||full.find(s=>!s.episode||!episodes(x).includes(s.episode))||full[0]
   const label=()=>{
    const s=pick(),t=(s.episode?episodes(x).includes(s.episode):watched.has(x.id))?0:Number(deviceStore.getItem('wp:resume:'+x.id+':'+(s.episode||0)))
    return (t?'Resume':s.episode?'Watch':'Watch now')+(s.episode?' '+([epName(x,s.episode),episodeTypes.path(x,s.episode)].filter(Boolean).join(' · ')):'')+(t?' · '+formatClock(t):'')
   }
   action(label(),pick)
   const btn=host.querySelector('button')
   host.updateResume=()=>{btn.lastChild.textContent=label()}
  }
  if(trailer)action('Watch '+trailer.kind.toLowerCase(),()=>trailer)
 }
 window.addEventListener('wp-position',()=>$('wp-media')?.updateResume?.())
 return {attach,addProvider:resolve=>providers.unshift(resolve)}
})()
