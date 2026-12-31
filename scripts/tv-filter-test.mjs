import assert from 'node:assert/strict'
import {fresh,filteredPage,active,genres,countries} from '../tv/filters.mjs'
import {subtitleParams} from '../catalog/playback.mjs'
import {serverRecovery,terminalError} from '../tv/recovery.mjs'
import {tvSource,servers} from '../tv/transport.mjs'

import {officialEpisode,youtubePlayer,resumeGuard} from '../tv/youtube.mjs'

const unrestricted={mode:'all',blocked:[]}
const fullEpisodes=Array.from({length:39},(_,i)=>officialEpisode('t64164',1,i+1,unrestricted))
assert.equal(new Set(fullEpisodes).size,39)
assert(fullEpisodes.every(id=>/^[a-zA-Z0-9_-]{11}$/.test(id)))
assert.equal(fullEpisodes[0],'oj783ThPoiw')
assert.equal(fullEpisodes.at(-1),'J0x5Di0dULU')
assert.throws(()=>youtubePlayer('unlisted'))
{
 const page=Object.getOwnPropertyDescriptor(globalThis,'location')
 try{
  globalThis.location={origin:'https://getwatchpath.com'}
  for(const code of ['','ar','en','tr','unknown']){
   const url=new URL(youtubePlayer(fullEpisodes[0],code).url)
   assert.equal(url.origin+url.pathname,'https://www.youtube.com/embed/oj783ThPoiw')
   assert.equal(url.searchParams.get('controls'),'0')
   assert.equal(url.searchParams.get('enablejsapi'),'1')
   assert.equal(url.searchParams.get('origin'),location.origin)
   const language=['ar','en','tr'].includes(code)?code:null
   assert.equal(url.searchParams.get('cc_lang_pref'),language)
   assert.equal(url.searchParams.get('cc_load_policy'),language?'1':null)
  }
 }finally{
  if(page)Object.defineProperty(globalThis,'location',page)
  else delete globalThis.location
 }
}
for(const rule of [undefined,{mode:'only',blocked:[]},{mode:'family',blocked:[]},{mode:'all',blocked:['t123']}])
 assert.equal(officialEpisode('t64164',1,1,rule),'')
for(const [id,s,n] of [['t123',1,1],['m64164',1,1],['t64164',2,1],['t64164',1,0],['t64164',1,40]])
 assert.equal(officialEpisode(id,s,n,unrestricted),'')
console.log('Verified all 39 official episode IDs, profile restrictions and series boundaries.')

// The provider may report a target time while the decoder is still stalled.
{
 const jobs=new Map(),calls=[]
 const clock={setTimeout(fn,ms){jobs.set(fn,ms);return fn},clearTimeout(fn){jobs.delete(fn)}}
 const tick=()=>{
  assert.equal(jobs.size,1)
  const [[fn,ms]]=jobs
  assert.equal(ms,12000)
  jobs.delete(fn);fn()
 }
 const setup=()=>resumeGuard(127,t=>calls.push(t),()=>calls.push('failed'),clock)
 const resume=setup()
 resume.begin()
 assert.equal(resume.accept(0),false)
 assert.equal(resume.accept(127),false)
 assert.equal(resume.accept(127),false)
 resume.pause(true);assert.equal(jobs.size,0)
 resume.pause(false);resume.hold(true);assert.equal(jobs.size,0)
 resume.hold(false);tick()
 assert.deepEqual(calls,[127])
 assert.equal(resume.accept(0),false)
 assert.equal(resume.accept(126),false)
 assert(resume.accept(127.2))
 assert.equal(jobs.size,0)
 assert.equal(resume.pending(),0)
 assert(resume.accept(500))
 const stalled=setup()
 stalled.begin();tick();tick()
 assert.equal(stalled.pending(),127)
 assert.equal(stalled.accept(0),false)
 assert.deepEqual(calls,[127,127,'failed'])
 const closed=setup()
 closed.begin();closed.cancel()
 assert.equal(jobs.size,0)
 console.log('Verified resume progress, pause, held menus, one retry, saved position and cleanup.')
}

const embed='https://bingeapi.st/embed/tv/123/1/2?autonext=0&sub_lang=ara&sub_os=1'
for(const [id] of [...servers,[999]]){
 const src=new URL(tvSource(embed,id))
 assert.equal(src.searchParams.get('skip'),'1')
 assert.equal(src.origin+src.pathname,embed.split('?')[0])
 assert.equal(src.searchParams.get('servers'),id&&id!==999?String(id):null)
 for(const [key,value] of new URL(embed).searchParams)assert.equal(src.searchParams.get(key),value)
}
assert.match(terminalError('No streaming sources available for this title yet.'),/No source/)
assert.match(terminalError('429 Too many requests'),/later/)
assert.equal(terminalError('Server failed'),'')
console.log('Verified TV server preferences, episode identity, subtitles and playback errors.')

// Exercise the same fallback timers without making provider requests.
{
 const scheduled=new Map(),selected=[]
 const clock={
  setTimeout(fn,ms){scheduled.set(fn,ms);return fn},
  clearTimeout(fn){scheduled.delete(fn)}
 }
 const fire=ms=>{
  assert.equal(scheduled.size,1)
  const [[fn,delay]]=scheduled
  assert.equal(delay,ms)
  scheduled.delete(fn);fn()
 }
 let result
 const fail=message=>{result=watch.failure(message)}
 const watch=serverRecovery(servers,id=>{
  assert(!selected.includes(id))
  selected.push(id)
  watch.start(id,true,fail)
 },clock)
 watch.start(0,false,fail)
 watch.event('serverchange','Sirius')
 fail('Server unavailable')
 watch.event('serverchange','Markab')
 // A native switch cancels the pending retry. Duplicate events cannot delay it.
 watch.event('serverchange','Markab')
 fire(12000)
 watch.hold(true);assert.equal(scheduled.size,0)
 watch.hold(false);fire(1500)
 assert.deepEqual(selected,[87])
 assert.deepEqual([...scheduled.values()],[9000])
 watch.event('play');watch.event('time',12)
 watch.event('buffering',true);watch.event('time',12)
 fire(12000)
 watch.event('time',13)
 assert.deepEqual([...scheduled.values()],[18000])
 watch.event('pause');assert.equal(scheduled.size,0)
 watch.event('play');watch.event('ended');assert.equal(scheduled.size,0)
 watch.start(0,false,fail)
 selected.length=0
 for(const [id] of servers.slice(1)){
  fail('Server failed');watch.event('pause');fire(1500)
  assert.equal(selected.at(-1),id)
 }
 fail('Server failed');fire(1500)
 assert.match(result,/All servers failed/)
 assert.equal(scheduled.size,0)
 watch.start(80,false,fail)
 fail('No streaming sources available for this title yet.')
 assert.equal(scheduled.size,0)
 watch.start(80,false,fail)
 fail('429 Too many requests')
 fail('Server failed')
 assert.equal(scheduled.size,0)
 watch.start(0,false,fail)
 watch.stop();assert.equal(scheduled.size,0)
 let switches=0
 const fallback=()=>switches++
 watch.start(0,false,fail,fallback)
 fail('No streaming sources available for this title yet.')
 watch.event('pause')
 assert.match(result,/YouTube/)
 watch.hold(true);assert.equal(scheduled.size,0)
 watch.hold(false);fire(1500)
 assert.equal(switches,1);assert.equal(scheduled.size,0)
 watch.start(0,false,fail,fallback)
 fire(12000)
 watch.event('play');watch.event('time',4);watch.event('time',5)
 assert.deepEqual([...scheduled.values()],[18000])
 watch.event('pause');assert.equal(scheduled.size,0)
 assert.equal(switches,1)
 watch.start(0,false,fail,fallback)
 fire(12000);fire(1500);assert.equal(switches,2)
 watch.start(0,false,fail,fallback)
 fail('Server failed');watch.stop();assert.equal(scheduled.size,0)
 watch.start(0,false,fail)
 fail('No streaming sources available for this title yet.')
 assert.equal(scheduled.size,0)
 assert.equal(switches,2)
 console.log('Verified TV server fallback, native recovery, pause, menu, cleanup and exhaustion.')
}

assert(!active(fresh()))
assert.equal(countries[1][0],'TR')
assert.equal(new Set(countries.map(([id])=>id)).size,countries.length)
assert(genres(1).some(([id])=>id==='28'))
assert(!genres(2).some(([id])=>id==='28'))

const tr={...fresh(),country:'TR',genre:'18',turkish:true}
const apple={id:'t52645',title:'Forbidden Fruit',original:'Yasak Elma',language:'tr',origin:['TR'],genreIds:[18]}
const coproduction={...apple,id:'t1',title:'English',language:'en',origin:['US','TR']}
const discover=async(op,args)=>{
 assert.equal(op,'filter')
 assert.deepEqual(args,{kind:'tv',page:2,country:'TR',genre:'18'})
 return {pages:1020,items:[apple,coproduction,{...apple,id:'t2',origin:['KR']},{...apple,id:'t3',genreIds:[80]}]}
}
const results=await filteredPage(2,tr,2,discover)
assert.equal(results.pages,500)
assert.deepEqual(results.items.map(item=>item.title),['The Forbidden Apple'])
assert.equal((await filteredPage(2,{...tr,turkish:false},2,discover)).items.length,2)
for(const term of ['The Forbidden Apple','التفاحة المحرمة','Yasak Elma']){
 const r=await filteredPage(2,{...tr,term},1,async(op,args)=>{
  if(op==='search'){
   assert.equal(args.query,term)
   return {items:[{...apple,id:'t121461'}]}
  }
  assert.equal(op,'cards')
  assert.equal(args.ids,apple.id)
  return {items:[apple]}
 })
 assert.deepEqual(r.items.map(x=>x.id),[apple.id])
}
const allowed=await filteredPage(2,tr,1,async(op,args)=>{
 assert.equal(op,'cards')
 assert.equal(args.ids,'t1')
 return {items:[coproduction]}
},['m9','t1'])
assert.deepEqual(allowed.items,[])
const movie=await filteredPage(1,{...tr,term:'Movie'},1,async(op,args)=>{
 if(op==='search')return {items:[{id:'m1',title:'Movie'}]}
 assert.equal(op,'cards')
 assert.equal(args.ids,'m1')
 return {items:[{...apple,id:'m1',title:'Movie'}]}
})
assert.equal(movie.items[0].id,'m1')
const anime=await filteredPage(3,{...fresh(),genre:'18'},1,async(op,args)=>{
 assert.deepEqual(args,{kind:'tv',country:'JP',genre:'16,18',page:1})
 return {items:[{...apple,id:'t4',origin:['JP']},{...apple,id:'t5',origin:['JP'],genreIds:[16,18]}]}
})
assert.deepEqual(anime.items.map(x=>x.id),['t5'])
assert.equal(subtitleParams(),'')
assert.equal(subtitleParams('ara&extra=1'),'')
assert.equal(subtitleParams('ara'),'&sub_lang=ara')
assert.equal(subtitleParams('ara-os'),'&sub_lang=ara&sub_os=1')
console.log('Verified TV filters, Turkish originals, aliases, approved titles, anime, paging and subtitle options.')

import {tvMemory,serverHistory,picksFor} from '../tv/personalize.mjs'
{
 const prior=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
 const local=new Map()
 try{
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
   getItem:key=>local.get(key)??null,setItem:(k,v)=>local.set(k,v)
  }})
  const a=tvMemory('one:main'),b=tvMemory('one:kids')
  assert.equal(a.prompts(),true)
  a.setPrompts(false)
  assert.equal(tvMemory('one:main').prompts(),false)
  assert.equal(b.prompts(),true)
  assert.equal(new URL(tvSource(embed,80,a.prompts())).searchParams.get('skip'),'0')
  a.setCaptions('ar')
  assert.equal(tvMemory('one:main').captions(false),'ar')
  assert.equal(b.captions(false),'')
  assert.equal(b.captions(true),'ar')
  let t=0
  const ep='t123-1-4',session=serverHistory(servers,a,ep,()=>t)
  session.event('serverchange','Sirius')
  session.event('play')
  const tick=value=>{t+=1000;session.event('time',value)}
  for(let i=0;i<50;i++)tick(120)
  tick(500)
  for(let i=1;i<=20;i++)tick(500+i)
  assert.equal(a.first(ep),undefined)
  session.event('serverchange','Markab')
  for(let i=0;i<=29;i++)tick(i)
  session.event('pause')
  tick(30)
  assert.equal(a.first(ep),undefined)
  session.event('play')
  tick(40);tick(41)
  assert.equal(serverHistory(servers,tvMemory('one:main'),ep).preference,85)
  assert.equal(serverHistory(servers,b,ep).preference,0)
  assert.equal(serverHistory(servers,a,'t123-1-5').preference,0)
  assert.equal(serverHistory(servers,tvMemory('two:main'),ep).preference,0)
 }finally{
  if(prior)Object.defineProperty(globalThis,'localStorage',prior)
  else delete globalThis.localStorage
 }
 const history=new Map([['t1',{id:'t1',last:{genreIds:[18],origin:['TR']}}]])
 const db={t1:{},t2:{genreIds:[18]},t3:{origin:['TR'],genreIds:[18]},t4:{genreIds:[18],date:'future'},t5:{genreIds:[18]},t6:{genreIds:[18]}}
 assert.deepEqual(picksFor(['t1','t2','t3','t4','t5'],db,history,new Set(['t5']),date=>date!=='future'),['t3','t2'])
 assert.deepEqual(picksFor(['t2','t3'],db,new Map(),new Set(),()=>true),[])
 console.log('Verified server learning, false starts, subtitle persistence, profile isolation and recommendation boundaries.')
}
