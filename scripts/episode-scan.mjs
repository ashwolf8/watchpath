import fs from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import {metadata} from '../catalog/metadata.mjs'
import {compare,sameSeries,workList} from './episode-audit.mjs'
import {validFix} from '../catalog/repairs.mjs'
const start=Date.now(),day=Math.floor(start/86400000)
const pilot=process.argv.includes('--pilot'),budget=pilot?24:600
const dir='scan-data'
fs.mkdirSync(dir,{recursive:true})
const read=(path,fallback)=>fs.existsSync(dir+'/'+path)?JSON.parse(fs.readFileSync(dir+'/'+path,'utf8')):fallback
const write=(path,value)=>fs.writeFileSync(dir+'/'+path,JSON.stringify(value)+'\n')
const get=async url=>{
 const r=await fetch(url,{signal:AbortSignal.timeout(25000),headers:{'User-Agent':'WatchPath catalog check (getwatchpath.com)'}})
 if(r.status===404&&url.includes('/lookup/shows?'))return null
 if(!r.ok)throw Error(String(r.status))
 return r.json()
}
const list=await get('https://getwatchpath.com/catalog/data/series-ids.json')
if(!Array.isArray(list)||list.length<200000||list.some(id=>!/^t[1-9]\d{0,8}$/.test(id))||new Set(list).size!==list.length)throw Error('Incomplete series inventory')
const state=read('state.json',{}),review=read('review.json',{})
const shards=Array.from({length:64},(_,i)=>read('fix-'+i+'.json',{version:1,shows:{}}))
const pending=workList(list,state,day,budget)
let checked=0,deferred=0,found=0,matched=0,examined=0,stop=false
// Budget calls independently so even a long-running series doesn't burst
// requests at the same service used for interactive browsing.
let tmAt=0,mazeAt=0
async function tm(keys){
 const data=new Map()
 for(let i=0;i<keys.length;i+=6){
  if(stop||Date.now()-start>1500000)throw Error('Paused')
  const slice=keys.slice(i,i+6)
  await wait(Math.max(0,tmAt-Date.now()))
  tmAt=Date.now()+650
  const response=await metadata('scan',{keys:slice.join(',')},'en')
  if(response.results.some(row=>row.error===429)){stop=true;throw Error('429')}
  for(const row of response.results)if(!row.error&&slice.includes(row.key))data.set(row.key,row)
 }
 return data
}
async function maze(url,weight=1){
 const at=Math.max(Date.now(),mazeAt)
 mazeAt=at+weight*660
 await wait(at-Date.now())
 if(stop)throw Error('Paused')
 return get('https://api.tvmaze.com/'+url)
}
async function processShow(show,all){
 const id=show.key,lists=new Map()
 for(const [s,count] of show.seasons){
  const row=all.get(id+':'+s)
  if(!row&&count===0)continue
  if(!Array.isArray(row?.rows))throw Error('Missing season')
  lists.set(s,row.rows)
 }
 let other=null,episodes=[]
 const ref=/^tt\d{5,12}$/.test(show.im)?'imdb='+show.im:Number.isSafeInteger(show.tvdb)&&show.tvdb>0?'thetvdb='+show.tvdb:''
 if(ref){
  // TVmaze redirects successful external-ID lookups. Count both HTTP calls.
  other=await maze('lookup/shows?'+ref,2)
  if(other&&sameSeries(show,other)&&Number.isSafeInteger(other.id)){
   episodes=await maze('shows/'+other.id+'/episodes')
   if(!Array.isArray(episodes))throw Error('Invalid guide')
   matched++
  }else if(other){review[id]='conflicting external IDs';other=null}
 }
 const {fix,issues}=compare(show,lists,other,episodes,start)
 const bucket=shards[Number(id.slice(1))%64].shows
 if(fix){
  bucket[id]=fix
  found+=fix.parts.reduce((n,p)=>n+p.rows.length,0)
 }else if(!bucket[id]?.maze||other?.id===bucket[id].maze&&!issues.length)delete bucket[id]
 if(issues.length)review[id]=issues
 else if(show.seasons.reduce((a,r)=>a+r[1],0)<=1)review[id]='short listing, confirm identity'
 else if(other||review[id]!=='conflicting external IDs')delete review[id]
 const next=Date.parse(show.next?.[2]),last=Date.parse(show.last?.[2])
 const recent=last<=start&&start-last<14*86400000
 state[id]=day+(next>=start&&next-start<7*86400000||recent?1:issues.length?7:show.status==='Ended'||show.status==='Canceled'?60:21)
 examined+=lists.size
 checked++
}
function fail(id,e){
 state[id]=-(day+1);deferred++
 if(e.message==='429'||deferred>=36&&deferred>checked/2)stop=true
 if(deferred<=4)console.warn('Deferred',id,e.message)
}
for(let n=0;n<pending.length&&!stop&&Date.now()-start<1500000;n+=12){
 const batch=pending.slice(n,n+12)
 let summaries,all
 try{
  summaries=await tm(batch)
  const keys=[...summaries.values()].flatMap(r=>r.seasons.map(([s])=>r.key+':'+s))
  all=await tm(keys)
 }catch(e){if(e.message==='Paused')break;for(const id of batch)fail(id,e);continue}
 const queue=batch.slice()
 await Promise.all(Array.from({length:3},async()=>{
  while(queue.length&&!stop){
   const id=queue.shift(),show=summaries.get(id)
   try{
    if(!show)throw Error('Unavailable series')
    await processShow(show,all)
   }catch(e){fail(id,e)}
  }
 }))
 if(checked&&checked%60===0)console.log('Checked',checked,'series')
}
if(!checked&&pending.length&&!deferred)throw Error('No verified results, retaining existing feed')
if(deferred)console.warn('::warning::Keeping prior corrections for '+deferred+' unavailable shows. They will be retried.')
const known=new Set(list)
for(const obj of [state,review])for(const id in obj)if(!known.has(id))delete obj[id]
let fixed=0,added=0,episodesAdded=0
for(const [i,shard] of shards.entries()){
 for(const [id,f] of Object.entries(shard.shows)){
  if(!known.has(id)||!validFix(f,start)){delete shard.shows[id];continue}
  if(Number(id.slice(1))%64!==i)throw Error('Shard mismatch')
  fixed++
  for(const part of f.parts){added+=part.rows.length;episodesAdded+=part.missing}
 }
 write('fix-'+i+'.json',shard)
}
const verified=list.filter(id=>state[id]>0).length,retry=list.filter(id=>state[id]<0).length
const stats={time:new Date(start).toISOString(),catalog:list.length,verified,retry,unscanned:list.length-verified-retry,checked,examined,matched,deferred,found,fixed,added,episodesAdded,datesFilled:added-episodesAdded,review:Object.keys(review).length}
console.log(stats)
write('state.json',state)
write('review.json',review)
write('status.json',stats)
fs.writeFileSync(dir+'/CREDITS.md','Episode corrections adapted from TMDB and [TVmaze](https://www.tvmaze.com/api) under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). TVmaze entries are matched by external ID and original broadcast order. No user data is collected.\n')
if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
 '# Catalog episode check\n\n'+verified+' of '+list.length+' series checked. '+retry+' awaiting retry.\n\n'+checked+' series and '+examined+' seasons checked this run, '+matched+' linked with TVmaze, '+deferred+' deferred.\n\n'+added+' active additions or date corrections across '+fixed+' series. '+stats.review+' listings need review.\n')
