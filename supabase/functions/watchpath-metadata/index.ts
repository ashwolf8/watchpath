// Public read-only catalog. No account data, client-controlled destinations or credentials in responses.
const origin='https://getwatchpath.com'
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'apikey,content-type','Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Max-Age':'86400','Vary':'Origin'}
const reply=(body:unknown,status=200,seconds=0)=>Response.json(body,{status,headers:{...cors,'Cache-Control':seconds?'private, max-age='+seconds:'no-store'}})
const cache=new Map<string,{until:number,value:any}>()
const pending=new Map<string,Promise<any>>()
const recent:number[]=[]
let pause=0
const token=(Deno.env.get('TMDB_READ_TOKEN')||'').trim().replace(/^Bearer\s+/i,'')
const published=Object.values(JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')||'{}'))
const valid=/^[mt][1-9]\d{0,8}$/
function type(id:string){return id[0]==='m'?'movie':'tv'}
function addr(id:string){return type(id)+'/'+id.slice(1)}
function get(path:string,lang:string,params:Record<string,string>={}):Promise<any>{
 const url='https://api.themoviedb.org/3/'+path+'?'+new URLSearchParams({language:lang,...params})
 const hit=cache.get(url)
 if(hit&&hit.until>Date.now())return Promise.resolve(hit.value)
 if(pending.has(url))return pending.get(url)!
 const call=(async()=>{
  const now=Date.now()
  while(recent.length&&recent[0]<now-1000)recent.shift()
  if(now<pause||recent.length>=28||pending.size>=20)throw 429
  recent.push(now)
  const r=await fetch(url,{headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(9000)})
  if(r.status===429)pause=Date.now()+1000*Math.min(60,Number(r.headers.get('Retry-After'))||5)
  if(!r.ok){await r.body?.cancel();throw r.status}
  const obj=await r.json()
  if(obj.adult===true)throw 404
  if(cache.size>=90)cache.delete(cache.keys().next().value!)
  if(!params.query&&Number(r.headers.get('content-length')||0)<500000)cache.set(url,{value:obj,until:Date.now()+900000})
  return obj
 })().finally(()=>pending.delete(url))
 pending.set(url,call)
 return call
}
function basic(d:any,kind:string){
 return {id:kind[0]+d.id,title:d.title||d.name||d.original_title||d.original_name,original:d.original_title||d.original_name,
 genreIds:d.genre_ids||d.genres?.map((g:any)=>g.id)||[],origin:d.origin_country||d.production_countries?.map((c:any)=>c.iso_3166_1),language:d.original_language,popularity:d.popularity,
 date:d.release_date||d.first_air_date,poster:d.poster_path,backdrop:d.backdrop_path,
 rating:d.vote_average,votes:d.vote_count,overview:d.overview||''}
}
function compact(row:any,kind:string){
 const {id,title,original,date,poster,rating,votes,genreIds}=basic(row,kind)
 return {id,title,original,date,poster,rating,votes,genreIds}
}
async function info(id:string,lang:string,full=false){
 // Some localized TMDB responses lag the primary record. Keep numeric fields in sync.
 const base=await get(addr(id),'en-US',lang==='ar-SA'&&!full?{append_to_response:'translations'}:full?{append_to_response:'credits,videos,external_ids',include_video_language:'ar,en,null'}:{})
 const meta=basic(base,type(id))
 if(meta.id!==id)throw 404
 const runtime=base.runtime||base.episode_run_time?.[0]||base.last_episode_to_air?.runtime
 if(!full){
  const ar=base.translations?.translations?.find((x:any)=>x.iso_639_1==='ar')?.data
  if(ar){meta.title=ar.title||ar.name||meta.title;meta.overview=ar.overview||meta.overview}
  return {...meta,runtime,episodes:base.number_of_episodes}
 }
 const d=lang==='ar-SA'?await get(addr(id),lang,{append_to_response:'credits,videos',include_video_language:'ar,en,null'}).catch(()=>base):base
 if(d.id!==base.id)throw 404
 meta.title=d.title||d.name||meta.title
 meta.overview=d.overview||meta.overview
 meta.poster=d.poster_path||meta.poster
 meta.backdrop=d.backdrop_path||meta.backdrop
 const trailers=(d.videos?.results||[]).filter((v:any)=>v.site==='YouTube'&&v.official&&v.type==='Trailer'&&/^[\w-]{11}$/.test(v.key))
 return {...meta,im:base.external_ids?.imdb_id||base.imdb_id,runtime,genres:d.genres?.map((g:any)=>g.name),
  collection:base.belongs_to_collection?.id,
  people:(d.credits?.cast||base.credits?.cast||[]).filter((p:any)=>!p.adult&&p.id&&p.name).slice(0,16)
   .map((p:any)=>({id:p.id,name:p.name,role:p.character?.slice(0,120),photo:p.profile_path})),
  cast:d.credits?.cast?.slice(0,8).map((p:any)=>p.name),
  directors:d.credits?.crew?.filter((p:any)=>p.job==='Director').map((p:any)=>p.name).slice(0,5),
  creators:d.created_by?.map((p:any)=>p.name),trailer:(trailers.find((v:any)=>v.iso_639_1===lang.slice(0,2))||trailers[0])?.key,
  seasons:base.seasons?.map((s:any)=>[s.season_number,d.seasons?.find((v:any)=>v.season_number===s.season_number)?.name||s.name,s.episode_count,s.air_date]),episodes:base.number_of_episodes}
}
Deno.serve(async req=>{
 const from=req.headers.get('Origin')
 if(from&&from!==origin)return reply({error:'origin'},403)
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors})
 if(req.method!=='GET')return reply({error:'method'},405)
 const key=req.headers.get('apikey')
 if(!key?.startsWith('sb_publishable_')||!published.includes(key))return reply({error:'app_key'},401)
 if(!token)return reply({error:'not_configured'},503)
 const q=new URL(req.url).searchParams,arg=(s:string)=>q.get(s)||''
 const id=arg('id'),lang=arg('lang')==='ar'?'ar-SA':'en-US',kind=arg('kind')
 try{
  // Public credits and film collections. Keep the response bounded even for
  // actors with hundreds of credits. Never infer a franchise from a title.
  if(arg('op')==='person'&&/^[1-9]\d{0,8}$/.test(id)){
   const person=await get('person/'+id,lang,{append_to_response:'combined_credits'})
   if(String(person.id)!==id)throw 404
   const seen=new Set<string>(),items=[]
   const rows=(person.combined_credits?.cast||[]).filter((x:any)=>!x.adult&&x.id&&['movie','tv'].includes(x.media_type)&&x.poster_path)
   rows.sort((a:any,b:any)=>(b.vote_count||0)-(a.vote_count||0))
   for(const x of rows){
    const card=compact(x,x.media_type)
    if(seen.has(card.id))continue
    seen.add(card.id)
    items.push({...card,role:x.character?.slice(0,120)})
    if(items.length===36)break
   }
   return reply({name:person.name,photo:person.profile_path,bio:person.biography?.slice(0,1600),born:person.place_of_birth,items},200,86400)
  }
  if(arg('op')==='collection'&&/^[1-9]\d{0,8}$/.test(id)){
   const collection=await get('collection/'+id,lang)
   if(String(collection.id)!==id)throw 404
   const items=(collection.parts||[]).filter((x:any)=>!x.adult&&x.id).map((x:any)=>compact(x,'movie'))
   items.sort((a:any,b:any)=>(a.date||'9999').localeCompare(b.date||'9999'))
   return reply({name:collection.name,items:items.slice(0,150)},200,86400)
  }
  if(arg('op')==='similar'&&valid.test(id)){
   const data=await get(addr(id)+'/similar',lang)
   return reply({items:data.results.filter((r:any)=>!r.adult&&r.poster_path).map((r:any)=>compact(r,type(id)))},200,3600)
  }

  if(arg('op')==='related'){
   const seed=arg('seed')
   let key=seed
   if(/^[mt]tt\d{5,10}$/.test(seed)){
    const found=await get('find/'+seed.slice(1),lang,{external_source:'imdb_id'})
    const row=found[type(seed)+'_results']?.find((x:any)=>!x.adult)
    if(!row)return reply({seed,items:[]},200,1800)
    key=seed[0]+row.id
   }
   if(!valid.test(key))return reply({error:'bad_seed'},400)
   let data=await get(addr(key)+'/recommendations',lang)
   if(!data.results?.length)data=await get(addr(key)+'/similar',lang)
   const items=data.results.filter((r:any)=>!r.adult&&r.poster_path&&r.id!==Number(key.slice(1))).map((r:any)=>{
    const {id,title,original,date,poster,rating,votes,genreIds}=basic(r,type(key))
    return {id,title,original,date,poster,rating,votes,genreIds}
   })
   return reply({seed,source:key,items},200,3600)
  }
  if(arg('op')==='soon'&&['movie','tv','anime'].includes(kind)){
   const anime=kind==='anime',media=anime?'tv':kind
   const page=arg('page')||'1'
   if(!/^(?:[1-9]|[1-4][0-9]|50)$/.test(page))return reply({error:'page'},400)
   const day=(offset:number)=>new Date(Date.now()+offset*86400000).toISOString().slice(0,10)
   const field=media==='movie'?'primary_release_date':'first_air_date'
   const data=await get('discover/'+media,lang,{page,sort_by:'popularity.desc',include_adult:'false',
    [field+'.gte']:day(0),[field+'.lte']:day(365),...(anime?{with_genres:'16',with_original_language:'ja'}:{})})
   const items=data.results.filter((v:any)=>!v.adult&&(v.name||v.title)).map((v:any)=>basic(v,media))
    .filter((v:any)=>v.date>=day(0)&&v.date<=day(365)).sort((a:any,b:any)=>a.date.localeCompare(b.date))
   return reply({items,pages:Math.min(50,data.total_pages)},200,1800)
  }
  if(arg('op')==='filter'&&(kind==='movie'||kind==='tv')){
   const p=arg('page')||'1',year=arg('year'),country=arg('country'),genre=arg('genre'),score=arg('rating')
   if(!/^[1-9]\d{0,2}$/.test(p)||Number(p)>500||year&&!/^(18|19|20|21)\d\d$/.test(year)||
    country&&!/^([A-Z]{2}|arabic)$/.test(country)||genre&&!/^\d{1,5}(,\d{1,5})?$/.test(genre)||
    score&&!/^[1-9]$/.test(score))return reply({error:'bad_filter'},400)
   const params:Record<string,string>={page:p,include_adult:'false',sort_by:arg('order')==='top'?'vote_average.desc':'popularity.desc'}
   if(year)params[kind==='movie'?'primary_release_year':'first_air_date_year']=year
   if(country==='arabic')params.with_original_language='ar'
   else if(country)params.with_origin_country=country
   if(genre)params.with_genres=genre
   if(score)params['vote_average.gte']=score
   if(arg('order')==='top')params['vote_count.gte']='10'
   const data=await get('discover/'+kind,lang,params)
   return reply({items:data.results.filter((r:any)=>!r.adult).map((r:any)=>basic(r,kind)),pages:Math.min(500,data.total_pages)},200,1200)
  }

  // Compact read-only batches for the public catalog's completeness scan.
  // The token never leaves this service. Each call costs at most six TMDB reads.
  if(arg('op')==='scan'){
   const keys=[...new Set(arg('keys').split(','))]
   if(keys.length>6||!keys.every(k=>/^t[1-9]\d{0,8}(:[1-9]\d{0,3})?$/.test(k)))return reply({error:'bad_batch'},400)
   const results=await Promise.all(keys.map(async key=>{
    const [id,n]=key.split(':')
    try{
     if(n){
      const d=await get(addr(id)+'/season/'+n,'en-US')
      if(d.season_number!==Number(n)||!Array.isArray(d.episodes))throw 502
      return {key,rows:d.episodes.map((e:any)=>[e.episode_number,e.air_date])}
     }
     const d=await get(addr(id),'en-US',{append_to_response:'external_ids'})
     if('t'+d.id!==id||!Array.isArray(d.seasons))throw 502
     const ev=(v:any)=>v?.season_number>0&&v?.episode_number>0?[v.season_number,v.episode_number,v.air_date]:null
     return {key,im:d.external_ids?.imdb_id,tvdb:d.external_ids?.tvdb_id,status:d.status,
      first:d.first_air_date,last:ev(d.last_episode_to_air),next:ev(d.next_episode_to_air),
      seasons:d.seasons.filter((s:any)=>s.season_number>0).map((s:any)=>[s.season_number,s.episode_count,s.air_date])}
    }catch(e){return {key,error:e===404?404:e===429?429:502}}
   }))
   return reply({results},200,results.some(x=>'error' in x)?0:900)
  }
  // Public series metadata only. Library membership stays in the client.
  if(arg('op')==='schedule'&&valid.test(id)&&id[0]==='t'){
   const show=await get(addr(id),lang,{append_to_response:'external_ids'})
   if('t'+show.id!==id)throw 404
   const event=(e:any)=>e?.season_number>0&&e?.episode_number>0&&e.air_date?[e.episode_number,e.name,e.air_date,e.season_number]:null
   const seasons=show.seasons?.filter((s:any)=>s.season_number>0).map((s:any)=>[s.season_number,s.air_date,s.episode_count])||[]
   return reply({id,title:show.name||show.original_name,poster:show.poster_path,im:show.external_ids?.imdb_id,
    tvdb:show.external_ids?.tvdb_id,status:show.status,next:event(show.next_episode_to_air)||(!show.last_episode_to_air&&show.first_air_date>=new Date().toISOString().slice(0,10)?[1,'Premiere',show.first_air_date,1]:null),last:event(show.last_episode_to_air),seasons},200,1200)
  }
  if(arg('op')==='detail'&&valid.test(id))return reply(await info(id,lang,true),200,3600)
  if(arg('op')==='cards'){
   const ids=[...new Set(arg('ids').split(','))]
   if(ids.length<=6&&ids.every(i=>valid.test(i))){
    const result=await Promise.allSettled(ids.map(i=>info(i,lang)))
    const items=result.flatMap(r=>r.status==='fulfilled'?[r.value]:[])
    if(!items.length)throw (result[0] as PromiseRejectedResult).reason
    return reply({items},200,items.length===ids.length?3600:0)
   }
  }
  if(arg('op')==='season'&&valid.test(id)&&id[0]==='t'&&/^\d{1,4}$/.test(arg('season'))){
   const s=await get(addr(id)+'/season/'+arg('season'),lang)
   return reply({episodes:s.episodes.map((e:any)=>[e.episode_number,e.name,e.air_date,e.runtime,e.overview?.slice(0,800),e.still_path])},200,1200)
  }
  if(kind==='movie'||kind==='tv'){
   if(arg('op')==='find'&&/^tt\d{5,10}$/.test(arg('imdb'))){
    const d=await get('find/'+arg('imdb'),lang,{external_source:'imdb_id'})
    const item=d[kind+'_results']?.find((a:any)=>!a.adult)
    if(!item)throw 404
    return reply(basic(item,kind),200,3600)
   }
   const route=arg('op'),p=arg('page')||'1'
   if(/^[1-9]\d{0,2}$/.test(p)&&Number(p)<=500){
    const params:Record<string,string>={page:p}
    if(route==='origin'){
     const group=arg('group')
     const filters:Record<string,Record<string,string>>={
      jp:{with_origin_country:'JP'},kr:{with_origin_country:'KR'},in:{with_origin_country:'IN'},
      ar:{with_original_language:'ar'},tr:{with_origin_country:'TR'},turkish:{with_original_language:'tr'}
     }
     if(!Object.hasOwn(filters,group))return reply({error:'unknown_group'},400)
     const params:Record<string,string>={...filters[group],page:p,include_adult:'false',sort_by:'popularity.desc'}
     if(arg('order')==='top'){
      params.sort_by='vote_average.desc'
      params['vote_count.gte']='10'
     }
     if(kind==='tv'&&!arg('gte')&&!arg('lte'))params.include_null_first_air_dates='true'
     const date=kind==='tv'?'first_air_date':'primary_release_date'
     for(const key of ['gte','lte']){
      const v=arg(key)
      if(!v)continue
      if(!/^(18|19|20|21)\d\d-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v)))return reply({error:'bad_date'},400)
      params[date+'.'+key]=v
     }
     const data=await get('discover/'+kind,lang,params)
     return reply({items:data.results.filter((a:any)=>!a.adult).map((a:any)=>basic(a,kind)),page:data.page,pages:data.total_pages,total:data.total_results},200,3600)
    }
    let path=''
    if(route==='search'&&arg('query').trim()&&arg('query').length<=120){
     params.query=arg('query').trim();params.include_adult='false';path='search/'+kind
    }
    if(route==='trending')path='trending/'+kind+'/week'
    if(route==='top')path=kind+'/top_rated'
    if(path){
     const data=await get(path,lang,params)
     return reply({items:data.results.filter((a:any)=>!a.adult).map((a:any)=>basic(a,kind)),pages:Math.min(data.total_pages,500)},200,route==='search'?0:1200)
    }
   }
  }
  return reply({error:'invalid_request'},400)
 }catch(e){
  const status=e===429?429:e===404?404:502
  return reply({error:e===401||e===403?'upstream_auth':status===429?'busy':status===404?'missing':'unavailable'},status)
 }
})
