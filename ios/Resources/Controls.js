// A session spans episode changes and retries. Never overlay cross-origin player controls.
function watchControls(stop,delay=10,saveDelay=()=>{}){
 let timer,deadline=0,retried=false,failed,frame,position=0,duration=0,output
 const bar=document.createElement('div')
 bar.className='wp-transport'
 bar.style.cssText='display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px 12px;background:#141820;color:#d4dbeb;font:13px system-ui'
 function control(tag,label){
  const node=document.createElement(tag)
  node.setAttribute('aria-label',label)
  node.style.cssText='font:600 13px system-ui;background:#272d39;border:1px solid #394251;border-radius:10px;color:white;min-height:42px;min-width:44px;width:auto;max-width:100%;padding:6px 10px;touch-action:manipulation;margin:0'
  bar.append(node);return node
 }
 function jump(n){
  if(!duration){output.textContent='Start playback to seek';return}
  position=Math.max(0,Math.min(duration-1,position+n))
  frame.contentWindow?.postMessage({source:'bingeapi_player_command',command:'seek',value:position},new URL(frame.src).origin)
  output.textContent=Math.floor(position/60)+':'+String(Math.floor(position%60)).padStart(2,'0')
 }
 for(const n of [-10,10]){
  const b=control('button',n<0?'Back 10 seconds':'Forward 10 seconds')
  b.textContent=n<0?'−10s':'+10s';b.onclick=()=>jump(n)
 }
 output=control('span','Double tap left or right to seek ten seconds')
 output.style.cssText='flex:1;min-width:90px;text-align:center;touch-action:manipulation;user-select:none;padding:12px 0;cursor:pointer'
 output.textContent='Double tap ‹ ›'
 let last=0,side=0
 output.onpointerup=e=>{
  const dir=e.clientX<output.getBoundingClientRect().left+output.offsetWidth/2?-1:1
  if(dir===side&&Date.now()-last<360){jump(dir*10);last=0}else last=Date.now()
  side=dir
 }
 const sleep=control('select','Sleep timer')
 for(const n of [0,15,30,45,60,90])sleep.add(new Option(n?'Sleep in '+n+' min':'Sleep off',n))
 const wait=control('select','Autoplay countdown')
 for(const n of [3,5,10,15,30])wait.add(new Option('Next in '+n+'s',n))
 wait.value=String([3,5,10,15,30].includes(delay)?delay:10)
 wait.onchange=()=>saveDelay(Number(wait.value))
 function clear(){deadline=0;clearTimeout(timer);clearTimeout(failed);document.removeEventListener('visibilitychange',check);bar.remove()}
 function check(){
  clearTimeout(timer)
  if(!deadline)return
  if(Date.now()>=deadline){deadline=0;clear();stop();return}
  timer=setTimeout(check,deadline-Date.now())
 }
 sleep.onchange=()=>{deadline=+sleep.value?Date.now()+60000*sleep.value:0;check()}
 document.addEventListener('visibilitychange',check)
 return {
  clear,seconds:()=>+wait.value,
  attach(stage,target,prev,series,automatic=false){
   document.addEventListener('visibilitychange',check)
   if(!deadline)sleep.value='0'
   if(!automatic)retried=false
   clearTimeout(failed);frame=target;duration=position=0
   output.textContent='Double tap ‹ ›'
   bar.querySelector('.prior')?.remove()
   if(prev){const b=control('button','Previous episode');b.textContent='‹ Prev';b.className='prior';b.onclick=prev;bar.prepend(b)}
   wait.hidden=!series
   if(!series)wait.style.display='none';else wait.style.display=''
   stage.after(bar)
  },
  event(event,n,reload){
   if(event==='play'||event==='ended')clearTimeout(failed)
   if(event==='duration'&&Number.isFinite(n)&&n>0&&n<86400)duration=n
   if(event==='time'&&Number.isFinite(n)&&n>=0&&n<=duration)position=n
   if(event==='error'&&!retried&&navigator.onLine!==false){
    retried=true;failed=setTimeout(()=>{if(frame?.isConnected)reload()},1800)
   }
  }
 }
}
