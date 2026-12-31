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
 // Keep a real button outside the cross-origin frame. Taps on video stay with the player.
 let playing=false,idle,root,hidden=false
 const reveal=document.createElement('button')
 reveal.type='button';reveal.textContent='Show controls'
 reveal.style.cssText='align-self:center;justify-self:center;margin:4px auto;padding:0 16px;min-height:44px;max-width:100%;color:white;background:#222833;border:1px solid #394251;border-radius:12px;font:600 13px system-ui;touch-action:manipulation'
 const style=document.createElement('style')
 style.textContent='.wp-quiet>.wp-transport,.wp-quiet>footer,.wp-quiet>.catalog-controls,.wp-quiet>#status{display:none!important}'
 function compact(on){
  hidden=on
  root?.classList.toggle('wp-quiet',on)
  reveal.style.display=on?'block':'none'
 }
 function schedule(){
  clearTimeout(idle)
  if(playing&&!hidden)idle=setTimeout(()=>{
   if(!playing||!frame?.isConnected||root.querySelector('select:focus, :focus-visible:not(iframe):not(.wp-close)')?.closest('.wp-transport,footer,.catalog-controls'))return
   compact(true)
  },3500)
 }
 function wake(e){
  if(e?.type==='pointermove'&&(e.pointerType!=='mouse'||e.target===reveal))return
  if(e?.target===reveal&&e.type!=='click')return
  if(hidden)compact(false)
  schedule()
 }
 reveal.onclick=()=>{wake();bar.querySelector('button')?.focus({preventScroll:true})}
 const events=['pointermove','pointerdown','keydown','focusin','focusout']
 function detach(){
  clearTimeout(idle)
  for(const name of events)root?.removeEventListener(name,wake)
  compact(false);style.remove();reveal.remove();playing=false
 }
 function clear(){detach();deadline=0;clearTimeout(timer);clearTimeout(failed);document.removeEventListener('visibilitychange',check);bar.remove()}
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
   detach();root=stage.parentElement
   stage.after(bar,reveal);root.append(style)
   for(const name of events)root.addEventListener(name,wake)
  },
  event(event,n,reload){
   if(event==='play'&&!playing){playing=true;schedule()}
   if(['pause','ended','error','waiting'].includes(event)){playing=false;wake()}
   if(event==='play'||event==='ended')clearTimeout(failed)
   if(event==='duration'&&Number.isFinite(n)&&n>0&&n<86400)duration=n
   if(event==='time'&&Number.isFinite(n)&&n>=0&&n<=duration)position=n
   if(event==='error'&&!retried&&navigator.onLine!==false){
    retried=true;failed=setTimeout(()=>{if(frame?.isConnected)reload()},1800)
   }
  }
 }
}

// The three players use this same end-of-episode card. The player frame
// remains untouched during playback, and only a confirmed end can start it.
function nextCountdown(controls){
 let timer=null,card,stopWhenHidden
 function stop(){
  clearInterval(timer);timer=null
  if(stopWhenHidden)document.removeEventListener('visibilitychange',stopWhenHidden)
  card?.remove();card=null
 }
 function start(label,advance,stage,preview){
  stop()
  if(document.hidden)return
  let seconds=controls.seconds()
  const cancel=()=>{stop();label.textContent='Autoplay cancelled'}
  const play=()=>{if(!card||document.hidden)return;stop();advance()}
  const compact=stage.clientWidth<370
  stopWhenHidden=()=>{if(document.hidden)cancel()}
  document.addEventListener('visibilitychange',stopWhenHidden)
  const node=(tag,txt,css)=>{
   const n=document.createElement(tag)
   if(txt)n.textContent=txt
   n.style.cssText=css||''
   return n
  }
  if(getComputedStyle(stage).position==='static')stage.style.position='relative'
  card=node('section','','position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:clamp(10px,3vw,28px);padding:12px 5%;isolation:isolate;overflow:auto;background:#0a0f16fa;color:white;z-index:3;text-align:left')
  card.className='wp-up-next';card.setAttribute('aria-label','Up next')
  if(preview.art){
   const img=node('img','','object-fit:cover;width:32%;max-width:290px;max-height:90%;border-radius:12px;box-shadow:0 12px 24px #0006')
   img.alt='';img.onerror=()=>img.remove();img.src=preview.art;card.append(img)
  }
  const copy=node('div','','min-width:0;max-width:440px;display:grid;gap:7px;margin-block:auto')
  const heading=node('b','','color:var(--accent,#c1fa65);font-size:13px')
  const title=node('strong',preview.title,'font-size:clamp(15px,2.6vw,26px);line-height:1.18;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere')
  title.dir='auto'
  const sub=node('span',[preview.label,preview.minutes>0?preview.minutes+' min':''].filter(Boolean).join(' · '),'font-size:13px;color:#c7cfdc')
  const actions=node('div','','display:flex;gap:8px;flex-wrap:wrap')
  for(const [text,fn] of [['Play now',play],[compact?'Cancel':'Cancel autoplay',cancel]]){
   const b=node('button',text,'min-height:40px;border:0;padding:7px 10px;width:auto;border-radius:10px;font:700 13px -apple-system,system-ui,sans-serif;background:'+(fn===play?'var(--accent,#c1fa65);color:#10150a':'#303947;color:#fff'))
   if(fn===cancel)b.setAttribute('aria-label','Cancel autoplay')
   b.onclick=fn;actions.append(b)
  }
  if(compact){copy.style.gap='4px';card.style.padding='6px 3%'}
  copy.append(heading,title,sub,actions);card.append(copy);stage.append(card)
  const update=()=>{heading.textContent='UP NEXT  ·  '+seconds+'s';label.textContent='Next episode in '+seconds+'s'}
  update()
  timer=setInterval(()=>{
   if(document.hidden){cancel();return}
   if(--seconds>0)update();else play()
  },1000)
 }
 return {start,stop}
}

// An authenticated player must get a fresh decision for each source. Secrets
// and the short-lived profile grant stay in the signed-in host.
function watchGate(request){
 let generation=0,interval,activePrompt
 function cancel(){
  generation++
  clearInterval(interval)
  activePrompt?.close()
 }
 function message(text,ask=false){
  return new Promise(resolve=>{
   const d=document.createElement('dialog'),title=document.createElement('strong'),input=document.createElement('input')
   if(ask)activePrompt=d
   d.style.cssText='width:min(440px,90%);border:1px solid #444e5b;border-radius:20px;background:#171c24;color:white;padding:24px;font:20px system-ui;margin:auto'
   title.textContent=text;d.append(title)
   const form=document.createElement('form');form.method='dialog';form.style.cssText='display:flex;gap:14px;flex-wrap:wrap;margin-top:20px'
   if(ask){
    input.type='password';input.inputMode='numeric';input.autocomplete='off';input.required=true;input.pattern='[0-9]{4}([0-9]{2})?';input.maxLength=6;input.placeholder='4 digits or existing 6-digit PIN';input.setAttribute('aria-label','Profile PIN')
    input.style.cssText='width:100%;padding:14px;background:#0b0e13;border:1px solid #56616e;color:white;font:20px system-ui;letter-spacing:4px'
    form.append(input)
   }
   for(const name of ask?['Unlock','Cancel']:['Close']){
    const b=document.createElement('button')
    b.textContent=b.value=name;b.formNoValidate=name!=='Unlock'
    b.style.cssText='min-height:46px;padding:10px 20px;border-radius:10px;color:#090b10;background:#c1fa65;font:600 18px system-ui'
    form.append(b)
   }
   d.append(form);document.body.append(d);d.onclose=()=>{if(activePrompt===d)activePrompt=null;d.remove();resolve(d.returnValue==='Unlock'?input.value:'')}
   d.showModal()
  })
 }
 async function check(title,slot,deny){
  cancel()
  const run=generation
  const call=async value=>{try{return await request(value)||{}}catch{return {}}}
  const probe=()=>call({op:'family-watch',slot,title})
  let r=await probe()
  while(run===generation&&(r.status==='required'||r.status==='wrong')){
   const pin=await message(r.status==='wrong'?'Incorrect PIN. Try again.':'Unlock this profile to watch',true)
   if(run!==generation)return false
   if(!pin){deny();return false}
   r=await call({op:'family-enter',slot,pin})
   if(r.status==='ok')r=await probe()
  }
  if(run!==generation)return false
  const refuse=async result=>{
   cancel();deny()
   await message(({blocked:'This title is unavailable for this profile.',cooldown:'Too many attempts. Try again in 15 minutes.',signin:'Sign in again to watch.'})[result.status]||'Unable to verify this profile. Reconnect and try again.')
  }
  if(r.status!=='ok'||r.permitted!==true){await refuse(r);return false}
  interval=setInterval(async()=>{
   const next=await probe()
   if(run===generation&&(next.status!=='ok'||next.permitted!==true))await refuse(next)
  },60000)
  return true
 }
 return {check,cancel}
}
