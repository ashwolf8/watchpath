// A daily public index keeps opening the inbox cheap for large watch paths.
// No account, device or watch history is read by this job.
import {pathIds} from '../supabase/functions/watchpath-alerts/path-ids.mjs'
import {recentSeries} from '../supabase/functions/watchpath-alerts/recent.mjs'
import {metadata} from '../catalog/metadata.mjs'
import {setTimeout as delay} from 'node:timers/promises'
import {writeFileSync} from 'node:fs'
const ids=[...new Set(Object.values(pathIds))],queue=ids.slice(),shows={}
const checked=Date.now()
async function get(key){
 const {op,id,season}=Object.fromEntries(new URLSearchParams(key))
 await delay(400)
 return metadata(op,season?{id,season}:{id},'en')
}
async function worker(){
 while(queue.length){
  const id=queue.shift()
  try{
   const row=await recentSeries(id,get,checked)
   if(!row.partial)shows[id]=row.episodes.length?row:null
  }catch{console.warn('Live lookup needed for',id)}
 }
}
await Promise.all(Array.from({length:5},worker))
console.log('Checked',Object.keys(shows).length,'of',ids.length,'path series')
writeFileSync(process.argv[2]||'_site/catalog/recent.json',JSON.stringify({checked,shows}))
