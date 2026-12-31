// Deterministic checks. Neither live credentials nor a running TV are needed.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import vm from 'node:vm'
const read=f=>readFileSync(f,'utf8')
let handler,mode='family',status='ok',checked=[]
const headers={authorization:'Bearer synthetic',apikey:'test-key','content-type':'application/json'}
const testFetch=async(url,options)=>{
 if(url.includes('/rpc/')){
  assert.equal(options.headers.Authorization,headers.authorization)
  const {payload}=JSON.parse(options.body)
  assert(!('mode' in payload))
  checked.push(payload)
  return Response.json({status,mode,approved:['m3'],blocked:['m1']})
 }
 if(url.includes('/find/'))return Response.json({movie_results:[{id:2}]})
 const rating=url.includes('/1/')?'G':url.includes('/2/')?'PG-13':url.includes('/movie/3/')?'R':url.includes('/5/')?'TV-14':null
 return Response.json({results:[{iso_3166_1:'US',rating,release_dates:[{certification:rating}]}]})
}
const Deno={env:{get:key=>key==='SUPABASE_URL'?'https://example.org':'test'},serve:fn=>handler=fn}
vm.runInNewContext(stripTypeScriptTypes(read('supabase/functions/watchpath-access/index.ts','utf8')),{Deno,fetch:testFetch,Response,AbortSignal})
async function send(title,extra={},h=headers){
 const req=new Request('https://example.org/watchpath-access',{method:'POST',headers:h,body:JSON.stringify({slot:'main',op:'family-watch',title,mode:'all',...extra})})
 return (await handler(req)).json()
}
assert.equal((await send('m1',{},{})).status,'signin')
assert((await send('m1')).permitted)
assert.equal((await send('movie/tt1234567')).status,'blocked')
assert.equal(checked.at(-1).title,'m2')
assert.equal((await send('m4')).status,'blocked')
assert.equal((await send('t5')).status,'blocked')
mode='teen'
assert((await send('m2')).permitted)
assert.equal((await send('t5')).status,'blocked')
mode='older'
assert((await send('t5')).permitted)
assert.equal((await send('m3')).status,'blocked')
mode='only'
assert.deepEqual((await send('',{op:'family-list',ids:['m1','m2','m3']})).ids,['m3'])
status='required'
assert.equal((await send('m3')).status,'required')
status='blocked'
assert.equal((await send('m3')).status,'blocked')
assert.match(read('tv/app.mjs'),/viewer:\{slot,request:viewer\}/)
assert(!read('tv/app.mjs').includes('demo PIN'))
assert.match(read('ios/Resources/Player.html'),/await gate.check/)
assert.match(read('player.js'),/await gate.check/)
assert.match(read('catalog/playback.mjs'),/await gate.check/)
console.log('Verified server access decisions, IMDb resolution, maturity limits, PIN rejection, unknown ratings and integration points.')
