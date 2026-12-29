import {normal,rank} from './search.mjs'
import {seriesId,aliasRank} from './series.mjs?v=3260'
export const regions={'':'All',jp:'Japanese',kr:'Korean',in:'Indian',ar:'Arabic',tr:'Turkish'}
const fold=s=>normal(s).replaceAll('ı','i')
export function turkishMatches(rows,term,year,order){
 const query=fold(term),groups=[[],[],[],[]]
 for(const row of rows){
  const [id,original,english,date,,votes]=row
  if(seriesId(id)!==id)continue
  if(year&&!date.startsWith(year)||order==='top'&&votes<10)continue
  const score=!query||id.slice(1)===query?0:Math.min(rank(fold(original),query),rank(fold(english),query),aliasRank(id,query))
  if(score<4)groups[score].push(row)
 }
 if(order==='top')for(const group of groups)group.sort((a,b)=>b[4]-a[4]||b[5]-a[5])
 return groups.flat()
}
export async function regionalPage({kind,group,year,term,order,page,size,lang,part,metadata,active}){
 if(kind==='tv'&&group==='tr'){
  const list=turkishMatches((await part('turkish')).rows,term,year,order)
  return {rows:list.slice(page*size,(page+1)*size).map(r=>r.slice(0,2)),pages:Math.ceil(list.length/size),count:list.length}
 }
 if(!term){
  const dates=year?{gte:year+'-01-01',lte:year+'-12-31'}:{}
  const result=await metadata('origin',{kind,group,order,page:page+1,...dates},lang)
  return {rows:result.items.map(x=>[x.id,x.original||x.title]),pages:result.pages,count:result.total}
 }
 const numeric=/^[1-9]\d{0,8}$/.test(term)
 const found=numeric?{items:[],pages:1}:await metadata('search',{kind,query:term,page:page+1},lang)
 let items=found.items
 // Movie search results omit production countries. Resolve the IDs before filtering.
 if(numeric||kind==='movie'&&group!=='ar'){
  const ids=numeric?[kind[0]+term]:items.map(x=>x.id)
  items=[]
  for(let i=0;i<ids.length;i+=6){
   if(i)await new Promise(resolve=>setTimeout(resolve,315))
   if(!active())return
   const details=await metadata('cards',{ids:ids.slice(i,i+6).join(',')},lang)
   items.push(...details.items)
  }
 }
 const matches=items.filter(x=>(group==='ar'?x.language==='ar':x.origin?.includes(group.toUpperCase()))&&(!year||x.date?.startsWith(year)))
 return {rows:matches.map(x=>[x.id,x.original||x.title]),pages:found.pages}
}
