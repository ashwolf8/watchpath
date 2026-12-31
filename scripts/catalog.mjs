// The short-lived search cache is rebuilt from public title files with each Pages deploy.
import fs from 'node:fs'
import {validMovies} from './turkish-movies.mjs'
import {gunzipSync} from 'node:zlib'
import {join} from 'node:path'
import {bucket,words} from '../catalog/search.mjs'
import assert from 'node:assert/strict'
const src=process.argv[2],out=process.argv[3]||'_site/catalog/data'
fs.mkdirSync(out,{recursive:true})
const write=(name,obj)=>fs.writeFileSync(join(out,name+'.json'),JSON.stringify(obj))
const files=fs.readdirSync(src)
const stamp=files.find(x=>/^movie_ids_.*gz$/.test(x)).slice(10,-8)
const index=JSON.parse(fs.readFileSync(join(src,'anime-index.json'),'utf8'))
const shows=new Map()
const anime={},keys=new Set()
for(const [id,ref] of Object.entries(index.movie))keys.add(ref)
for(const seasons of Object.values(index.tv))for(const series of Object.values(seasons))for(const [,ref] of series)keys.add(ref)
for(const line of fs.readFileSync(join(src,'anime.jsonl'),'utf8').split('\n')){
 if(!line.trim())continue
 const a=JSON.parse(line)
 for(const url of a.sources||[]){
  const m=/^https:\/\/(myanimelist\.net|anilist\.co)\/anime\/([0-9]+)/.exec(url)
  if(!m)continue
  const key=(m[1]==='anilist.co'?-1:1)*Number(m[2])
  if(keys.has(key)){
   shows.set(key,{title:a.title,aliases:(a.synonyms||[]).filter(s=>s.length<120).slice(0,12),
    year:a.animeSeason?.year,poster:/^https:\/\/cdn\.myanimelist\.net\/images\/anime\/[\w./-]+$/.test(a.picture)?a.picture:'',
    count:a.status==='FINISHED'?a.episodes:0})
  }
 }
}
const meta={format:1,day:stamp,animeDate:index.generated,counts:{},size:1000,shards:{}}
const entries=[],seen=new Set()
for(const [type,prefix] of [['movie','m'],['tv_series','t']]){
 const input=gunzipSync(fs.readFileSync(join(src,type+'_ids_'+stamp+'.json.gz'))).toString()
 let pos=0
 while(pos<input.length){
  let end=input.indexOf('\n',pos)
  if(end<0)end=input.length
  const line=input.slice(pos,end);pos=end+1
  if(!line.trim())continue
  const r=JSON.parse(line),s=r.original_name||r.original_title||''
  if(r.adult||!Number.isSafeInteger(r.id)||r.id<=0)continue
  const id=prefix+r.id
  if(seen.has(id))continue
  seen.add(id)
  const row=[id,s.trim()||'TMDB '+r.id]
  entries.push({row,p:r.popularity||0})
  const ref=prefix==='t'?index.tv[r.id]:index.movie[r.id]
  if(ref!==undefined){
   const parts=prefix==='t'?Object.entries(ref).flatMap(([season,v])=>v.map(([offset,k,count])=>[season,offset,k,count])):[['0',0,ref,0]]
   const details=parts.slice().sort((a,b)=>Number(a[0]==='0')-Number(b[0]==='0')).map(([, ,k])=>shows.get(k)).filter(Boolean)
   const main=details.find(a=>a.poster)||details[0]
   anime[id]={original:s,title:main?.title||s,year:main?.year,poster:main?.poster,
    aliases:[...new Set(details.slice(0,4).flatMap(a=>[a.title,...a.aliases]))].slice(0,20),
    parts:parts.map(([season,offset,k,n])=>[season,offset,k,n||shows.get(k)?.count||0])}
  }
 }
 console.log(type,entries.length)
}
const turkish=JSON.parse(fs.readFileSync(join(src,'turkish.json'),'utf8'))
for(const [id,title,,,,,popularity] of turkish.rows){
 if(seen.has(id))continue
 seen.add(id)
 entries.push({row:[id,title],p:popularity||0})
}
write('turkish',turkish)
const movieSupplement=join(src,'turkish-movies.json')
const films=fs.existsSync(movieSupplement)&&JSON.parse(fs.readFileSync(movieSupplement,'utf8'))
if(films){
 assert(validMovies(films))
 let extra=0
 for(const [id,title,popularity] of films.rows){
  if(seen.has(id))continue
  seen.add(id)
  entries.push({row:[id,title],p:popularity})
  extra++
 }
 meta.turkishMovies={checked:films.checked,total:films.rows.length,extra}
 write('turkish-movies',films)
 const {poster,overview,rating}=films.missing||{}
 const note='Turkish movie discovery from '+new Date(films.checked).toISOString()+' found '+films.rows.length+' unique IDs. Search now includes '+extra+' beyond the daily export.'+
  (poster==null?'':' Source data lacks '+poster+' posters, '+overview+' English summaries and '+rating+' ratings.')
 console.log(note)
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,note+'\n')
}
entries.sort((a,b)=>b.p-a.p||Number(a.row[0].slice(1))-Number(b.row[0].slice(1)))
const lookup=Array.from({length:256},()=>[])
const lists={movie:[],tv:[],anime:[]},bins=Array.from({length:1024},()=>[])
for(const {row} of entries){
 const [id,title]=row
 lookup[Number(id.slice(1))%256].push(row)
 lists[id[0]==='t'?'tv':'movie'].push(row)
 if(anime[id])lists.anime.push(row)
 for(const k of new Set(words(title).map(bucket))) bins[k].push(row)
}
for(const [kind,list] of Object.entries(lists)){
 meta.counts[kind]=list.length
 for(let i=0;i<list.length;i+=meta.size)write(kind+'-'+i/meta.size,list.slice(i,i+meta.size))
}
lookup.forEach((v,i)=>write('id-'+i,v))
for(let i=0;i<bins.length;i++){
 meta.shards[i]=bins[i].length
 if(bins[i].length)write('s'+i,bins[i])
}
assert(meta.counts.movie>1000000 && meta.counts.tv>150000 && meta.counts.anime>4500)
assert(Object.values(anime).filter(a=>a.poster).length>3000)
assert(seen.has('m5801')&&seen.has('t1399')&&anime.t37854)
for(const kind of ['movie','tv'])write('spelling-'+kind,lists[kind].slice(0,16000))
write('anime',anime)
write('anime-ids',Object.keys(anime))
// The TV inventory already contains anime shows. Keep one entry per
// series, starting with a mix of anime, Turkish titles and popular TV.
const tv=new Set(lists.tv.map(r=>r[0]))
const series=new Set(['t52645','t119267','t205351','t82583','t30983','t37854','t46260','t95479'].filter(id=>tv.has(id)))
const priority=[lists.anime.filter(r=>r[0].startsWith('t')),turkish.rows,lists.tv]
for(let i=0;i<lists.tv.length;i++)for(const group of priority){
 const id=group[i]?.[0]
 if(tv.has(id))series.add(id)
}
assert(series.size===meta.counts.tv)
write('series-ids',[...series])
write('manifest',meta)
console.log('Verified public catalog',stamp,meta.counts,'anime credits',index.credit,'max shard',Math.max(...Object.values(meta.shards)))
