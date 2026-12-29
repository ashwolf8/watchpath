// Rebuild both overlapping TV lists regularly. Don't publish a partial crawl.
import {metadata} from '../catalog/metadata.mjs'
import {setTimeout as delay} from 'node:timers/promises'
import {writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
export async function turkishSeries(fetchPage){
 const byId=new Map(),counts={}
 for(const group of ['tr','turkish']){
  const seen=new Set()
  const first=await fetchPage(group,1)
  if(first.pages>500||first.pages<1||first.pages!==Math.ceil(first.total/20))throw Error('Unexpected discover page count')
  const add=(r,page)=>{
   if(r.page!==page||!r.items.length||!Array.isArray(r.items))throw Error('Missing Turkish TV page '+page)
   for(const {id,original,title,date,rating,votes,popularity} of r.items){
    if(!/^t[1-9]\d{0,8}$/.test(id)||!(title||original))throw Error('Invalid Turkish title')
    seen.add(id)
    const row=[id,original||title,original!==title?title:'',date||'',votes>0?rating:0,votes||0,popularity||0]
    if(!byId.has(id))byId.set(id,row)
   }
  }
  add(first,1)
  let page=2
  await Promise.all(Array.from({length:4},async()=>{
   while(page<=first.pages){
    const p=page++
    add(await fetchPage(group,p),p)
   }
  }))
  if(seen.size<first.total)throw Error('Incomplete '+group+' result set')
  counts[group]={pages:first.pages,total:first.total,unique:seen.size}
 }
 return {counts,rows:[...byId.values()].sort((a,b)=>b[6]-a[6]||a[0].localeCompare(b[0]))}
}
export async function buildTurkish(path){
 let next=0
 const result=await turkishSeries(async(group,page)=>{
  for(let attempt=0;attempt<4;attempt++){
   const at=Math.max(next,Date.now())
   next=at+180
   await delay(at-Date.now())
   try{return await metadata('origin',{kind:'tv',group,page},'en')}
   catch(e){if(attempt===3)throw e;await delay((attempt+1)*1800)}
  }
 })
 if(result.rows.length<2200)throw Error('Turkish index unexpectedly small')
 console.log('Turkish series',result.counts,'combined',result.rows.length)
 writeFileSync(path,JSON.stringify({...result,checked:Date.now()}))
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await buildTurkish(process.argv[2])
