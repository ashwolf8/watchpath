import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import {scan} from './releases.mjs'
const read=file=>fs.readFileSync(file,'utf8')
const lib=['Library','Releases'].map(k=>read('ios/Resources/'+k+'.js')).join('\n')
const catalog=read('ios/Resources/catalog.json'),html=read('index.html')
const web=vm.createContext({})
const phone=vm.createContext({catalog})
const run=(code,ctx=phone)=>vm.runInContext(code,ctx)
run(lib+'\n'+read('ios/Resources/Plan.js')+'\nsetup(catalog,"","test")')
const lines=html.split('\n')
const data=['items','totals','posters','guide','detailsById'].map(k=>lines.find(v=>v.startsWith('const '+k+'='))).join('\n')
const store=new Map()
Object.assign(web,{store,rawStore:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}})
run(lib+'\n'+data+String.raw`
const deviceStore=rawStore,watched=new Set(),historyData={episodes:{}},TRACK='tracking'
function save(){}
`+read('hub.js').split('const destinations=')[0],web)
for(const script of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(script[1])
function parity(){
 const counts=run('Object.fromEntries(items.map(f=>[f.id,totals[f.id]||0]))',web)
 for(const f of run('db.films'))assert.equal(counts[f.id],f.episodes,f.id)
 assert.equal(Object.keys(counts).length,run('db.films.length'))
 for(const g of run('franchises')){
  assert(g.ids.every(id=>id in counts),g.key)
  if(g.order)assert.deepEqual([...g.ids].sort(),[...g.order].sort(),g.key)
 }
}
parity()
assert(run('Object.entries(releaseSources).every(([id,s])=>F[id].im===s.im&&F[id].episodes===s.base)'))
assert(run('playable(F["avengers-doomsday"])&&playable(F.visionquest)'))
assert(run('!F["avengers-doomsday"].upcoming&&!F.visionquest.upcoming',phone))
assert(run('items.filter(f=>["avengers-doomsday","visionquest"].includes(f.id)).every(f=>!f.upcoming)',web))
run("for(const g of franchises){groupKey=g.key;screen='Collection';render();byTimeline=true;render()}screen='Library';render()")
const id='potter-13918446-season-1'
run('complete(F["'+id+'"],true)')
run('watched.add("'+id+'")',web)
const now=Date.now()
const feed=JSON.stringify({version:1,checked:now,rows:[[id,1,3,now-10000000,now-1],['lib-11198330-season-3',4,1,now-100,now-1]]})
phone.feed=web.feed=feed
assert.equal(run('updateCatalog(feed)'),2)
assert.equal(run('updateCatalog(feed)'),0)
run('importFeed(feed);updateSizes()',web)
parity()
assert.equal(run('count(F["'+id+'"])'),2)
assert.equal(run('firstVideo(F["'+id+'"])'),2)
assert.equal(run('watched.has("'+id+'")',web),false)
assert.equal(run('historyData.episodes["'+id+'"].join(",")',web),'1,2')
assert.equal(run('playback("lib-11198330-season-4")!==null'),true)
assert.equal(run('updateCatalog("invalid")'),0)
assert.equal(run("releaseRows(JSON.stringify({version:1,checked:1,rows:[['bad',1,9,0,1]]}))"),null)
const ep=(n,t)=>({type:'regular',season:1,number:n,airstamp:new Date(t).toISOString()})
assert.equal(scan({season:1,base:0},[ep(1,now-1),ep(2,now+1)],now)[0][1],1)
assert.throws(()=>scan({season:1,base:0},[ep(2,now-1)],now))
assert.equal(run("isScheduled('blade')"),true)
console.log('Validated web/iOS parity, all collections, episode growth, sync keys, future dates and malformed input.')

assert.equal(run(`catalogWrite('m5801',JSON.stringify({title:'Film',state:1}))`),true)
assert(JSON.parse(run(`catalogState('saved')`)).saved.m5801)
assert.equal(run(`catalogWrite('p:target','')`),false)
assert.equal(run(`catalogWrite('m5801','')`),true)

const nav=run(`screen='Library';show(F.visionquest);render()[0].find(e=>e[1].includes("TMDB"))`)
assert.equal(run('act('+nav[8]+')'),run('"catalog:tv:"+F.visionquest.im'))
const {picture,rating,runtime}=await import('../catalog/metadata.mjs')
assert.equal(picture('/p.jpg'),'https://image.tmdb.org/t/p/w342/p.jpg')
assert.equal(picture('https://example.org/p.jpg'),'')
assert.equal(rating({rating:8.735,votes:4}),'★ 8.7')
assert.equal(rating({rating:0,votes:0}),'')
assert.equal(runtime(135),'2h 15m')
assert(!read('catalog/metadata.mjs').includes('TMDB_READ_TOKEN'))
console.log('Verified native catalog entry, poster URLs, votes and runtime.')
