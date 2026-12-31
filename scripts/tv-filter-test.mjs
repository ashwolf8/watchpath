import assert from 'node:assert/strict'
import {fresh,filteredPage,active,genres,countries} from '../tv/filters.mjs'
import {subtitleParams} from '../catalog/playback.mjs'
import {tvSource,servers,playerError} from '../tv/transport.mjs'

const embed='https://bingeapi.st/embed/tv/123/1/2?autonext=0&sub_lang=ara&sub_os=1'
for(const [id] of [...servers,[999]]){
 const src=new URL(tvSource(embed,id))
 assert.equal(src.origin+src.pathname,embed.split('?')[0])
 assert.equal(src.searchParams.get('servers'),id&&id!==999?String(id):null)
 for(const [key,value] of new URL(embed).searchParams)assert.equal(src.searchParams.get(key),value)
}
assert.match(playerError('No streaming sources available for this title yet.'),/No source/)
assert.match(playerError(),/Still waiting/)
assert.match(playerError('Server failed'),/retry/)
console.log('Verified TV server preferences, episode identity, subtitles and playback errors.')

assert(!active(fresh()))
assert.equal(countries[1][0],'TR')
assert.equal(new Set(countries.map(([id])=>id)).size,countries.length)
assert(genres(1).some(([id])=>id==='28'))
assert(!genres(2).some(([id])=>id==='28'))

const tr={...fresh(),country:'TR',genre:'18',turkish:true}
const apple={id:'t52645',title:'Forbidden Fruit',original:'Yasak Elma',language:'tr',origin:['TR'],genreIds:[18]}
const coproduction={...apple,id:'t1',title:'English',language:'en',origin:['US','TR']}
const discover=async(op,args)=>{
 assert.equal(op,'filter')
 assert.deepEqual(args,{kind:'tv',page:2,country:'TR',genre:'18'})
 return {pages:1020,items:[apple,coproduction,{...apple,id:'t2',origin:['KR']},{...apple,id:'t3',genreIds:[80]}]}
}
const results=await filteredPage(2,tr,2,discover)
assert.equal(results.pages,500)
assert.deepEqual(results.items.map(item=>item.title),['The Forbidden Apple'])
assert.equal((await filteredPage(2,{...tr,turkish:false},2,discover)).items.length,2)
for(const term of ['The Forbidden Apple','التفاحة المحرمة','Yasak Elma']){
 const r=await filteredPage(2,{...tr,term},1,async(op,args)=>{
  if(op==='search'){
   assert.equal(args.query,term)
   return {items:[{...apple,id:'t121461'}]}
  }
  assert.equal(op,'cards')
  assert.equal(args.ids,apple.id)
  return {items:[apple]}
 })
 assert.deepEqual(r.items.map(x=>x.id),[apple.id])
}
const allowed=await filteredPage(2,tr,1,async(op,args)=>{
 assert.equal(op,'cards')
 assert.equal(args.ids,'t1')
 return {items:[coproduction]}
},['m9','t1'])
assert.deepEqual(allowed.items,[])
const movie=await filteredPage(1,{...tr,term:'Movie'},1,async(op,args)=>{
 if(op==='search')return {items:[{id:'m1',title:'Movie'}]}
 assert.equal(op,'cards')
 assert.equal(args.ids,'m1')
 return {items:[{...apple,id:'m1',title:'Movie'}]}
})
assert.equal(movie.items[0].id,'m1')
const anime=await filteredPage(3,{...fresh(),genre:'18'},1,async(op,args)=>{
 assert.deepEqual(args,{kind:'tv',country:'JP',genre:'16,18',page:1})
 return {items:[{...apple,id:'t4',origin:['JP']},{...apple,id:'t5',origin:['JP'],genreIds:[16,18]}]}
})
assert.deepEqual(anime.items.map(x=>x.id),['t5'])
assert.equal(subtitleParams(),'')
assert.equal(subtitleParams('ara&extra=1'),'')
assert.equal(subtitleParams('ara'),'&sub_lang=ara')
assert.equal(subtitleParams('ara-os'),'&sub_lang=ara&sub_os=1')
console.log('Verified TV filters, Turkish originals, aliases, approved titles, anime, paging and subtitle options.')
