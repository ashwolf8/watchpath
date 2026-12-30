import {accountTools} from './account-tools.mjs?v=3440'
// Profile, review and reminder editors run in the same catalog on both devices.
export function editors({el,btn,send,app,personal}){
 const {people,current,journal,reminders}=personal
 function write(id,value){send({action:'save',id,value:typeof value==='string'?value:JSON.stringify(value)})}
 function panel(name,exit=false){
  const d=el('dialog',null,'personal'),head=el('div',null,'personal-head'),body=el('div',null,'personal-body')
  const close=btn('×',()=>d.close())
  close.setAttribute('aria-label','Close '+name)
  head.append(el('h2',name),close);d.append(head,body);d.setAttribute('aria-label',name)
  d.onclose=()=>{d.remove();if(exit)send({action:'exit'})}
  document.body.append(d);d.showModal()
  return {d,body}
 }
 function field(label,input){
  const l=el('label',label);input.setAttribute('aria-label',label);l.append(input);return l
 }
 function select(list,value){
  const s=el('select')
  for(const [v,t] of list)s.add(new Option(t,v,false,v===value))
  return s
 }
 function note(text=''){
  const p=el('p',text,'hint');p.setAttribute('role','status');return p
 }
 const tools=accountTools({el,btn,send,app,personal,panel,field,note,select,write})
 function review(id,title,done=()=>{},path=null,exit=false){
  const {body,d}=panel('Rate & review',exit)
  const old=journal[id]||path||{}
  const rating=el('div',null,'rating-grid'),notes=el('textarea'),count=el('input')
  let score=old.rating||0
  function paint(){[...rating.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i+1===score)))}
  for(let i=1;i<=10;i++)rating.append(btn(String(i),()=>{score=i===score?0:i;paint()}))
  paint()
  notes.value=old.note||'';notes.maxLength=1200;notes.rows=4;notes.placeholder='What did you think?'
  count.type='number';count.min=0;count.max=9999;count.value=old.replays||0
  const save=btn('Save review',()=>{
   if(!count.reportValidity())return
   const r={title:title.slice(0,500),rating:score,note:notes.value.trim(),replays:Number(count.value),at:Date.now(),seed:old.seed||''}
   if(!profiles.clean('p:journal:'+id,JSON.stringify(r))){status.textContent='Shorten your review and try again.';return}
   journal[id]=r;write('p:journal:'+id,r);done();d.close()
  },'primary')
  const status=note('Visible to people with access to this profile. Tap a selected score to clear it.')
  body.append(el('h3',title),el('b','Your rating out of 10'),rating,field('Private review',notes),field('Rewatches · log repeat viewings',count),status,save)
  if(id.startsWith('path-'))body.append(btn('Report a problem',()=>tools.report(id,title)),btn('Reset progress',()=>tools.reset(id,title)))
 }
 function reviews(){
  const {body}=panel('My ratings',true)
  const list=el('div',null,'review-list')
  const draw=()=>{
   list.replaceChildren()
   for(const [id,r] of Object.entries(journal).sort((a,b)=>b[1].rating-a[1].rating||b[1].at-a[1].at)){
    if(!r.rating&&!r.note&&!r.replays)continue
    const b=btn('',()=>review(id,r.title,draw))
    b.append(el('strong',r.rating?'★ '+r.rating+'/10':'Notes'),el('span',r.title))
    if(r.note||r.replays)b.append(el('small',[r.replays?r.replays+' rewatches':'',r.note].filter(Boolean).join(' · ')))
    list.append(b)
   }
   if(!list.childElementCount)list.append(note('Open a title and choose Rate & review to get started.'))
  }
  body.append(note('Highest rated first. Scores of 8 or higher help shape Discover.'),list);draw()
 }
 function exportFile(value,ext){
  if(app){write('file-'+ext,value);return}
  const a=el('a')
  a.download='WatchPath-'+new Date().toISOString().slice(0,10)+'.'+ext
  a.href=URL.createObjectURL(new Blob([value],{type:ext==='ics'?'text/calendar':'application/json'}))
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }
 function accounts(){
  const {body}=panel('Profiles & backups',true)
  const list=el('div',null,'profile-list'),actions=el('div',null,'personal-actions'),status=note()
  function edit(id){
   const {d,body}=panel(id?'Edit profile':'New profile'),v=people[id]||{}
   const name=el('input'),icons=el('div',null,'avatars')
   name.maxLength=32;name.value=v.name||'';name.placeholder='Display name';name.required=true
   let icon=v.icon||profiles.avatars[0]
   let editor
   const paint=()=>[...icons.children].forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===icon)))
   for(const i of profiles.avatars)icons.append(btn(i,()=>{editor.remove();icon=i;paint()}))
   paint()
   const save=btn(id?'Save changes':'Create profile',()=>{
    name.value=name.value.trim()
    if(!name.reportValidity())return
    id=id||crypto.randomUUID().replaceAll('-','').slice(0,12)
    people[id]={name:name.value,icon,...editor.get()};write('p:avatar:'+id,people[id])
    if(id===current)document.documentElement.style.setProperty('--accent',people[id].color)
    d.close();draw()
   },'primary')
   body.append(field('Profile name',name),el('b','Avatar'),icons)
   editor=tools.photoEditor(body,v,save)
   body.append(save)
  }
  function draw(){
   list.replaceChildren()
   for(const [id,v] of Object.entries(people)){
    const row=el('div'),b=btn((v.photo?'':v.icon+'  ')+v.name+(id===current?'   ✓':''),()=>tools.enter(id,b))
    if(v.photo){const img=el('img',null,'profile-thumb');img.src=v.photo;img.alt='';b.prepend(img)}
    b.disabled=id===current;row.append(b);if(id===current||!personal.connected)row.append(btn('Edit',()=>edit(id)));list.append(row)
   }
   list.append(btn('+ New profile',()=>edit()))
  }
  draw()
  const file=el('input');file.type='file';file.accept='.json,application/json';file.hidden=true
  const sync=personal.connected?(personal.synced?'Last synced '+new Date(personal.synced).toLocaleString():'Waiting for first sync')+(personal.pending?' · Changes pending':''):'Guest · Saved on this device'
  body.append(note(sync),list,note('Profiles share one account. Switching signed-in profiles requires a connection. A PIN protects switching on updated clients.'))
  tools.security(body)
  body.append(btn('Hidden recommendations',tools.hidden),el('h3','Library backup'),note('Includes this profile’s saved titles, progress, reviews and viewing history. Keep the file private. Restore only adds missing entries.'),actions,file,status)
  actions.append(btn('Export backup',async()=>{
   exportFile(JSON.stringify({watchpath:1,records:personal.backup}),'json')
  }),btn('Restore backup',()=>file.click()))
  file.onchange=async()=>{
   const f=file.files[0];if(!f)return
   try{
    if(f.size>4000000)throw Error()
    const data=JSON.parse(await f.text())
    if(data.watchpath!==1||!data.records||Array.isArray(data.records))throw Error()
    const records=profiles.portable(data.records)
    const additions=Object.keys(records).filter(k=>!(k in personal.backup))
    if(!additions.length){status.textContent='No new library entries in this file.';return}
    const p=panel('Restore backup?')
    p.body.append(note('Add '+additions.length+' records to '+people[current].name+'? Your existing entries will stay in place.'),btn('Add missing records',()=>{write('restore',records);p.d.close()},'primary'))
   }catch{status.textContent='Choose a valid WatchPath JSON backup up to 4 MB.'}
   finally{file.value=''}
  }
 }
 function preferences(){
  const {d,body}=panel('Release reminders')
  if(!personal.enabled){body.append(note('Update WatchPath to manage reminders.'));return}
  const lead=select([[0,'At release'],[15,'15 minutes early'],[60,'1 hour early'],[1440,'1 day early']],reminders.lead)
  const hours=Array.from({length:24},(_,h)=>[h,String(h).padStart(2,'0')+':00'])
  const from=select([[-1,'Off'],...hours],reminders.quiet?.[0]??-1),to=select(hours,reminders.quiet?.[1]??8)
  const status=note('Turn on alerts from the bell on each device. Date-only releases use 9 AM local time. Alerts during quiet hours wait until the end.')
  body.append(field('Remind me',lead),field('Quiet hours from',from),field('Until',to),status,btn('Save reminders',()=>{
   if(from.value===to.value){status.textContent='Choose different hours or turn quiet hours off.';return}
   reminders.lead=+lead.value;reminders.quiet=+from.value<0?null:[+from.value,+to.value]
   write('p:reminders',reminders);d.close()
  },'primary'))
 }
 function mute(id){
  if(!personal.enabled)return el('span')
  const label=()=>reminders.muted.includes(id)?'Unmute':'Mute'
  const b=btn(label(),()=>{
   if(!reminders.muted.includes(id)&&reminders.muted.length>=500)return
   reminders.muted=reminders.muted.includes(id)?reminders.muted.filter(x=>x!==id):[...reminders.muted,id]
   write('p:reminders',reminders)
   for(const node of document.querySelectorAll('[data-reminder]'))if(node.dataset.reminder===id)node.textContent=label()
  })
  b.dataset.reminder=id;b.title='Toggle release notifications for this title';return b
 }
 return {review,reviews,accounts,preferences,mute,exportFile,...tools}
}
