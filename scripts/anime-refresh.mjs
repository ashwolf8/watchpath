// Refresh a rotating set of public MAL IDs. No user or library data is needed.
import fs from 'node:fs'
import vm from 'node:vm'
import {pathToFileURL} from 'node:url'
import {readSeries} from './anime.mjs'
const day=86400000
const positive=n=>Number.isSafeInteger(n)&&n>0&&n<=5000
const validId=n=>Number.isSafeInteger(n)&&n>0&&n<=99999999
const tv=id=>/^t[1-9]\d{0,8}$/.test(id)
export function mappings(index){
 const series={},sources=new Map()
 for(const [id,show] of Object.entries(index)){
  if(!tv(id)||!Array.isArray(show.parts))continue
  const groups=new Map()
  for(const [key,offset,mal,count] of show.parts){
   if(key!=='a'&&!/^[1-9]\d{0,3}$/.test(key))continue
   const s=key==='a'?0:Number(key)
   if(!groups.has(s))groups.set(s,[])
   groups.get(s).push([s,offset,mal,count])
  }
  // Don't combine two different numbering schemes or guess overlapping parts.
  if(groups.has(0)&&groups.size>1)continue
  for(const parts of groups.values()){
   let end=0
   const absolute=parts[0][0]===0
   if(!absolute)parts.sort((a,b)=>a[1]-b[1])
   const segments=[]
   for(const [s,offset,mal,count] of parts){
    const start=absolute&&offset===0?end:offset
    if(!Number.isSafeInteger(start)||start<end||start>5000||!(count===0||positive(count))){segments.length=0;break}
    end=count?start+count:Infinity
    if(validId(mal))segments.push([s,start,mal,count])
   }
   for(const seg of segments){
    const [, ,mal,count]=seg
    ;(series[id]??=[]).push(seg)
    const prev=sources.get(mal)
    sources.set(mal,{count:prev&&prev.count!==count?0:count})
   }
  }
 }
 return {series,sources}
}
export function buildLabels(series,cache,checked){
 const shows={}
 for(const [id,parts] of Object.entries(series)){
  for(const [s,offset,mal,count] of parts){
   const row=cache[mal]
   if(!row?.through||count&&row.through>count||!(row.filler.length||row.recap.length))continue
   // The client checks this against the current TMDB episode counts too.
   ;(shows[id]??=[]).push([s,offset,count,row.through,row.filler,row.recap])
  }
 }
 return {version:1,checked,shows}
}
export function pending(sources,cache,now){
 const due=[]
 for(const [mal,{count}] of sources){
  const row=cache[mal]
  const ongoing=!count||row?.through<count
  const refresh=row?.retry||((row?.at||0)+(ongoing?day:14*day))
  if(row&&refresh>now)continue
  due.push({mal,count,priority:row?refresh:0})
 }
 // Give every new source a turn before retrying a failed source.
 return due.sort((a,b)=>a.priority-b.priority||Math.min(100,b.count||100)-Math.min(100,a.count||100)||a.mal-b.mal)
}
async function main(){
 const res=await fetch('https://getwatchpath.com/catalog/data/anime.json',{signal:AbortSignal.timeout(30000)})
 if(!res.ok)throw Error('Catalog unavailable')
 const index=await res.json()
 const {series,sources}=mappings(index)
 if(Object.keys(series).length<3900||sources.size<4900||!series.t30983)throw Error('Incomplete anime index')
 const cache=fs.existsSync('cache.json')?JSON.parse(fs.readFileSync('cache.json','utf8')):{}
 const start=Date.now(),due=pending(sources,cache,start)
 const budget=process.env.GITHUB_EVENT_NAME==='push'?60:360
 let ok=0,failed=0
 for(const {mal} of due){
  if(ok+failed>=budget||Date.now()-start>460000)break
  const prev=cache[mal]
  try{
   const row=await readSeries([[mal,0]])
   if(!positive(row.through)||row.through<(prev?.through||0))throw Error('Short episode list')
   cache[mal]={...row,at:start}
   ok++
  }catch(e){
   failed++
   const backoff=/HTTP 429|HTTP 503/.test(e.message)
   cache[mal]={...prev,retry:start+(backoff?3600000:day)}
   console.warn('MAL '+mal+': '+e.message)
   if(backoff)break
  }
 }
 console.log('Mapped '+Object.keys(series).length+' series, '+sources.size+' sources. Updated '+ok+', deferred '+failed+', remaining '+(due.length-ok-failed))
 if(!ok&&!failed&&fs.existsSync('cache.json'))return
 const feed=buildLabels(series,cache,start)
 const ids=[...sources.keys()]
 const attempted=ids.filter(k=>cache[k]).length
 const covered=ids.filter(k=>cache[k]?.through).length
 const total=Object.keys(index).filter(tv).length
 const report=[
  '## Anime episode labels',
  Object.keys(series).length+' of '+total+' series have usable guide mappings.',
  attempted+' of '+ids.length+' source IDs tried, '+covered+' have validated episode lists.',
  Object.keys(feed.shows).length+' series have published filler or recap flags.',
  'This batch updated '+ok+' guides and deferred '+failed+' for retry.'
 ].join('\n\n')
 const body=JSON.stringify(feed)
 const client=vm.runInNewContext(fs.readFileSync('ios/Resources/EpisodeTypes.js','utf8')+';episodeTypes')
 if(!client.install(body))throw Error('Client validation failed. Keeping the last published labels.')
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,report+'\n')
 if(body.length>1000000||!Object.keys(feed.shows).length)throw Error('Unexpected label feed')
 console.log('Publishing '+Object.keys(feed.shows).length+' series with positive flags')
 fs.writeFileSync('labels.json',body)
 fs.writeFileSync('cache.json',JSON.stringify(cache))
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main()
