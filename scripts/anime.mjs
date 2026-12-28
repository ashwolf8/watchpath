// Jikan Edge exposes MyAnimeList episode filler and recap flags.
// Only use verified regular-series MAL IDs. No season 0 or inferred missing episodes.
import {setTimeout as wait} from 'node:timers/promises'
export const ranges={
 t46260:[[20,220]],t31910:[[1735,500]],t30984:[[269,366]],t37854:[[21,0]],
 t12609:[[223,153]],t12971:[[813,291]],t62715:[[30694,131]],t73223:[[34572,170]],
 t70881:[[34566,293]],t30983:[[235,0]]
}
export function appendPage(rows,state,offset=0){
 for(const e of rows){
  if(!Number.isInteger(e.number)||e.number!==state.n+1||typeof e.filler!=='boolean'||typeof e.recap!=='boolean')throw Error('Unexpected episode sequence')
  state.n++
  if(e.recap)state.recap.push(offset+state.n)
  else if(e.filler)state.filler.push(offset+state.n)
 }
}
export async function readSeries(segments){
 const out={filler:[],recap:[],through:0}
 for(const [id,count] of segments){
  const state={n:0,filler:out.filler,recap:out.recap}
  for(let page=1;page<=30;page++){
   await wait(1120)
   const res=await fetch('https://jikan.lucashdo.com/v1/anime/'+id+'/episodes?page='+page,{signal:AbortSignal.timeout(10000),headers:{'User-Agent':'WatchPath episode tags (getwatchpath.com)'}})
   if(!res.ok)throw Error('Jikan HTTP '+res.status)
   const data=await res.json()
   if(page>1&&data.meta?.pagination?.page===page&&data.meta.pagination.hasNextPage===false&&data.data?.length===0&&state.n===(page-1)*100)break
   if(data.meta?.pagination?.page!==page||!data.data?.length||typeof data.meta?.pagination?.hasNextPage!=='boolean')throw Error('Incomplete page')
   appendPage(data.data,state,out.through)
   if(state.n===count||!data.meta.pagination.hasNextPage)break
   if(page===30)throw Error('Too many pages')
  }
  if(count&&state.n!==count)throw Error('Check numbering '+id+' ('+state.n+' of '+count+')')
  out.through+=state.n
 }
 return out
}
export async function animeUpdates(prior={}){
 const out={...prior}
 let failures=0
 for(const [id,parts] of Object.entries(ranges)){
  try{
   const row=await readSeries(parts)
   if(row.through<(prior[id]?.through||0))throw Error('Previous coverage was longer')
   out[id]=row
   console.log(id,row.through,'episodes,',row.filler.length,'filler,',row.recap.length,'recaps')
   failures=0
  }catch(e){
   console.warn('::warning::Kept prior anime labels for '+id+' - '+e.message)
   if(++failures>=3)break
  }
 }
 return out
}
