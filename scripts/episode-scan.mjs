import fs from 'node:fs'
import {dailyQueue,regionalSummary,reviewedCoverage} from './turkish-audit.mjs'
import {directory,indexPath} from './episode-index.mjs'
import {pool,parallel} from './episode-pool.mjs'
import {metadata} from '../catalog/metadata.mjs'
import {compare,sameSeries,workList,sample} from './episode-audit.mjs'
import {validFix} from '../catalog/repairs.mjs'
const start=Date.now(),day=Math.floor(start/86400000)
const pilot=process.argv.includes('--pilot'),benchmark=process.argv.includes('--benchmark')
const budget=pilot?24:benchmark?120:8000
const dir='scan-data'
fs.mkdirSync(dir,{recursive:true})
const read=(path,fallback)=>fs.existsSync(dir+'/'+path)?JSON.parse(fs.readFileSync(dir+'/'+path,'utf8')):fallback
const write=(path,value)=>fs.writeFileSync(dir+'/'+path,JSON.stringify(value)+'\n')
const get=async url=>{
 const r=await fetch(url,{signal:AbortSignal.timeout(25000),headers:{'User-Agent':'WatchPath catalog check (getwatchpath.com)'}})
 if(r.status===404&&url.includes('/lookup/shows?'))return null
 if(!r.ok){
  const error=Error(String(r.status))
  if(r.status===429)error.retryAfter=Math.min(120,Number(r.headers.get('retry-after'))||0)*1000
  await r.body?.cancel()
  throw error
 }
 return r.json()
}
const list=await get('https://getwatchpath.com/catalog/data/series-ids.json')
if(!Array.isArray(list)||list.length<200000||list.some(id=>!/^t[1-9]\d{0,8}$/.test(id))||new Set(list).size!==list.length)throw Error('Incomplete series inventory')
const state=read('state.json',{}),review=read('review.json',{})
const shards=Array.from({length:64},(_,i)=>read('fix-'+i+'.json',{version:1,shows:{}}))
const previousIds=new Set(Object.keys(state))
// Revalidate previously imported whole seasons once under the stricter
// identity rule. Keep the existing dates and within-season repairs.
for(const shard of shards)for(const [id,f] of Object.entries(shard.shows)){
 if(f.maze&&!f.seasonCheck&&f.parts.some(p=>p.base===0)){
  f.parts=f.parts.filter(p=>p.base!==0)
  if(!f.parts.length)delete shard.shows[id]
  state[id]=1
 }
}
const onlyTR=process.argv.includes('--turkish')
let tr,report=read('turkish.json',{})
if(!pilot&&!benchmark){
 try{
  const inventory=await get('https://getwatchpath.com/catalog/data/turkish.json')
  tr=dailyQueue(list,state,day,budget,inventory,report,onlyTR)
  report=tr.report
  console.log('Daily Turkish TV check:',report.total-Object.keys(report.done).length,'due of',report.total)
 }catch(e){
  if(onlyTR)throw e
  console.warn('::warning::Turkish inventory unavailable. Keeping regional progress and running the general scan.',e.message)
 }
}
const pending=tr?.pending??(benchmark?sample(list.filter(id=>state[id]==null),budget):workList(list,state,day,budget))
if(!pending.length&&!benchmark){
 console.log('No titles due. Keeping previous publication.')
 process.exit(0)
}
let checked=0,deferred=0,found=0,matched=0,examined=0,stop=false
let index,cacheHits=0,localMisses=0,liveLookups=0
try{
 const snapshot=JSON.parse(fs.readFileSync(indexPath,'utf8'))
 index=directory(snapshot)
 console.log('Using',snapshot.rows.length,'TVmaze external IDs from',new Date(snapshot.at).toISOString())
}catch{console.warn('::warning::TVmaze cache missing or stale. Using paced external ID lookups.')}
const deadline=start+22*60000
const paused=()=>stop||Date.now()>=deadline
const tmPool=pool(480,3,paused),mazePool=pool(600,4,paused)
async function tm(keys){
 const data=new Map(),chunks=[]
 for(let i=0;i<keys.length;i+=6)chunks.push(keys.slice(i,i+6))
 await parallel(chunks,3,async slice=>{
  if(paused())return
  try{
   const result=await tmPool.run(async attempt=>{
    // Do not reuse an in-process cached throttle on the one retry.
    const args={keys:slice.join(',')}
    if(attempt)args.retry='1'
    const response=await metadata('scan',args,'en')
    if(response.results.some(row=>row.error===429))throw Error('429')
    return response.results
   })
   for(const row of result)if(slice.includes(row.key))data.set(row.key,row)
  }catch(e){
   if(e.message==='429')stop=true
   if(e.message!=='Paused')console.warn('Metadata batch deferred',e.message)
  }
 })
 return data
}
const maze=(url,weight=1)=>mazePool.run(()=>get('https://api.tvmaze.com/'+url),weight)
async function identify(show,ref){
 const row=index?.(show)
 if(row&&sameSeries(show,row)){cacheHits++;return row}
 // Use the live route for duplicate IDs, mismatches, recently launched
 // series and previously matched titles absent from the cached directory.
 const prior=shards[Number(show.key.slice(1))%64].shows[show.key]
 if(row===null&&!prior?.maze&&Date.parse(show.first)<start-3*86400000){
  localMisses++
  return null
 }
 liveLookups++
 return maze('lookup/shows?'+ref,2)
}
async function processShow(show,all){
 const id=show.key,lists=new Map()
 for(const [s,count] of show.seasons){
  const row=all.get(id+':'+s)
  if(row?.error===404&&count===0)continue
  if(!Array.isArray(row?.rows))throw Error('Missing season')
  lists.set(s,row.rows)
 }
 let other=null,episodes=[]
 const ref=/^tt\d{5,12}$/.test(show.im)?'imdb='+show.im:Number.isSafeInteger(show.tvdb)&&show.tvdb>0?'thetvdb='+show.tvdb:''
 if(ref){
  other=await identify(show,ref)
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
 if(tr?.regional.has(id))report.done[id]=[lists.size,Boolean(other),reviewedCoverage(show,lists,bucket[id])]
 examined+=lists.size
 checked++
}
function fail(id,e){
 state[id]=-(day+1);deferred++
 if(e.message==='429'||deferred>=36&&deferred>checked/2)stop=true
 if(deferred<=4)console.warn('Deferred',id,e.message)
}
async function scan(ids){
 let cursor=0,mark=checked+100
 await Promise.all(Array.from({length:6},async()=>{
  while(cursor<ids.length&&!paused()){
   const batch=ids.slice(cursor,cursor+12)
   cursor+=12
   const summaries=await tm(batch)
   const keys=[...summaries.values()].filter(r=>r.seasons).flatMap(r=>r.seasons.map(([s])=>r.key+':'+s))
   const all=await tm(keys)
   if(paused())break
   await parallel(batch,5,async id=>{
    if(paused())return
    const show=summaries.get(id)
    try{
     if(!show?.seasons)throw Error('Unavailable series')
     await processShow(show,all)
     if(checked>=mark){
      console.log('Checked',checked,'series and',examined,'seasons in',Math.round((Date.now()-start)/1000),'seconds')
      mark+=100
     }
    }catch(e){if(e.message!=='Paused')fail(id,e)}
   })
  }
 }))
}
let baseline=null
if(benchmark){
 const previous=list.filter(id=>state[id]>0).slice(0,48)
 await scan(previous)
 baseline={checked,examined,matched,deferred,elapsedMs:Date.now()-start}
 console.log('Same-title benchmark',JSON.stringify(baseline))
}
const passStart=Date.now()
await scan(pending)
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
const seconds=(Date.now()-start)/1000
const fresh=pending.filter(id=>!previousIds.has(id)&&state[id]>0).length
const speed={seconds,fresh,baseline,passSeconds:(Date.now()-passStart)/1000,cacheHits,localMisses,liveLookups,metadata:tmPool.stats,tvmaze:mazePool.stats}
const stats={speed,time:new Date(start).toISOString(),catalog:list.length,verified,retry,unscanned:list.length-verified-retry,checked,examined,matched,deferred,found,fixed,added,episodesAdded,datesFilled:added-episodesAdded,review:Object.keys(review).length}
if(tr){
 report.summary=regionalSummary(report,shards,review)
 report.checked=start
 console.log('Turkish TV',report.summary)
 if(process.env.GITHUB_STEP_SUMMARY){
  const r=report.summary
  if(r.reviewed)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
   'Reviewed Turkish guides cover '+r.reviewed.episodes+' additional episodes, '+r.reviewed.dates+' missing dates and '+r.reviewed.links+' redirects. Raw source flags remain visible.\n\n')
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
   '## Turkish TV today (UTC)\n\n'+r.checked+' of '+r.total+' checked, '+r.seasons+' seasons, '+r.matched+' TVmaze matches, '+r.pending+' pending. '+r.review+' listings flagged for review. Active corrections include '+r.episodes+' episodes and '+r.dates+' dates across '+r.fixed+' series.\n\n')
 }
}
write('turkish.json',report)
console.log(stats)
write('state.json',state)
write('review.json',review)
write('status.json',stats)
if(process.env.GITHUB_OUTPUT)fs.appendFileSync(process.env.GITHUB_OUTPUT,'publish=true\n')
fs.writeFileSync(dir+'/CREDITS.md','Episode corrections adapted from TMDB and [TVmaze](https://www.tvmaze.com/api) under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). TVmaze entries are matched by external ID and original broadcast order. No user data is collected.\n')
if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
 '# Catalog episode check\n\n'+fresh+' new series checked in '+Math.round(seconds)+' seconds. '+cacheHits+' cached matches, '+localMisses+' local misses and '+liveLookups+' external lookups.\n\n'+verified+' of '+list.length+' series checked. '+retry+' awaiting retry.\n\n'+checked+' series and '+examined+' seasons checked this run, '+matched+' linked with TVmaze, '+deferred+' deferred.\n\n'+added+' active additions or date corrections across '+fixed+' series. '+stats.review+' listings need review.\n')
