import {serverHistory} from './personalize.mjs?v=3513'
import {officialEpisode,youtubePlayer} from './youtube.mjs?v=3512'
import {serverRecovery} from './recovery.mjs?v=3513'

// BingeAPI's embed API accepts a preferred order, not a guaranteed source.
// Only serverchange identifies the active server. https://bingeapi.com/docs/
export const servers=[[0,'Automatic'],[80,'Sirius'],[85,'Markab'],[87,'Yildun'],[81,'Aldebaran'],[86,'Vega'],[96,'Canopus'],[95,'Regulus'],[84,'Wezen'],[93,'Mira'],[88,'Nashira'],[82,'Fomalhaut'],[94,'Tarazed'],[91,'Ogma'],[92,'Botein']]
export function tvSource(url,preferred,prompts=true){
 const src=new URL(url)
 for(const name of ['download','title','pause_overlay'])src.searchParams.set(name,'0')
 src.searchParams.set('skip',prompts?'1':'0')
 if(preferred&&servers.some(([id])=>id===preferred))src.searchParams.set('servers',preferred)
 return src.href
}
function clock(n){
 const s=Math.floor(n),pad=v=>String(v).padStart(2,'0')
 return (s>=3600?Math.floor(s/3600)+':':'')+Math.floor(s/60%60).toString().padStart(s>=3600?2:1,'0')+':'+pad(s%60)
}
function node(tag,text,cls){
 const el=document.createElement(tag)
 if(cls)el.className=cls
 if(text)el.textContent=text
 return el
}
function key(label,click){
 const b=node('button',label)
 b.onclick=click
 return b
}
function focus(el){el?.focus({preventScroll:true})}

export function tvControls(close,delay,saveDelay,subtitles,profile,memory){
 let video='',useYouTube=false,youtube
 let learned,automaticLoad=false,prompts=memory.prompts()
 let captions=memory.captions(!!subtitles.get())
 function youtubeSubtitles(){
  const languages=[['','Player default'],['ar','Arabic'],['en','English'],['tr','Turkish']]
  options(subs,'Subtitle preference','Reloads this episode. YouTube only shows available captions.',
   languages.map(([code,label])=>[label,()=>{if(captions!==code){
    if(code==='ar'&&!subtitles.get())subtitles.set('ara')
    memory.setCaptions(code);captions=code;reload()
   }},captions===code]),2)
 }
 const bar=node('div','','remote-bar'),row=node('div','','remote-row')
 const now=node('span'),end=node('span'),line=node('div','','remote-time')
 const seek=node('input'),active=node('span','','remote-active')
 seek.type='range';seek.min=0;seek.step=1;seek.setAttribute('aria-label','Seek')
 line.append(now,seek,end)
 bar.append(line,row)
 let root,frame,foot,status,menu,opener,prev,reload,series,ready,playing,muted,idle,sleep,minutes=0
 let preferred=0,attempt=0,position=0,duration=0,failed=false,buffering=false
 const recovery=serverRecovery(servers,id=>{
  if(!root.open||!frame.isConnected)return
  if(navigator.onLine===false){status.textContent='Offline. Reconnect and retry.';return}
  attempt=id
  // Reload through the same episode's profile gate and resume checkpoint.
  reload(true)
 })
 function hold(){
  const held=!!menu||document.hidden||root.classList.contains('video-focus')
  recovery.hold(held)
  youtube?.hold(held)
 }
 function command(command,value){
  if(youtube){if(failed)focus(foot.querySelector('button'));else youtube.command(command,value);return}
  if(failed&&!ready){focus(server);return}
  if(!ready){status.textContent='Waiting for the player. Choose Servers to try another.';return}
  frame.contentWindow?.postMessage({source:'bingeapi_player_command',command,value},'https://bingeapi.st')
 }
 function timeline(){
  seek.max=duration||1;seek.value=position
  now.textContent=clock(position);end.textContent=duration?clock(duration):'–:––'
  seek.setAttribute('aria-valuetext',now.textContent+' of '+end.textContent)
 }
 function jump(to){
  if(failed){focus(server);timeline();return}
  if(!duration){status.textContent='Waiting for video duration.';timeline();return}
  position=Math.max(0,Math.min(duration-1,to))
  learned?.event('seek');command('seek',position);timeline()
 }
 seek.oninput=()=>jump(+seek.value)
 const play=key('Play',()=>command('toggle'))
 function switchToBackup(){
  if(!video||!root.open||!frame.isConnected||youtube)return
  if(navigator.onLine===false){status.textContent='Offline. Reconnect and retry.';return}
  useYouTube=true;reload()
 }
 function chooseServer(){
  options(server,'Try a server first',
   'Automatic starts with the last working server for this video. WatchPath tries others if playback stalls.',
   servers.map(([id,name])=>[name,()=>{preferred=id;reload()},preferred===id]),3)
 }
 const server=key('Servers',()=>{
  if(!video)return chooseServer()
  options(server,'Playback source','WatchPath keeps your place when you switch.',[
   ['BingeAPI',()=>{if(youtube){useYouTube=false;reload()}else chooseServer()},!youtube],
   ['YouTube · Turkish',switchToBackup,!!youtube]
  ])
 })
 function nativeControls(){root.classList.add('video-focus');hold();focus(frame)}
 const subs=key('Subtitles',()=>youtube?youtubeSubtitles():options(subs,'Subtitle preference',
  'Reloads the video. Arabic availability depends on the server. OpenSubtitles timing may vary.',
  subtitles.modes.map(([v,name])=>[name,()=>{subtitles.set(v);captions=v?'ar':'';reload()},subtitles.get()===v])))
 function timer(){
  options(more,'Sleep timer','Stop playback after the selected time.',[0,15,30,45,60,90].map(n=>[n?n+' min':'Off',()=>{
   clearTimeout(sleep);minutes=n
   if(n)sleep=setTimeout(close,n*60000)
  },minutes===n]),3)
 }
 function countdown(){
  options(more,'Next episode countdown','Applies when autoplay is enabled.',[3,5,10,15,30].map(n=>[n+'s',()=>{delay=n;saveDelay(n)},delay===n]),3)
 }
 function skipOptions(){
  options(more,'Skip intro and credits','When timing data is available, BingeAPI shows skip buttons in the video. Use Video controls to reach them, then Back to return. Changing this setting reloads playback.',[
   ...[true,false].map(on=>[on?'Show prompts':'Hide prompts',()=>{
    if(on===prompts)return
    prompts=on;memory.setPrompts(on);reload()
   },on===prompts]),
   ['Video controls',nativeControls]
  ])
 }
 const more=key('More',()=>options(more,'Playback options','',[
  ['Start over',()=>youtube?reload(false,true):jump(0)],[muted?'Unmute':'Mute',()=>command(muted?'unmute':'mute')],
  ['Sleep · '+(minutes?minutes+' min':'Off'),timer],['Reload',()=>reload()],
  ...(prev?[['Previous episode',prev]]:[]),...(series?[['Countdown · '+delay+'s',countdown]]:[]),
  ...(youtube?[]:[['Video controls',nativeControls],['Skip prompts · '+(prompts?'On':'Off'),skipOptions]])
 ],2))
 row.append(play,key('−10s',()=>jump(position-10)),key('+10s',()=>jump(position+10)),server,subs,more)
 function dismiss(){
  if(!menu)return
  menu.remove();menu=null;root.classList.remove('side-menu');hold();focus(opener);wake()
 }
 function options(from,title,note,list,cols=1){
  opener=from;clearTimeout(idle)
  menu=node('section','','remote-menu');hold()
  menu.setAttribute('role','dialog');menu.setAttribute('aria-label',title)
  const panel=node('div'),grid=node('div','','remote-grid')
  grid.style.gridTemplateColumns='repeat('+cols+', minmax(0,1fr))'
  menu.dataset.cols=cols
  panel.append(node('h2',title))
  if(note)panel.append(node('p',note))
  list.forEach(([label,action,on])=>{
   const b=key(label,()=>{dismiss();action()})
   if(on!==undefined)b.setAttribute('aria-pressed',String(on))
   grid.append(b)
  })
  panel.append(grid,node('small','Arrows to move   ·   OK to choose   ·   Back to cancel'))
  if(youtube)root.classList.add('side-menu')
  menu.append(panel);root.append(menu)
  focus(grid.querySelector('[aria-pressed=true]')||grid.firstChild)
 }
 function wake(){
  clearTimeout(idle)
  root.classList.remove('quiet')
  if(playing&&!buffering&&!menu)idle=setTimeout(()=>{
   if(!playing||menu||!root.open||root.querySelector('.wp-up-next'))return
   root.classList.add('quiet')
   if(document.activeElement!==frame)focus(root)
  },5000)
 }
 function back(){
  if(menu){dismiss();return true}
  if(root.classList.contains('video-focus')||document.activeElement===frame){
   root.classList.remove('video-focus');hold();wake();focus(play);return true
  }
  return false
 }
 function keys(e){
  const k=e.key,el=document.activeElement
  e.stopPropagation()
  if(k==='Escape'||k==='Backspace'){e.preventDefault();if(!back())close();return}
  const arrows=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown']
  const enter=k==='Enter'||k===' '||k==='Select'
  if(menu){
   e.preventDefault()
   if(enter){if(!e.repeat&&menu.contains(el))el.click();return}
   const n=+menu.dataset.cols,items=[...menu.querySelectorAll('button')]
   if(!arrows.includes(k))return
   const b=items[items.indexOf(el)+[-1,1,-n,n][arrows.indexOf(k)]]
   if(b)b.focus()
   return
  }
  if(!frame?.isConnected)return
  const quiet=root.classList.contains('quiet')
  wake()
  if(['MediaPlayPause','MediaPlay','MediaPause'].includes(k)){
   e.preventDefault()
   if(quiet||el===root)focus(play)
   if(!e.repeat)command(k==='MediaPlayPause'?'toggle':k==='MediaPlay'?'play':'pause');return
  }
  if(!enter&&!arrows.includes(k))return
  e.preventDefault()
  if(enter){
   if(!e.repeat){
    const target=el.tagName==='BUTTON'&&root.contains(el)?el:play
    focus(target);target.click()
   }
   return
  }
  const step=k==='ArrowLeft'?-1:1
  if(quiet||el===root){
   if(k==='ArrowRight'||k==='ArrowLeft'){jump(position+10*step);focus(seek)}
   else focus(play)
   return
  }
  const up=root.querySelector('.wp-up-next')
  const buttons=area=>[...area.querySelectorAll('button')].filter(b=>b.offsetWidth&&!b.disabled)
  const lanes=[buttons(root.querySelector('header')),up?buttons(up):[],[seek],buttons(row),buttons(foot)].filter(a=>a.length)
  const i=lanes.findIndex(a=>a.includes(el))
  if(i<0){focus(play);return}
  const j=lanes[i].indexOf(el)
  if(k==='ArrowLeft'||k==='ArrowRight'){
   if(el===seek)jump(position+(e.repeat?30:10)*step)
   else focus(lanes[i][j+step])
  }else{
   const target=lanes[i+(k==='ArrowUp'?-1:1)]
   if(target)focus(target[Math.min(j,target.length-1)])
  }
 }
 function loading(){
  recovery.stop()
  youtube=null;learned=null
  document.removeEventListener('visibilitychange',hold)
  if(menu)dismiss()
  clearTimeout(idle)
  if(root){root.classList.remove('quiet','video-focus','youtube-source');bar.remove();active.remove()}
  ready=playing=failed=buffering=false
 }
 return {
  loading,seconds:()=>delay,
  clear(){loading();clearTimeout(sleep);root?.removeEventListener('keydown',keys)},
  attach(stage,target,previous,isSeries,automatic,again){
   root=stage.parentElement;frame=target;prev=previous;series=isSeries;reload=again
   root.classList.add('tv-player')
   root.tvBack=back
   root.addEventListener('keydown',keys)
   foot=root.querySelector('.catalog-controls');status=foot.firstChild
   const head=root.querySelector('header')
   head.lastChild.before(active)
   automaticLoad=automatic
   if(!automatic)attempt=preferred
   active.textContent=attempt?'Trying '+servers.find(([id])=>id===attempt)[1]:'Auto'
   if(automatic)status.textContent='Switching servers…'
   frame.tabIndex=-1
   stage.after(bar)
   duration=position=0;muted=false;timeline()
   play.textContent='Play';focus(play)
  },
  source(id,season,n,resumeAt){
   const nextVideo=officialEpisode(id,season,n,profile?.())
   // Retry, subtitles and source changes stay on this episode. Each new one starts on BingeAPI.
   if(!nextVideo||video!==nextVideo)useYouTube=false
   video=nextVideo
   if(useYouTube){
    youtube=youtubePlayer(video,captions,resumeAt)
    root.classList.add('youtube-source')
    active.textContent='YouTube'
    if(youtube.pending()){
     position=resumeAt;timeline()
     status.textContent='Resuming at '+clock(position)+'…'
    }else status.textContent='Opening YouTube · Turkish audio'
   }else{
    learned=serverHistory(servers,memory,[id,season,n].join('-'))
    if(!automaticLoad&&!preferred&&learned.preference){
     attempt=learned.preference
     active.textContent='Last played · '+servers.find(([id])=>id===attempt)[1]
    }else if(video&&!attempt)active.textContent='BingeAPI'
    if(resumeAt){position=resumeAt;timeline()}
   }
   server.textContent=video?'Source':'Servers'
   return youtube
  },
  monitor(fail,automatic){
   document.addEventListener('visibilitychange',hold)
   hold()
   if(youtube)return
   recovery.start(attempt,automatic,fail,video?switchToBackup:null)
  },
  configure(target){if(!youtube)target.src=tvSource(target.src,attempt,prompts)},
  failure(message){
   failed=true;playing=false;play.textContent='Play';wake()
   const note=youtube?'YouTube unavailable. Retry or switch source.':recovery.failure(message)
   if(!menu&&root.open&&document.activeElement!==frame){
    if(youtube)queueMicrotask(()=>{if(root.open&&failed)focus(foot.querySelector('button'))})
    else focus(server)
   }
   if(youtube&&message==='resume'){
    foot.append(key('Start over',()=>reload(false,true)))
    return 'Saved at '+clock(youtube.pending())+'. Retry or choose Source.'
   }
   return note
  },
  event(event,value){
   ready=true
   learned?.event(event,value)
   if(event==='resuming'){
    buffering=true;wake()
    status.textContent=(value?'Retrying at ':'Resuming at ')+clock(youtube.pending())+'…'
    return
   }
   if(youtube&&event==='ready'&&!playing&&!youtube.pending())status.textContent='Press Play · YouTube · Turkish audio'
   const progressed=!youtube&&recovery.event(event,value)
   if(progressed&&(failed||buffering)){
    failed=buffering=false;playing=true;play.textContent='Pause'
    foot.querySelector('button').hidden=true
    status.textContent='BingeAPI';wake()
   }
   if(event==='serverchange'&&typeof value==='string'){
    active.textContent=value.slice(0,32)
    if(!playing)status.textContent='Connecting…'
   }
   if(event==='duration'&&Number.isFinite(value)&&value>0&&value<86400){duration=value;timeline()}
   if(['time','seek'].includes(event)&&Number.isFinite(value)&&value>=0&&value<=86400){position=value;timeline()}
   if(event==='mute'||event==='unmute')muted=event==='mute'
   if(event==='play'&&!failed)buffering=false
   if(failed)return
   if(['play','pause','ended'].includes(event)){
    playing=event==='play';play.textContent=playing?'Pause':'Play'
    if(!playing)status.textContent=event==='pause'?'Paused':'Finished'
    wake()
    if(event==='ended')queueMicrotask(()=>{if(!menu)focus(root.querySelector('.wp-up-next button'))})
   }
   if(event==='buffering'){
    buffering=value===true
    status.textContent=youtube?'Buffering…':video&&buffering?'Buffering… WatchPath will switch source if needed.':buffering?'Buffering… WatchPath will switch servers if needed.':'BingeAPI'
    wake()
   }
  }
 }
}
