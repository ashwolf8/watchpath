// The parent owns the signed-in session. No access or refresh token is sent into the catalog.
const waiting=new Map()
let requestId=0
window.watchReply=(id,result)=>waiting.get(id)?.(result)
addEventListener('message',e=>{
 if(e.source===parent&&e.origin===location.origin&&e.data?.action==='reply')window.watchReply(e.data.id,e.data.result)
})
export function accountTools({el,btn,send,app,personal,panel,field,note,select,write}){
 const {current,people,dismissed={},connected}=personal
 function request(value){
  const id=++requestId
  return new Promise(resolve=>{
   const timeout=setTimeout(()=>window.watchReply(id,{status:'offline'}),40000)
   waiting.set(id,r=>{waiting.delete(id);clearTimeout(timeout);resolve(r)})
   send({action:'private',value,id})
  })
 }
 const message=r=>({wrong:'Incorrect PIN. Try again.',required:'Enter the current PIN.',invalid:'Check the details and try again.',limit:'Limit reached. Please try again later.',cooldown:'Too many attempts. Try again in 15 minutes.'}[r?.status]||'Could not connect. Check your connection and sign-in, then retry.')
 function code(){
  const input=el('input');input.type='password';input.inputMode='numeric';input.autocomplete='off';input.maxLength=6
  input.pattern='[0-9]{6}';input.required=true;input.placeholder='6 digits';return input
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
  const pin=code(),replacement=code(),again=code(),status=note()
  if(locked)body.append(field('Current PIN',pin))
  if(!entering)body.append(field('New PIN',replacement),field('Confirm PIN',again),note('This PIN is checked when switching to this profile. It does not encrypt local data or sign out an active device. Keep your PIN somewhere safe.'))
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
 function security(body){
  if(!connected){body.append(note('Sign in to set a profile PIN and submit issue reports.'));return}
  const status=note(''),b=btn('Manage my PIN',async()=>{
   b.disabled=true;status.textContent='Checking…'
   const r=await request({op:'status',slot:current})
   b.disabled=false;status.textContent=''
   if(r.status==='ok')pins(current,r.locked)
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
 return {options,history,enter,security,photoEditor,hidden,reset,report}
}
