// Run with node --experimental-vm-modules ios/Tests/Navigation.mjs and jsdom installed.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {JSDOM} from 'jsdom'
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
const phone=vm.createContext({catalog:read('../Resources/catalog.json')})
const run=code=>vm.runInContext(code,phone)
for(const name of ['Library','EpisodeTypes','Releases','Plan'])run(read('../Resources/'+name+'.js'))
run('setup(catalog,"","phone")')
const sections={movie:'Movies',tv:'TV Shows',anime:'Anime',schedule:'Schedule',downloads:'Downloads'}
for(const start of ['Library','Discover','Settings','Inbox']){
 for(const [section,label] of Object.entries(sections)){
  const [elements,height,key,main,nav]=run('screen="'+start+'";render("'+section+'")')
  assert.equal(elements.length,4)
  assert.equal(main,true)
  assert.equal(key,section)
  assert.equal(height,nav.top+57)
  assert.equal(nav.items.length,7)
  assert.equal(nav.items.filter(row=>row[3]).length,1)
  assert.equal(nav.items.find(row=>row[3])[0],label)
  const tap=name=>run('act('+nav.items.find(row=>row[0]===name)[2]+')')
  for(const [kind,name] of Object.entries(sections))assert.equal(tap(name),kind==='downloads'?kind:'catalog:'+kind)
  assert.equal(run('screen'),start)
  for(const tab of ['Discover','Library']){
   tap(tab)
   assert.equal(run('screen'),tab)
  }
 }
}
assert.equal(run('act(render("profiles")[0][0][8])'),'backToApp')
assert(run('screen="Discover";openPath("marvel","tv")'))
assert.equal(run('act(render()[0].find(row=>row[1].includes("Back"))[8])'),'catalog:tv')
assert.equal(run('screen'),'Discover')

// Run the catalog through its phone message interface without real accounts or network.
const dom=new JSDOM(read('../../catalog/index.html'),{url:'https://getwatchpath.com/catalog/',runScripts:'outside-only'})
const context=dom.getInternalVMContext(),win=dom.window,doc=win.document,events=[]
win.webkit={messageHandlers:{catalog:{postMessage:data=>events.push(JSON.parse(data))}}}
win.fetch=()=>new Promise(()=>{})
win.scrollTo=()=>{}
win.matchMedia=()=>({matches:false,addEventListener(){}})
for(const script of ['Controls','EpisodeTypes','CatalogShell'])vm.runInContext(read('../Resources/'+script+'.js'),context)
const modules=new Map()
function moduleFor(url){
 if(!modules.has(url))modules.set(url,new vm.SourceTextModule(read(url),{identifier:url,context}))
 return modules.get(url)
}
const root=moduleFor(new URL('../../catalog/catalog.mjs',import.meta.url).href)
await root.link((file,parent)=>moduleFor(new URL(file,parent.identifier).href))
await root.evaluate()
assert.equal(events[0].action,'ready')
win.receiveCatalog(JSON.parse(run('catalogState("movie")')))
assert.equal(doc.querySelector('main > nav').style.display,'none')
assert.equal(doc.querySelector('h1').textContent,'Movies')
for(const [kind,title] of [['tv','TV Shows'],['anime','Anime'],['schedule','Release schedule'],['movie','Movies']]){
 assert(win.watchPathSection(kind))
 assert.equal(doc.querySelector('h1').textContent,title)
 assert.equal(doc.querySelector('#calendar').hidden,kind!=='schedule')
 assert.equal(doc.querySelector('#browseChoice').hidden,kind==='schedule')
}
assert(!win.watchPathSection('invalid'))
doc.querySelector('#browseChoice button:last-child').click()
assert(doc.querySelector('.app-path'))
assert(win.watchPathSection('anime'))
const player=doc.createElement('dialog')
player.className='catalog-player';player.open=true;doc.body.append(player)
await Promise.resolve()
assert(!win.watchPathSection('tv'))
assert.deepEqual(events.at(-1),{action:'playbackLayout',expanded:true})
player.remove()
await Promise.resolve()
assert.deepEqual(events.at(-1),{action:'playbackLayout',expanded:false})
win.dispatchEvent(new win.Event('pagehide'))
dom.window.close()
console.log('Passed shared navigation, active tabs, category changes, schedule, paths and player layout.')
