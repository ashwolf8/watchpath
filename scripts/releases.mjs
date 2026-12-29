import {animeUpdates} from './anime.mjs'
// Adapted episode counts and timestamps from TVmaze, CC BY-SA 4.0.
// Only publish consecutive numbered episodes whose timestamp has passed.
// Unmapped titles, specials, renamed shows and numbering changes need review.
import fs from 'node:fs'
import vm from 'node:vm'
import {setTimeout as wait} from 'node:timers/promises'
import {pathToFileURL} from 'node:url'

const code=fs.readFileSync('ios/Resources/Releases.js','utf8')
const {releaseSources,releaseRows}=vm.runInNewContext(code+';({releaseSources,releaseRows})')
export function scan(source,episodes,now){
 const result=[]
 for(let s=source.season;s<=source.season+(source.extend?8:0);s++){
  const season=episodes.filter(e=>e.season===s&&e.number!=null&&e.type==='regular')
    .sort((a,b)=>a.number-b.number)
  const aired=season.filter(e=>e.airstamp&&Date.parse(e.airstamp)<=now)
  if(!aired.length)break
  if(aired.length>150||aired.some((e,i)=>e.number!==i+1||Date.parse(e.airstamp)<0))
   throw Error('Nonconsecutive episode numbers')
  if(s===source.season&&aired.length<source.base)throw Error('Episode total decreased')
  const times=aired.map(e=>Date.parse(e.airstamp))
  result.push([s,aired.length,Math.min(...times),Math.max(...times)])
  if(aired.length<season.length)break
 }
 return result
}
async function lookup(source){
 const url='https://api.tvmaze.com/shows/'+source.maze+'?embed=episodes'
 for(let i=0;i<3;i++){
  await wait(i?5000:650)
  try{
   const r=await fetch(url,{signal:AbortSignal.timeout(18000),redirect:'error',headers:{'user-agent':'WatchPath release calendar (getwatchpath.com)'}})
   if(!r.ok)throw Error('HTTP '+r.status)
   const data=await r.json()
   const identity=data.externals?.imdb===source.im||(!data.externals?.imdb&&source.verifiedName&&data.name===source.verifiedName)
   if(data.id!==source.maze||!identity||!Array.isArray(data._embedded?.episodes))throw Error('Check source identity')
   return data._embedded.episodes
  }catch(e){if(i===2)throw e}
 }
}
async function main(){
 const checked=Date.now()
 const previous=fs.existsSync('previous.json')?releaseRows(fs.readFileSync('previous.json','utf8')):{rows:[]}
 if(!previous)throw Error('Invalid previous feed')
 const records=new Map(previous.rows.map(row=>[row[0]+':'+row[1],row]))
 let success=0
 const log=[]
 for(const [id,source] of Object.entries(releaseSources)){
  try{
   const episodes=await lookup(source)
   const rows=scan(source,episodes,checked)
   if(!rows.length&&source.base>0)throw Error('Missing season')
   for(const row of rows){
    const key=id+':'+row[0],old=records.get(key)
    if(old&&old[2]>row[1])throw Error('Previously confirmed episodes missing')
    if(!old||row[1]>old[2])records.set(key,[id,...row])
    if(row[1]>(old?.[2]??(row[0]===source.season?source.base:0)))log.push(id+' S'+row[0]+' → '+row[1]+' episodes')
   }
   if(!source.extend&&episodes.some(e=>e.season>source.season&&e.airstamp&&Date.parse(e.airstamp)<=checked))log.push('Review new season for '+id)
   success++
  }catch(error){
   console.warn('::warning::Kept previous data for '+id+' ('+error.message+')')
   log.push('Review '+id+' — previous counts retained.')
  }
 }
 if(success<Object.keys(releaseSources).length*.8)throw Error('Too many unavailable sources, leaving feed untouched')
 const report=['# WatchPath release check',success+' verified series',...log].join('\n\n')+'\n'
 console.log(report)
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,report)
 const anime=await animeUpdates(previous.anime)
 // Serve the same reviewed cases to installed apps as the bundled guide.
 const labels=vm.runInNewContext(fs.readFileSync('ios/Resources/EpisodeTypes.js','utf8')+';episodeTypes')
 labels.update(anime)
 anime.t30983=labels.data.t30983
 const out=JSON.stringify({version:1,checked,anime,animeSource:'https://jikan.lucashdo.com/',conanSource:'https://www.detectiveconanworld.com/wiki/List_of_anime-original_cases',source:'https://www.tvmaze.com/',license:'https://creativecommons.org/licenses/by-sa/4.0/',rows:[...records.values()]},null,1)+'\n'
 if(!releaseRows(out))throw Error('Invalid release feed')
 fs.writeFileSync('episodes.json',out)
}
if(pathToFileURL(process.argv[1]).href===import.meta.url)await main()
