import {metadata} from '../catalog/metadata.mjs'
import {pool,parallel} from './episode-pool.mjs'

// TMDB discover limits each query to 500 pages. Split larger lists into
// non-overlapping calendar ranges. The full daily ID export is still loaded.
export async function turkishMovies(fetchPage){
 const titles=new Map(),counts={},missing={poster:0,overview:0,rating:0}
 for(const group of ['tr','turkish']){
  const seen=new Set()
  const read=async(page,dates)=>{
   const r=await fetchPage(group,page,dates)
   if(r.page!==page||!Number.isSafeInteger(r.total)||r.total<0||
      r.pages!==Math.ceil(r.total/20)||!Array.isArray(r.items)||r.items.length>20||r.total>0&&!r.items.length)
    throw Error('Invalid movie page '+page)
   for(const item of r.items){
    const {id,original,title,popularity}=item
    const name=(original||title||'').trim()
    if(item.adult||!/^m[1-9]\d{0,8}$/.test(id)||!name)throw Error('Invalid Turkish movie')
    seen.add(id)
    if(!titles.has(id)){
     titles.set(id,[id,name,Number(popularity)||0])
     if(!item.poster)missing.poster++
     if(!item.overview?.trim())missing.overview++
     if(!(item.votes>0&&item.rating>0))missing.rating++
    }
   }
   return r
  }
  let dated=0
  const range=async(lo,hi,dates)=>{
   const first=await read(1,dates)
   if(first.pages>500){
    if(lo===hi)throw Error('Movie year over page limit')
    const mid=Math.floor((lo+hi)/2)
    await range(lo,mid,{gte:lo+'-01-01',lte:mid+'-12-31'})
    await range(mid+1,hi,{gte:(mid+1)+'-01-01',lte:hi+'-12-31'})
   }else{
    dated+=first.total
    await parallel(Array.from({length:Math.max(0,first.pages-1)},(_,i)=>i+2),3,page=>read(page,dates))
   }
   return first.total
  }
  const total=await range(1800,2199,{})
  if(!total||!seen.size)throw Error('Empty Turkish movie list')
  counts[group]={total,paged:dated,unique:seen.size}
 }
 return {checked:Date.now(),counts,missing,rows:[...titles.values()].sort((a,b)=>a[0].localeCompare(b[0]))}
}

export function validMovies(data,now=Date.now()){
 return data&&Number.isSafeInteger(data.checked)&&data.checked<=now+60000&&now-data.checked<7*86400000&&
  Array.isArray(data.rows)&&data.rows.length>=1000&&data.rows.every(row=>Array.isArray(row)&&
   /^m[1-9]\d{0,8}$/.test(row[0])&&typeof row[1]==='string'&&row[1].trim()&&Number.isFinite(row[2]))&&
  new Set(data.rows.map(row=>row[0])).size===data.rows.length
}

export async function discoverMovies(){
 const end=Date.now()+10*60000
 const requests=pool(260,3,()=>Date.now()>end)
 const data=await turkishMovies((group,page,dates)=>requests.run(()=>
  metadata('origin',{kind:'movie',group,page,...dates},'en')))
 if(!validMovies(data))throw Error('Suspicious Turkish movie index')
 for(const [group,{total,paged,unique}] of Object.entries(data.counts)){
  if(!paged||unique<paged*.98)throw Error('Incomplete movie discovery for '+group)
  if(unique<total)console.warn('::warning::Movie discovery for '+group+' returned '+unique+' distinct IDs of '+total+'. Keeping the full daily export as the base.')
 }
 return data
}
