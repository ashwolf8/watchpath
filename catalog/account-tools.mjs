import {metadata} from './metadata.mjs?v=3490'
// The parent owns the signed-in session. No access or refresh token is sent into the catalog.
const waiting=new Map()
let requestId=0
window.watchReply=(id,result)=>waiting.get(id)?.(result)
addEventListener('message',e=>{
 if(e.source===parent&&e.origin===location.origin&&e.data?.action==='reply')window.watchReply(e.data.id,e.data.result)
})
export function privateRequest(send,value){
 const id=++requestId
 return new Promise(resolve=>{
  const timeout=setTimeout(()=>window.watchReply(id,{status:'offline'}),30000)
  waiting.set(id,r=>{waiting.delete(id);clearTimeout(timeout);resolve(r)})
  send({action:'private',value,id})
 })
}
export function accountTools({el,btn,send,app,personal,panel,field,note,select,write}){
 const {current,people,dismissed={},connected}=personal
 function request(value){return privateRequest(send,value)}
 const message=r=>({managed:'Use Parental controls to change a managed PIN.',missing:'Sync this new profile first, then try again.',conflict:'Settings changed. Reopen controls to refresh.',owner:'Set the owner PIN on Main first.',lock:'Choose Set PIN to protect this viewing level.',wrong:'Incorrect PIN. Try again.',required:'Enter the current PIN.',invalid:'Check the details and try again.',limit:'Limit reached. Please try again later.',cooldown:'Too many attempts. Try again in 15 minutes.'}[r?.status]||'Could not connect. Check your connection and sign-in, then retry.')
 function code(fresh=false){
  const input=el('input');input.type='password';input.inputMode='numeric';input.autocomplete='off';input.maxLength=fresh?4:6
  input.pattern=fresh?'[0-9]{4}':'[0-9]{4}([0-9]{2})?';input.required=true;input.placeholder=fresh?'4 digits':'4 digits or existing 6-digit PIN';return input
 }
 async function enter(slot,b){
  if(!connected){write('switch',slot);return}
  b.disabled=true
  const r=await request({op:'enter',slot})
  b.disabled=false
  if(r.status==='required')pins(slot,true,true)
  else if(r.status!=='ok')panel('Switch profile').body.append(note(message(r)))
 }
 function pins(slot,locked,entering=false){
  const {d,body}=panel(entering?'Unlock '+people[slot].name:'Profile PIN')
  const pin=code(),replacement=code(true),again=code(true),status=note()
  if(locked)body.append(field('Current PIN',pin))
  if(!entering)body.append(field('New 4-digit PIN',replacement),field('Confirm PIN',again),note('This PIN is checked when switching to this profile. It does not encrypt local data or sign out an active device. Keep your PIN somewhere safe.'))
  const buttons=[]
  function action(label,op){
   const b=btn(label,async()=>{
    if(locked&&!pin.reportValidity())return
    if(op==='set'){
     if(!replacement.reportValidity()||!again.reportValidity())return
     if(replacement.value!==again.value){status.textContent='The new PINs don’t match.';return}
    }
    buttons.forEach(v=>v.disabled=true);status.textContent='Checking…'
    const r=await request({op,slot,pin:pin.value,replacement:op==='set'?replacement.value:''})
    pin.value='';buttons.forEach(v=>v.disabled=false)
    if(r.status!=='ok'){status.textContent=message(r);return}
    body.replaceChildren(note(op==='remove'?'PIN removed.':'PIN saved for this profile.'),btn('Done',()=>d.close(),'primary'))
   },op==='remove'?'':'primary')
   buttons.push(b);body.append(b)
  }
  body.append(status)
  action(entering?'Unlock':locked?'Change PIN':'Set PIN',entering?'enter':'set')
  if(locked&&!entering)action('Remove PIN','remove')
  ;(locked?pin:replacement).focus()
 }
 async function familyEditor(slot,resume){
  const {d,body}=panel('Parental controls · '+people[slot].name)
  const status=note('Checking access…')
  body.append(status)
  const info=await request({op:'family-info',slot})
  if(!d.open)return
  if(info.status!=='ok'){status.textContent=message(info);return}
  const owner=slot==='main',first=!info.ownerLocked
  if(first&&!owner){
   status.textContent='Set a four-digit owner PIN on the main profile first.'
   body.append(btn('Set owner PIN',()=>{d.close();familyEditor('main',slot)},'primary'))
   return
  }
  const secret=code(),newPin=code(true),again=code(true)
  const options=[['family','Family · G, TV-Y, TV-Y7, TV-G'],['teen','Up to PG-13 · includes PG and TV-PG'],['older','Up to TV-14 · includes PG-13'],['all','All titles, including unrated'],['only','Approved titles only']]
  const mode=select(options,info.mode),blocked=new Set(info.blocked),approved=new Set(info.approved)
  const ownerView=select([['open','No PIN to watch'],['locked','Require owner PIN to watch']],info.locked?'locked':'open')
  const choices=owner
   ?select([['keep','Keep owner PIN'],['set',first?'Set owner PIN':'Change owner PIN']],first?'set':'keep')
   :select([['keep',info.locked?'Keep existing PIN':'Leave unlocked'],['set',info.locked?'Change PIN':'Set PIN'],...(info.locked?[['remove','Remove PIN']]:[])],'keep')
  body.replaceChildren(note(owner?'The owner PIN is always required to change parental controls.':'These rules apply to signed-in playback on this profile, including TV.'))
  if(!info.guarded)body.append(note('Turning on family controls starts other profiles in Approved only. Configure each viewer before they watch.'))
  const picker=personal.choiceField||field
  let exceptions
  if(owner){
   body.append(picker('Watching as owner',ownerView))
   ownerView.onchange=updateLock
  }else{
   const area=el('div'),title=el('h3'),query=el('input'),hits=el('div'),list=el('div'),labels=new Map()
   const group=()=>mode.value==='only'?approved:blocked
   query.type='search';query.placeholder='Movie, series or anime'
   let version=0
   const draw=()=>{
    version++;hits.replaceChildren();list.replaceChildren()
    title.textContent=(mode.value==='only'?'Approved titles':'Blocked titles')+' · '+group().size
    for(const id of group()){
     const b=btn('Remove · '+(labels.get(id)||id),()=>{group().delete(id);draw();updateLock()})
     list.append(b)
     if(!labels.has(id))metadata('detail',{id},'en').then(r=>{
      if(r.title){labels.set(id,r.title);b.textContent='Remove · '+r.title}
     }).catch(()=>{})
    }
   }
   const find=async()=>{
    const term=query.value.trim(),turn=++version
    if(!term)return
    hits.replaceChildren(note('Searching…'))
    const data=await Promise.allSettled(['movie','tv'].map(kind=>metadata('search',{kind,query:term,page:1},'en')))
    if(turn!==version)return
    hits.replaceChildren()
    for(const res of data)if(res.status==='fulfilled')for(const item of res.value.items.slice(0,5)){
     const id=item.id
     if(!/^[mt][1-9]\d{0,8}$/.test(id))continue
     const text=(item.title||item.original)+' · '+(id[0]==='m'?'Movie':'Series')+' '+(item.date||'').slice(0,4)
     hits.append(btn((mode.value==='only'?'Approve · ':'Block · ')+text,()=>{
      labels.set(id,text);blocked.delete(id);approved.delete(id);group().add(id);query.value='';draw();updateLock()
     }))
    }
    if(!hits.childElementCount)hits.append(note('No results. Try a different title.'))
   }
   query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();find()}}
   mode.onchange=()=>{draw();updateLock()}
   hits.className=list.className='family-results'
   area.append(title,field('Find a title',query),btn('Search titles',find),hits,list)
   body.append(picker('Viewing limit',mode))
   exceptions=area
   draw()
  }
  const lock=picker(owner?'Owner PIN settings':'Profile lock',choices),hint=note()
  const change=el('div',null,'pin-fields')
  change.append(field(owner?'New 4-digit owner PIN':'New 4-digit profile PIN',newPin),field('Confirm new PIN',again))
  const needsPin=()=>!owner&&(['teen','older'].includes(mode.value)||(mode.value==='all'&&blocked.size>0))
  const viewingLocked=()=>owner?ownerView.value==='locked':choices.value==='set'||(choices.value==='keep'&&info.locked)
  let autoLock=false
  function updateLock(){
   const required=needsPin()
   const remove=choices.querySelector('option[value="remove"]')
   if(remove)remove.disabled=required
   if(required&&!info.locked){
    if(choices.value==='keep')autoLock=true
    choices.value='set'
   }else if(autoLock){
    choices.value='keep';autoLock=false
    newPin.value=again.value=''
   }else if(required&&choices.value==='remove')choices.value='keep'
   lock.hidden=first||(required&&!info.locked)
   change.hidden=choices.value!=='set'
   hint.textContent=mode.value==='all'&&!viewingLocked()?'Anyone on a signed-in device can switch to this profile and watch all titles.':
    owner?'Enter the owner PIN when switching to this profile.':
    required?(mode.value==='all'?'This profile has blocked titles. ':'Titles without a US rating are blocked. ')+
     (info.locked?'A profile PIN is required.':'Set a 4-digit profile PIN to use this viewing limit.'):
    mode.value==='all'?'A profile PIN will be required when switching to this profile.':
    mode.value==='only'?'Only the titles you approve below can be watched.':'Family allows G, TV-Y, TV-Y7 and TV-G. Unrated titles are blocked.'
   if(personal.choiceField)choices.dispatchEvent(new Event('refresh'))
  }
  choices.onchange=updateLock
  updateLock()
  body.append(hint)
  if(!first)body.append(field('Owner PIN',secret))
  body.append(lock,change)
  status.textContent=''
  function error(text,input){
   status.textContent=text
   if(input)input.focus()
   else status.scrollIntoView({block:'nearest'})
  }
  const save=btn('Save controls',async()=>{
   if(save.disabled)return
   if(!first&&!secret.checkValidity())return error('Enter your current owner PIN.',secret)
   if(choices.value==='set'){
    if(!newPin.checkValidity())return error('Enter a new 4-digit PIN.',newPin)
    if(!again.checkValidity()||newPin.value!==again.value)return error('The PINs do not match.',again)
   }
   if(approved.size+blocked.size>200)return error('Keep up to 200 title exceptions per profile.')
   const selected=owner?'all':mode.value
   const locked=viewingLocked()
   const limits={mode:selected,blocked:[...blocked],approved:[...approved]}
   if(owner)limits.ownerViewLock=locked
   status.textContent='Saving…'
   body.inert=true;save.disabled=true
   const pending=request({op:'family-save',slot,pin:secret.value,replacement:choices.value==='set'?newPin.value:choices.value==='remove'?'':null,...limits,revision:info.revision})
   secret.value=newPin.value=again.value=''
   const r=await pending
   if(!d.open)return
   if(r.status!=='ok'){
    body.inert=false;save.disabled=false
    return error(message(r),r.status==='wrong'?secret:null)
   }
   status.textContent='Checking saved controls…'
   const saved=await request({op:'family-info',slot})
   if(!d.open)return
   body.inert=false
   if(saved.status!=='ok'||!saved.ownerLocked||saved.mode!==selected||saved.locked!==locked||
      ['blocked','approved'].some(k=>JSON.stringify(saved[k])!==JSON.stringify(limits[k]))){
    const reopen=btn('Review controls',()=>{d.close();familyEditor(slot,resume)},'primary')
    body.replaceChildren(note('Could not confirm the saved settings. Review this profile before continuing.'),reopen)
    reopen.focus();return
   }
   const done=btn(resume?'Continue to '+people[resume].name:'Done',()=>{d.close();if(resume)familyEditor(resume)},'primary')
   const label=owner?'Owner':options.find(([v])=>v===saved.mode)[1]
   body.replaceChildren(note('Saved for '+people[slot].name+' · '+label+(locked?' · PIN required to watch':' · No PIN to watch')),done)
   done.focus()
  },'primary')
  body.append(status,save)
  if(exceptions){
   const place=()=>mode.value==='only'?status.before(exceptions):body.append(exceptions)
   mode.addEventListener('change',place);place()
  }
  if(personal.choiceField)body.querySelector('button[aria-pressed=true],input')?.focus()
 }
 function security(body){
  if(!connected){body.append(note('Sign in to set a profile PIN and submit issue reports.'));return}
  const status=note(''),b=btn('Manage my PIN',async()=>{
   b.disabled=true;status.textContent='Checking…'
   const r=await request({op:'family-info',slot:current})
   b.disabled=false;status.textContent=''
   if(r.status==='ok'&&r.guarded)familyEditor(current)
   else if(r.status==='ok')pins(current,r.locked)
   else status.textContent=message(r)
  })
  body.append(b,status)
 }
 function photoEditor(body,v,save){
  const file=el('input'),preview=el('img'),hint=note(),palette=el('div',null,'accent-picker')
  file.type='file';file.accept='image/jpeg,image/png,image/webp';file.hidden=true
  preview.alt='Profile picture';preview.className='avatar-preview'
  let photo=v.photo||'',color=v.color||libraryTools.colors[0]
  const remove=btn('Remove picture',()=>{photo='';paint()})
  function paint(){
   if(photo)preview.src=photo
   else preview.removeAttribute('src')
   preview.hidden=remove.hidden=!photo
   for(const b of palette.children)b.setAttribute('aria-pressed',String(b.dataset.color===color))
  }
  const upload=btn('Upload picture',()=>file.click())
  file.onchange=async()=>{
   const f=file.files[0];if(!f)return
   if(f.size>12000000){hint.textContent='Choose a photo smaller than 12 MB.';file.value='';return}
   const url=URL.createObjectURL(f)
   save.disabled=upload.disabled=true
   try{
    const img=new Image();img.src=url;await img.decode()
    const side=Math.min(img.naturalWidth,img.naturalHeight)
    const canvas=el('canvas');canvas.width=canvas.height=128
    canvas.getContext('2d').drawImage(img,(img.naturalWidth-side)/2,(img.naturalHeight-side)/2,side,side,0,0,128,128)
    const src=canvas.toDataURL('image/jpeg',0.78)
    if(!libraryTools.photo(src))throw Error()
    photo=src;hint.textContent='';paint()
   }catch{hint.textContent='Choose a JPG, PNG or WebP picture.'}
   finally{URL.revokeObjectURL(url);file.value='';save.disabled=upload.disabled=false}
  }
  for(const [i,value] of libraryTools.colors.entries()){
   const b=btn('',()=>{color=value;paint()})
   b.dataset.color=value;b.style.backgroundColor=value;b.setAttribute('aria-label',['Lime','Sky','Lilac','Rose','Gold','Mint'][i]);palette.append(b)
  }
  const row=el('div',null,'personal-actions');row.append(preview,upload,remove)
  body.append(row,file,hint,el('b','Accent color'),palette)
  paint()
  return {get:()=>({photo,color}),remove:()=>{photo='';paint()}}
 }
 function report(ref,title,episode=''){
  const {body,d}=panel('Report a problem')
  body.append(el('h3',title))
  if(!connected){body.append(note('Sign in to send a report to WatchPath.'));return}
  const types=['Missing episode','Wrong information','Playback issue','Filler or recap label','Other']
  const category=select(types.map(t=>[t,t]),episode?'Missing episode':'Wrong information')
  const number=el('input'),details=el('textarea'),status=note()
  number.value=episode;number.maxLength=60;number.placeholder='Optional · e.g. S2 E4'
  details.rows=4;details.maxLength=800;details.placeholder='What went wrong?'
  const submit=btn('Send report',async()=>{
   if(details.value.trim().length<3){status.textContent='Add a short description.';return}
   submit.disabled=true;status.textContent='Sending…'
   const r=await request({op:'report',ref,title:title.slice(0,500),category:category.value,episode:number.value.trim(),details:details.value.trim(),client:app?'iphone':'web'})
   if(r.status==='ok'&&r.ticket)body.replaceChildren(el('h3','Report received'),note('Reference '+r.ticket.slice(0,8)),btn('Done',()=>d.close(),'primary'))
   else{submit.disabled=false;status.textContent=message(r)}
  },'primary')
  body.append(field('Problem',category),field('Episode or range',number),field('Details',details),note('WatchPath receives this form, the title ID, platform and your account ID privately. Leave out passwords and personal details.'),status,submit)
 }


 function confirm(label,text,fn){
  const {body,d}=panel(label+'?')
  body.append(note(text),btn(label,()=>{fn();d.close()},'primary'),btn('Cancel',()=>d.close()))
 }
 function reset(id,title){
  confirm('Reset progress','Clear watched marks and playback positions for '+title+'? Saved titles, ratings, notes and measured watch time stay in place.',()=>write('reset-title',id))
 }
 function history(){
  const {body}=panel('Manage history',true)
  const rows=personal.history||[],list=el('div',null,'history-list'),q=el('input')
  q.placeholder='Find a title or episode';q.type='search';q.setAttribute('aria-label','Search history')
  const clear=btn('Clear all history',()=>confirm('Clear all history','Remove all entries from this profile’s history list? Progress, viewing statistics and recommendations are kept.',()=>{
   write('p:forgot:all',String(Math.max(Date.now(),...rows.map(r=>r.date))))
   rows.length=0;draw()
  }))
  let limit=35
  function draw(){
   clear.disabled=!rows.length
   const matches=rows.filter(r=>r.title.toLowerCase().includes(q.value.trim().toLowerCase()))
   list.replaceChildren()
   for(const r of matches.slice(0,limit)){
    const row=el('div'),actions=el('div',null,'personal-actions')
    actions.append(btn('Remove',()=>{
     write('p:forgot:'+r.key,String(r.date));rows.splice(rows.indexOf(r),1);draw()
    }),btn('Reset title',()=>reset(r.id,r.title.split(' · ')[0])))
    row.append(el('b',r.title),note(new Date(r.date).toLocaleString()),actions);list.append(row)
   }
   if(matches.length>limit)list.append(btn('Show more',()=>{limit+=35;draw()}))
   if(!matches.length)list.append(note(rows.length?'No matches.':'History is empty.'))
  }
  q.oninput=()=>{limit=35;draw()}
  body.append(note('Remove hides an entry until you watch it again. Reset title clears progress for the entire title.'),q,clear,list);draw()
 }
 function avoid(id,title,hide){
  if(hide)dismissed[id]=title
  else delete dismissed[id]
  write('p:avoid:'+id,{title:title.slice(0,500),hide})
 }
 function hidden(){
  const {body}=panel('Hidden recommendations')
  const draw=()=>{
   body.replaceChildren(note('These titles stay out of suggestions. You can still find them in search and your library.'))
   for(const [id,title] of Object.entries(dismissed))body.append(btn('Restore · '+title,()=>{avoid(id,title,false);draw()}))
   if(!Object.keys(dismissed).length)body.append(note('No hidden titles.'))
  }
  draw()
 }
 function options(id,title,updated,episode=''){
  const {body,d}=panel('Title options')
  body.append(el('h3',title))
  if(!id.startsWith('path-'))body.append(btn(dismissed[id]?'Show in recommendations':'Not interested',()=>{
   avoid(id,title,!dismissed[id]);updated?.();d.close()
  }))
  body.append(btn('Report a problem',()=>report(id,title,episode)),btn('Reset progress',()=>reset(id,title)))
 }
 return {options,history,enter,security,familyEditor,photoEditor,hidden,reset,report}
}
