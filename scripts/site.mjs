import {buildTurkish} from './turkish.mjs'
import {discoverMovies,validMovies} from './turkish-movies.mjs'
import {packSchedule} from './schedule.mjs'
import {mkdirSync,cpSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import {gunzipSync} from 'node:zlib'
const dst='_site',source='_upstream'
for(const p of [dst,source,dst+'/ios/Resources'])mkdirSync(p,{recursive:true})
for(const file of ['index.html','alerts.js','episode-worker.js','watchpath.webmanifest','CNAME','account.html','account.js','cloud.js','hub.js','player.js','progress.js','watch.css','tmdb.svg','tv','catalog','ios/Resources/Controls.js','ios/Resources/Library.js','ios/Resources/EpisodeTypes.js','ios/Resources/Releases.js'])cpSync(file,dst+'/'+file,{recursive:true})
cpSync('ios/Resources/Icon60@3x.png',dst+'/watchpath-icon.png')
async function get(url,check){
 for(let n=1;n<=3;n++){
  try{
   const r=await fetch(url,{signal:AbortSignal.timeout(100000),headers:{'User-Agent':'WatchPath library (getwatchpath.com)'}})
   if(!r.ok)throw Error(url+' HTTP '+r.status)
   const body=Buffer.from(await r.arrayBuffer())
   if(!check(body))throw Error('Incomplete '+url)
   return body
  }catch(e){if(n===3)throw e;await delay(n*4000)}
 }
}
const now=new Date()
if(now.getUTCHours()<8)now.setUTCDate(now.getUTCDate()-1)
const date=now.toISOString().slice(0,10).split('-')
const stamp=[date[1],date[2],date[0]].join('_')
for(const kind of ['movie','tv_series']){
 const file=kind+'_ids_'+stamp+'.json.gz'
 const b=await get('https://files.tmdb.org/p/exports/'+file,b=>gunzipSync(b).length>10000000)
 writeFileSync(source+'/'+file,b)
}
const license=await get('https://www.afterframe.my/anime-data.txt',b=>b.includes('Open Database License 1.0'))
writeFileSync(dst+'/catalog/credits.txt',license)
writeFileSync(source+'/anime-index.json',await get('https://www.afterframe.my/anime-index.json',b=>b.length>100000&&JSON.parse(b).credit.includes('ODbL')))
writeFileSync(source+'/anime.jsonl',await get('https://github.com/cedya77/anime-offline-database/releases/latest/download/anime-offline-database.jsonl',b=>b.length>30000000))
const turkish=source+'/turkish.json'
try{await buildTurkish(turkish)}
catch(e){
 console.warn('::warning::Turkish series refresh failed. Reusing last verified list.',e.message)
 writeFileSync(turkish,await get('https://getwatchpath.com/catalog/data/turkish.json',b=>JSON.parse(b).rows?.length>=2200))
}
// Only scheduled builds crawl movie pages. Reuse the last supplemental
// list on regular deploys, including when a crawl fails.
let movies
if(process.env.TURKISH_MOVIES==='true'){
 try{
  movies=await discoverMovies()
  console.log('Turkish movie discovery',movies.counts)
 }catch(e){console.warn('::warning::Turkish movie check failed.',e.message)}
}
if(!movies){
 try{
  const r=await fetch('https://getwatchpath.com/catalog/data/turkish-movies.json',{signal:AbortSignal.timeout(20000)})
  if(r.ok){
   const old=await r.json()
   if(validMovies(old))movies=old
  }else await r.body?.cancel()
 }catch(e){console.warn('Movie supplement unavailable.',e.message)}
}
if(!movies)console.log('Using the daily movie export only.')
writeFileSync(source+'/turkish-movies.json',JSON.stringify(movies||null))
execFileSync(process.execPath,['--max-old-space-size=4608','scripts/catalog.mjs',source],{stdio:'inherit'})
execFileSync(process.execPath,['scripts/catalog-test.mjs',dst+'/catalog/data'],{stdio:'inherit'})
// Keep the catalog deployable even during a schedule outage.
const scheduleFile=dst+'/catalog/premieres.json'
try{
 const raw=await get('https://api.tvmaze.com/schedule/full',b=>JSON.parse(b).length>100)
 const feed=packSchedule(JSON.parse(raw))
 if(feed.rows.length<100)throw Error('Incomplete premiere feed')
 writeFileSync(scheduleFile,JSON.stringify(feed))
 console.log('Upcoming schedule',feed.rows.length,'episodes')
}catch(e){
 console.warn('::warning::Schedule refresh unavailable. Retaining prior broadcast dates.')
 try{
  const cached=await get('https://getwatchpath.com/catalog/premieres.json',b=>JSON.parse(b).rows?.length>100)
  writeFileSync(scheduleFile,cached)
 }catch{writeFileSync(scheduleFile,JSON.stringify({checked:0,shows:{},rows:[]}))}
}
execFileSync(process.execPath,['scripts/recent.mjs'],{stdio:'inherit'})

// Both clients use the same daily snapshot of this week's TMDB trends.
async function publishTrending(){
 const output=dst+'/catalog/trending.json'
 const {metadata}=await import('../catalog/metadata.mjs')
 const lists=await Promise.all(['movie','tv'].map(async kind=>{
  try{
   const data=await metadata('trending',{kind,page:1},'en')
   return data.items.filter(x=>x.poster&&x.title&&x.date&&x.date<=now.toISOString().slice(0,10))
  }catch{return []}
 }))
 const mixed=[]
 for(let i=0;i<20;i++)for(const list of lists){
  const x=list[i]
  if(x)mixed.push({id:x.id,title:x.title,original:x.original,date:x.date,poster:x.poster})
 }
 if(mixed.length){
  writeFileSync(output,JSON.stringify({updated:Date.now(),items:mixed}))
  console.log('Trending titles',mixed.length)
  return
 }
 try{
  const previous=await get('https://getwatchpath.com/catalog/trending.json',b=>JSON.parse(b).items?.length>0)
  writeFileSync(output,previous)
 }catch{console.warn('Trending is unavailable. Discover will still show releases.')}
}
await publishTrending()
