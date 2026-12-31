import {matchesFilters,normal} from '../catalog/search.mjs'
import {seriesId,seriesTitle,titleMatches} from '../catalog/series.mjs?v=3501'

// Country is the production origin. Separately offer Turkish originals so
// viewers can exclude co-productions filmed in a different language.
const regions='TR KR JP IN EG SA AE KW LB SY IQ JO QA MA DZ TN PS US GB CA AU AR AT BD BE BR CH CL CN CO CZ DE DK ES FI FR GR HK HU ID IE IL IR IS IT MX MY NG NL NO NZ PE PH PK PL PT RO RU SE SG TH TW UA VN ZA'.split(' ')
const names={TR:'Turkey',KR:'South Korea',AE:'UAE',US:'United States',GB:'United Kingdom',PS:'Palestine',HK:'Hong Kong'}
const display=typeof Intl.DisplayNames==='function'?new Intl.DisplayNames(['en'],{type:'region'}):null
export const countries=[['','All countries'],...regions.map(code=>[code,names[code]||display?.of(code)||code])]
const common=[[16,'Animation'],[35,'Comedy'],[80,'Crime'],[99,'Documentary'],[18,'Drama'],[10751,'Family'],[9648,'Mystery'],[37,'Western']]
const movies=[[28,'Action'],[12,'Adventure'],[14,'Fantasy'],[36,'History'],[27,'Horror'],[10402,'Music'],[10749,'Romance'],[878,'Science fiction'],[10770,'TV movie'],[53,'Thriller'],[10752,'War']]
const shows=[[10759,'Action & adventure'],[10762,'Kids'],[10763,'News'],[10764,'Reality'],[10765,'Sci-fi & fantasy'],[10766,'Soap'],[10767,'Talk'],[10768,'War & politics']]
export function genres(tab){
 const options=[...common,...(tab===1?movies:shows)].filter(([id])=>tab!==3||id!==16)
 return [['','All genres'],...options.sort((a,b)=>a[1].localeCompare(b[1])).map(([id,name])=>[String(id),name])]
}
export const fresh=()=>({country:'',genre:'',term:'',turkish:false})
export const active=f=>!!(f.country||f.genre||f.term)
export const label=(options,key)=>options.find(([k])=>k===key)?.[1]||options[0][1]

export async function filteredPage(tab,f,page,metadata,approved=null){
 const kind=tab===1?'movie':'tv',country=tab===3?'JP':f.country
 const genre=tab===3?['16',f.genre].filter(Boolean).join(','):f.genre
 const term=f.term.trim()
 // A search by name and a discovery request carry different fields. Search
 // hits can omit origin, so verify those IDs before applying the country.
 const aliases=kind==='tv'&&term&&(page===1||approved)?titleMatches(term).map(([id])=>id):[]
 const items=new Map()
 const cards=async ids=>{
  for(let i=0;i<ids.length;i+=6){
   const result=await metadata('cards',{ids:ids.slice(i,i+6).join(',')},'en')
   for(const item of result.items)items.set(item.id,item)
  }
 }
 let pages=1
 if(approved){
  const ids=[...new Set(approved.filter(id=>id[0]===kind[0]))]
  pages=Math.ceil(ids.length/18)
  await cards(ids.slice((page-1)*18,page*18))
 }else{
  const result=term?await metadata('search',{kind,query:term,page},'en'):
   await metadata('filter',{kind,page,...(country?{country}:{}),...(genre?{genre}:{})},'en')
  pages=Math.min(500,result.pages||1)
  const verify=new Set(aliases)
  for(const item of result.items){
   const id=seriesId(item.id)
   if(id!==item.id||country&&!item.origin?.length||f.turkish&&!item.language)verify.add(id)
   else items.set(id,item)
  }
  await cards([...verify].filter(id=>!items.has(id)))
 }
 const matches=[]
 for(const item of items.values()){
  if(!item.title||item.id[0]!==kind[0]||(!approved&&seriesId(item.id)!==item.id))continue
  if(!matchesFilters(item,{country,genre:f.genre}))continue
  if(tab===3&&!item.genreIds?.includes(16))continue
  if(country==='TR'&&f.turkish&&item.language!=='tr')continue
  if(approved&&term&&!aliases.includes(item.id)&&![item.title,item.original].some(t=>t&&normal(t).includes(normal(term))))continue
  matches.push({...item,title:seriesTitle(item.id,item.title,'en')})
 }
 return {items:matches,pages}
}
