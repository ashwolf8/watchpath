import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import {scan} from './releases.mjs'
const read=file=>fs.readFileSync(file,'utf8')
const lib=['Library','EpisodeTypes','Releases'].map(k=>read('ios/Resources/'+k+'.js')).join('\n')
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

const {streamPath,playableDate,makePlayer,episodeQueue,episodePlan}=await import('../catalog/playback.mjs')
assert.equal(streamPath('m5801'),'movie/5801')
assert.equal(streamPath('t46260',2,45),'tv/46260/2/45')
for(const args of [['t46260',0,2],['m1',1,2],['t01',1,2],['t3/2',1,1],['t7',1,-1]])assert.equal(streamPath(...args),'')
assert(!playableDate('2999-01-01')&&!playableDate(null)&&playableDate('2002-10-03'))
const session=makePlayer(()=>{})
session.setup({saved:{}})
assert.equal(session.enabled(),false)
const key='t46260-2-45'
assert(run("catalogWrite('"+key+"',JSON.stringify({seconds:67,done:false,at:100}))"))
assert(!run("catalogWrite('"+key+"',JSON.stringify({seconds:-1,done:false,at:100}))"))
session.setup(JSON.parse(run("catalogState('tv')")))
assert(session.enabled())
assert.equal(session.label('t46260',2,45),'Resume 01:07')
assert.equal(session.last('t46260').s,2)
assert.equal(run("episodeTypes.path(F['lib-0409591-season-1'],26)"),'Recap')
assert.equal(run("episodeTypes.path(F['lib-0409591-season-3'],14)"),'Filler')
assert.equal(run("episodeTypes.season('t46260',2,[[0,'',7],[1,'',52],[2,'',52]])(45)"),'Filler')
assert.equal(run("episodeTypes.season('t46260',0,[[0,'',7]])"),null)
assert.equal(run("episodeTypes.season('t46260',2,[[2,'',52]])"),null)
assert.equal(run("episodeTypes.path({im:'tt0388629'},279)"),'Recap')
assert.equal(run("episodeTypes.path({im:'tt0434665'},33)"),'Filler')
// A partial daily feed or an older iPhone must not erase reviewed Conan labels.
const conan=vm.runInNewContext(read('ios/Resources/EpisodeTypes.js')+';episodeTypes')
const canon=new Set([1184,1185,1187,1193,1194,1204,1205,1214,1215,1216])
for(const through of [1215,1225,1226]){
 const incoming={through,filler:conan.data.t30983.filler.filter(n=>n<1183),recap:[]}
 if(through===1226)incoming.recap.push(1226)
 conan.update({t30983:incoming})
 const tag=conan.season('t30983',1,[[0,'',35],[1,'',1226]])
 for(let n=1183;n<=1225;n++){
  const expected=canon.has(n)?'':'Filler'
  assert.equal(tag(n),expected,'Detective Conan episode '+n)
  assert.equal(conan.path({im:'tt0131179'},n),expected)
 }
 assert.equal(tag(554),'Filler');assert.equal(tag(555),'Filler')
 assert.equal(tag(1226),through===1226?'Recap':'')
 assert.equal(new Set(conan.data.t30983.filler).size,conan.data.t30983.filler.length)
}
console.log('Verified reviewed Detective Conan episode flags across daily updates.')
assert.equal(run("JSON.parse(playback('lib-0409591-season-1')).list[25].label"),'E26 · Recap')
// Out-of-order, stale or malformed catalog batches cannot replace a good cache.
await import('./anime-test.mjs')
const mappedLabels={version:1,checked:Date.now()-100,shows:{
 t9999:[[1,0,6,6,[3],[5]],[1,6,6,6,[3],[1]]],
 t1111:[[0,0,6,6,[6],[]],[0,6,0,4,[4],[1]]],
 t65930:[[2,0,25,25,[4],[1]]],
 t30983:[[0,0,0,1215,[1183],[]]]
}}
const testTags=vm.runInNewContext(read('ios/Resources/EpisodeTypes.js')+';episodeTypes')
assert(testTags.install(JSON.stringify(mappedLabels)))
assert(!testTags.install({...mappedLabels,checked:1}))
for(const bad of [[[1,0,6,6,[7],[]]],[[1,0,6,6,[],[2]],[1,3,5,5,[3],[]]],[[0,0,0,5,[1],[]],[1,0,6,6,[1],[]]]]){
 assert(!testTags.install({version:1,checked:Date.now(),shows:{t9999:bad}}))
}
const partTag=testTags.season('t9999',1,[[0,'',20],[1,'',12]])
assert.deepEqual([1,3,5,7,9,13].map(partTag),['','Filler','Recap','Recap','Filler',''])
assert.equal(testTags.season('t9999',1,[[1,'',6]])(7),'')
assert.equal(testTags.season('t9999',0,[[0,'',20]]),null)
assert.equal(testTags.season('t1111',2,[[1,'',6],[2,'',4]])(1),'Recap')
assert.equal(testTags.season('t1111',2,[[1,'',6],[2,'',4]])(4),'Filler')
assert.equal(testTags.season('t30983',1,[[1,'',1225]])(1225),'Filler')
assert.equal(testTags.path({im:'tt5626028',season:2,episodes:25},1),'Recap')
assert.equal(testTags.path({im:'tt5626028',season:1,episodes:13},1),'')
const phoneTags=vm.runInNewContext(lib+'\n'+read('ios/Resources/Plan.js')+'\nsetup(catalog,"","test");installAnimeLabels(text);catalogState("anime")',{catalog,text:JSON.stringify(mappedLabels)})
assert.deepEqual(JSON.parse(phoneTags).animeFeed,mappedLabels)
console.log('Verified cross-client label transport, season splits, specials, reviewed cases and stale updates.')

const {appendPage}=await import('./anime.mjs')
const flags={n:0,filler:[],recap:[]}
appendPage([{number:1,filler:true,recap:true},{number:2,filler:true,recap:false}],flags)
assert.deepEqual(flags,{n:2,filler:[2],recap:[1]})
assert.throws(()=>appendPage([{number:4,filler:false,recap:false}],flags))
console.log('Verified opt-in, movie and episode routing, native resume, and anime episode labels.')

const parts=[[0,'Extras',3],[1,'S1',52],[2,'S2',52]]
const tags=run("episodeTypes.season('t46260',2,"+JSON.stringify(parts)+")")
for(const start of [1,53]){
 const rows=Array.from({length:52},(_,i)=>[i+start,'Episode'])
 const queue=episodeQueue(rows,2,parts,tags)
 assert.equal(queue[44].tag,'Filler')
 assert.equal(queue[44].n,start+44)
 assert.equal(queue[44].number,97)
 assert.equal(queue[44].s,2)
 assert.equal(queue[0].tag,'')
}
assert.equal(episodeQueue([[45,'Incomplete']],2,parts,tags)[0].tag,'')
const guide=episodePlan([...parts].reverse())
assert.equal(guide.total,104)
assert.equal(guide.specials.count,3)
assert.equal(guide.locate(52).s,1)
assert.equal(guide.locate(53).s,2)
assert.equal(guide.locate(105),undefined)
assert.equal(episodePlan([[1,'',1225]]).locate(1225).s,1)
assert.equal(episodeQueue([[1,'First'],[3,'Third']],2,parts,tags)[1].number,55)
assert.equal(episodeQueue([[20,'Special']],0,parts,null)[0].number,1)
assert.doesNotMatch(read('catalog/catalog.mjs'),/Choose a season|Seasons & episodes|\.seasons select/)
console.log('Verified episode-only numbering, specials and playback coordinates.')

for(const screen of ['Discover','Library','Stats']){
 const model=run("screen='"+screen+"';render()")
 const tabs=model[4].items
 assert.equal(tabs.at(-2)[0],'Library')
 assert.equal(tabs.at(-1)[0],'Schedule')
 assert.equal(tabs.at(-1)[1],'calendar')
 assert.equal(run('act('+tabs.at(-1)[2]+')'),'catalog:schedule')
 assert.equal(run('screen'),screen)
 assert(!model[0].some(e=>e[1]==='Schedule'))
 assert(model[4].top>=model[0][3][3]+model[0][3][5])
 assert(model[0][4][3]>=model[4].top+57)
}
assert.equal(run("screen='Home';render()[3]"),false)
run("screen='Library'")
assert(run("scheduledPaths(db.films,k=>1,f=>f.im).includes('tt0409591')"))
assert.equal(run("scheduledPaths(db.films,k=>0,f=>f.im).length"),0)
assert(run("JSON.parse(catalogState('schedule')).paths.every(im=>/^tt[0-9]+$/.test(im))"))

// Watch paths and full-catalog saves can refer to the same series.
const {combineSchedule,inRange,localDay,loadSchedule}=await import('../catalog/schedule.mjs')
const {packSchedule}=await import('./schedule.mjs')
const when=new Date(2032,11,30,10)
const midnight=new Date(2032,11,31,0,15)
const show={id:4,name:'Series',externals:{imdb:'tt1234567',thetvdb:32}}
const makeAir=(number,time)=>({season:1,number,type:'regular',name:'Part '+number,airtime:time,
 airdate:'2032-12-31',airstamp:midnight.toISOString(),_embedded:{show}})
const schedule=packSchedule([makeAir(3,'00:15'),makeAir(4,''),makeAir(4,''),makeAir(0,'')],+when)
assert.equal(schedule.rows.length,2)
assert.equal(schedule.rows[1][5],null)
const library=[{id:'t500',title:'Series',im:'tt1234567',next:[3,'Part 3','2032-12-31',1],
 episodes:[[4,'Part 4','2033-01-01',1],[5,'Part 5','2033-01-06',1],[6,'Unknown',null,1],[1,'Past','2020-11-05',1]]}]
const upcoming=combineSchedule(['tt1234567'],library,schedule,when)
assert.equal(upcoming.length,3)
assert.equal(upcoming[0].time,+midnight)
assert.equal(upcoming[1].alternate.date,'2032-12-31')
assert.equal(upcoming[1].day,'2033-01-01')
assert.equal(inRange(upcoming,7,when).length,2)
assert.equal(inRange(upcoming,1,when).length,0)
assert.equal(inRange(upcoming,1,midnight).length,1)
assert.equal(localDay(midnight),'2032-12-31')
assert.equal(combineSchedule([],[],schedule,when).length,0)
assert.equal(combineSchedule(['tt1234567'],[],schedule,when).length,2)
const requests=[]
let report
await loadSchedule({store:{t500:{},m99:{},'t500-1-1':{}},paths:[],lang:'en',active:()=>true,
 json:async()=>{throw Error('offline')},metadata:async(op,args)=>{requests.push(args.id);return op==='season'?{episodes:[]}:library[0]},
 report:r=>report=r})
assert(report.complete&&report.errors===1)
assert(requests.every(id=>id==='t500'))
assert.equal(report.total,1)
console.log('Verified schedule joins, missing times, library filters, date boundaries, and partial outages.')

const {library:alertLibraryInput,notices,subscription,reminder}=await import('../supabase/functions/watchpath-alerts/plan.mjs')
const project=alertLibraryInput({zone:'Asia/Dubai',tv:['t500','t500'],paths:['tt1234567']})
assert.equal(project.tv.length,1)
assert.throws(()=>alertLibraryInput({...project,tv:['m22']}))
assert.throws(()=>alertLibraryInput({...project,zone:'Invalid/Place'}))
assert.equal(reminder('2032-01-02','Asia/Dubai'),Date.parse('2032-01-02T05:00:00Z'))
assert.equal(reminder('2026-03-08','America/New_York'),Date.parse('2026-03-08T13:00:00Z'))
assert.equal(reminder('2026-11-01','America/New_York'),Date.parse('2026-11-01T14:00:00Z'))
assert.equal(reminder('2026-02-30','UTC'),0)
const feed39={shows:{4:{im:'tt1234567',title:'Test series'}},rows:[
 [4,2,8,'Title','2032-01-02',Date.parse('2032-01-02T18:00Z')],
 [4,2,9,'Title','2032-01-03',null],
 [4,2,10,'Title','2032-01-03',null]]}
const now39=Date.parse('2032-01-01T00:00Z')
const plan39=notices(project,[{id:'t500',im:'tt1234567',title:'Test series',episodes:[[8,'Title','2032-01-02',2]]}],feed39,now39,now39+864000000)
assert.equal(plan39.length,2)
assert.equal(plan39[0].at,feed39.rows[0][5])
assert(plan39[1].body.includes('2 episodes')&&plan39[1].body.includes('unconfirmed'))
assert.equal(notices({...project,paths:[]},[],feed39,now39,Infinity).length,0)
assert.equal(notices(project,[],feed39,plan39[1].at,Infinity).length,0)
const keys39={auth:'x'.repeat(22),p256dh:'x'.repeat(87)}
for(const endpoint of ['http://fcm.googleapis.com/fcm/send/test','https://example.org/fcm/send/test','https://fcm.googleapis.com.evil.example/any/test','https://fcm.googleapis.com:444/any/test']){
 assert.throws(()=>subscription({endpoint,keys:keys39}))
}
assert.equal(subscription({endpoint:'https://web.push.apple.com/test12345',keys:keys39}).keys.auth,keys39.auth)
const toggle39=run("screen='Library';render()[0].find(e=>e[7].startsWith('alertBell'))")
assert.equal(run('act('+toggle39[8]+')'),'inbox')
assert(run("catalogWrite('t312359',JSON.stringify({title:'Series',state:1}))"))
const lib39=JSON.parse(run("alertLibrary('UTC')"))
assert(lib39.tv.includes('t312359')&&!lib39.tv.some(v=>v.includes('-')||v.startsWith('m')))
assert(!JSON.stringify(lib39).includes('seconds'))
assert(run("catalogWrite('t312359','')"))
assert(!JSON.parse(run("alertLibrary('UTC')")).tv.includes('t312359'))
new vm.Script(read('alerts.js'))
new vm.Script(read('episode-worker.js'))
console.log('Verified release notifications, batching, permission controls, daylight saving and device library changes.')

assert.equal(toggle39[7],'alertBellOff')
const {recentSeries,releasedRows,recentIds}=await import('../supabase/functions/watchpath-alerts/recent.mjs')
assert.equal(recentIds({tv:['t312359'],paths:['tt39395275']}).length,1)
const at=Date.parse('2031-09-01T11:00:00Z')
const fake=await recentSeries('t123',async key=>key.includes('op=season')?
 {episodes:[[1,'Old','2031-06-01'],[2,'A','2031-08-21'],[3,'B','2031-08-22'],[4,'C','2031-09-01'],[5,'Future','2031-09-03']]}:
 {id:'t123',title:'Test',im:'tt1234567',seasons:[[1,'2031-06-01',5]],last:[4,'C','2031-09-01',1],next:[5,'Future','2031-09-03',1]},at)
const released= releasedRows([fake,fake],{shows:{20:{im:'tt1234567'}},rows:[[20,1,4,'C','2031-09-01',at+10000]]},at)
assert.deepEqual(released.map(e=>e.n),[3,2])
phone.notices=JSON.stringify({items:released})
run("updateInbox(notices,true)")
const badge=run("render()[0].find(r=>r[7]==='alertBellOn')")
assert.equal(badge[1],'2 unread notifications')
assert.equal(badge[3],run("render()[0].find(r=>r[1]==='WatchPath')[3]"))
assert.equal(run("unreadEpisodes().length"),2)
assert.equal(run("act(render()[0].find(r=>r[7]==='noticeNew')[8])"),'episode:t123:1:3')
assert.equal(run("unreadEpisodes().length"),1)
run("act(render()[0].find(r=>r[1]==='Mark all as read')[8])")
assert.equal(run("unreadEpisodes().length"),0)
assert.equal(run("state['p:notice:t123-1-2']"),true)
assert(!run("state['p:catalog:t123-1-2']"))
assert.equal(run("render()[0].filter(r=>r[7]==='noticeRead').length"),2)
console.log('Verified recent releases, header bell, unread counts, episode links and read state.')

const inboxAction=style=>run("act(render()[0].find(r=>r[7]==='"+style+"')[8])")
assert.equal(inboxAction('markUnread'),'')
assert.equal(run("state['p:notice:t123-1-3']"),false)
assert.equal(run("unreadEpisodes().length"),1)
run("act(render()[0].find(r=>r[1]==='Unread')[8])")
assert.equal(run("render()[0].find(r=>r[1]==='Unread')[7]"),'lime')
assert.equal(run("render()[0].find(r=>r[7]==='noticeNew')[9]"),'t123-1-3')
assert(!run("render()[0].some(r=>r[7]==='noticeRead')"))
assert.equal(inboxAction('markRead'),'')
assert.equal(run("unreadEpisodes().length"),0)
assert(!run("state['p:catalog:t123-1-3']"))
assert(run("render()[0].some(r=>r[1].includes('caught up'))"))
run("act(render()[0].find(r=>r[1]==='All')[8])")
assert.equal(run("render()[0].filter(r=>r[7]==='noticeRead').length"),2)
run("markNotice('t123-1-9',true)")
assert(!run("state['p:notice:t123-1-9']"))
console.log('Verified individual read and unread actions, context keys, filter and empty state.')

// The iPhone groups each episode and its trailing control into a single swipe target.
const swipeRow=()=>run("render()[0].find(r=>r[7].startsWith('notice'))")
const swipeKey=swipeRow()[9]
const swipeToggle=()=>run("markNotice("+JSON.stringify(swipeRow()[9])+","+(swipeRow()[7]==='noticeNew')+")")
for(const expected of ['noticeRead','noticeNew']){
 const rows=run("render()[0]"),i=rows.findIndex(r=>r[9]===swipeKey)
 assert.equal(rows[i][7],expected)
 assert.equal(rows[i+1][7],expected==='noticeNew'?'markRead':'markUnread')
 swipeToggle()
 assert.equal(run("unreadEpisodes().length"),expected==='noticeNew'?0:1)
 assert.equal(run("screen"),'Inbox')
 assert(!run("state['p:catalog:"+swipeKey+"']"))
}
assert.equal(swipeRow()[7],'noticeRead')
console.log('Verified notification row pairing and both swipe state transitions.')

// Deletion is independent of the read flag. Background refresh must not revive a row.
phone.deleteKey=swipeKey
assert.equal(run("deleteNotice('t123-1-9')"),false)
assert.equal(run('deleteNotice(deleteKey)'),true)
assert.equal(run('deleteNotice(deleteKey)'),false)
assert.equal(run('unreadEpisodes().length'),0)
assert.equal(run("render()[0].filter(r=>r[7]==='noticeRead').length"),1)
assert.equal(run("undoNoticeDeletion(deleteKey,'wrong-owner')"),false)
assert.equal(run('undoNoticeDeletion(deleteKey,accountOwner())'),true)
assert.equal(swipeRow()[7],'noticeRead')
run('markNotice(deleteKey,false)')
assert.equal(run('unreadEpisodes().length'),1)
run("act(render()[0].find(r=>r[1]==='Unread')[8])")
assert.equal(run('deleteNotice(deleteKey)'),true)
run('updateInbox(notices,true)')
assert.equal(run('unreadEpisodes().length'),0)
assert(run("render()[0].some(r=>r[1].includes('caught up'))"))
assert.equal(run("JSON.parse(save()).state['p:dismiss:'+deleteKey]"),true)
assert.equal(run("state['p:notice:'+deleteKey]"),false)
assert(!run("state['p:catalog:'+deleteKey]"))
assert.equal(run('undoNoticeDeletion(deleteKey,accountOwner())'),true)
assert.equal(run("state['p:dismiss:'+deleteKey]"),false)
assert.equal(swipeRow()[7],'noticeNew')
console.log('Verified notification deletion, badge, account separation, refresh and undo.')

// Clear all uses the full inbox even while Unread hides the read episode.
const clearAction=()=>run("act(render()[0].find(r=>r[1]==='Clear all')[8])")
assert.equal(clearAction(),'clearNotices')
run("globalThis.clearedKeys=clearNotices()")
assert.equal(run('clearedKeys.length'),2)
assert.equal(run('inboxEpisodes().length'),0)
assert.equal(run('clearNotices().length'),0)
assert(!run("render()[0].some(r=>r[1]==='Clear all')"))
assert.equal(run('unreadEpisodes().length'),0)
run('updateInbox(notices,true)')
assert.equal(run('inboxEpisodes().length'),0)
assert.equal(run("undoNoticeDeletion(clearedKeys,'wrong-owner')"),false)
assert.equal(run('undoNoticeDeletion(clearedKeys,accountOwner())'),true)
assert.equal(run('inboxEpisodes().length'),2)
assert.equal(run('unreadEpisodes().length'),1)
assert.equal(run("deleteNotice(deleteKey)"),true)
assert.equal(clearAction(),'clearNotices')
run('clearedKeys=clearNotices()')
assert.equal(run('clearedKeys.length'),1)
run("inboxItems.push({...inboxItems[0],key:'t123-1-6',n:6})")
assert.equal(run("unreadEpisodes()[0].key"),'t123-1-6')
assert.equal(run('undoNoticeDeletion(clearedKeys,accountOwner())'),true)
assert.equal(run('inboxEpisodes().length'),2)
assert.equal(run("state['p:dismiss:'+deleteKey]"),true)
assert.equal(run('unreadEpisodes().length'),1)
assert(!run("state['p:catalog:'+deleteKey]"))
console.log('Verified Clear all across filters, scoped undo, earlier deletions and later arrivals.')

// Website categories default to titles. Watch paths remain an explicit choice.
const hubScript=read('hub.js')
// A cached catalog document can still request an older module after a release.
const catalogVersion=read('catalog/index.html').match(/src="catalog\.mjs\?v=(\d+)"/)[1]
assert(html.includes('src="hub.js?v='+catalogVersion+'"'),'Refresh the hub URL when changing the catalog version')
assert(hubScript.includes("const catalogURL='/catalog/?v="+catalogVersion+"'"),'Refresh the catalog frame URL too')
const nativeCatalog=read('ios/Source/Main.m')
assert(nativeCatalog.includes('@"https://getwatchpath.com/catalog/?v='+catalogVersion+'"'),'Refresh the iPhone catalog URL too')
assert.doesNotMatch(nativeCatalog,/afterframe\.my/i,'Keep Afterframe out of the app’s external link list')
assert.doesNotMatch(read('catalog/catalog.mjs'),/afterframe\.my\/title\/|open on afterframe/i)
console.log('Verified website and iPhone catalog versions and removed title links.')
for(const page of [html,read('catalog/index.html')])assert(page.includes('EpisodeTypes.js?v='+catalogVersion+'"'))
const browserShell=hubScript.slice(hubScript.indexOf('const destinations='),hubScript.indexOf('const initialBrowse='))
run(`
let section='home'
const nodes={},$=id=>nodes[id]??=(id==='wp-title-grid'?null:{})
const document={addEventListener(){},querySelector:s=>s==='nav'?$('nav'):null}
function draw(){showHub()}
function scrollTo(){}
function episodes(x){return historyData.episodes[x.id]||[]}
function addEventListener(){}
function posterURL(){return ''}
function icon(){return ''}
function recentLabel(){return ''}
`+html.slice(html.indexOf('function displayTitle('),html.indexOf('function matchesTitle('))+browserShell,web)
for(const [tab,kind] of Object.entries({movies:'movie',shows:'tv',anime:'anime'})){
 const grid=run("hub('"+tab+"');$('library').innerHTML",web)
 assert(grid.includes('/catalog/?v='+catalogVersion+'&amp;browse='+kind))
 assert(grid.includes('data-kind="'+kind+'"'))
 assert(!grid.includes('exploreResults'))
 assert(grid.includes('Watch paths'))
 const menu=run("$('nav').innerHTML",web)
 assert(menu.indexOf("hub('saved')")>=0&&menu.indexOf("openCatalog('schedule')")>menu.indexOf("hub('saved')"))
 assert.equal(menu.split('id="wp-schedule"').length,2)
 const paths=run("switchBrowse(true);$('library').innerHTML",web)
 assert(paths.includes('exploreResults'))
 assert(!paths.includes('wp-title-grid'))
 assert(run("$('exploreResults').innerHTML.includes('wp-open')",web))
 assert(run("switchBrowse(false);$('library').innerHTML.includes('wp-title-grid')",web))
}
assert(run("titlePaths(['m1726','Iron Man']).some(c=>c.imdb==='tt0371746'&&c.groups.some(g=>g.key==='marvel'))",web))
assert(run("titlePaths(['t84958','Loki']).some(c=>c.groups.some(g=>g.key==='marvel'))",web))
assert.equal(run("titlePaths(['m123','No such watch path 12345678']).length",web),0)
console.log('Verified title-first category navigation, opt-in path lists and candidate matching.')

// Use a clean app instance so a previous account cannot populate Continue Watching.
const homeCtx=vm.createContext({catalog})
const appHome=code=>run(code,homeCtx)
appHome(lib+'\n'+read('ios/Resources/Plan.js')+'\nsetup(catalog,"","test")')
assert.equal(appHome("render()[2]"),'Discover')
assert(!appHome("render()[0].some(r=>r[1]==='Continue Watching')"))
assert(appHome("render()[0].some(r=>r[1]==='New Releases')"))
assert.equal(appHome("discoverUpdate('invalid',true)"),false)
homeCtx.feed=JSON.stringify({items:[{id:'m1726',title:'Iron Man',date:'2008-05-02',poster:'/movie.jpg'},{id:'invalid',title:'Bad'}]})
assert(appHome('discoverUpdate(feed,true)'))
assert.equal(appHome("act(render()[0].find(r=>r[7]==='remote')[8])"),'catalog:pick:m1726')
const pick=JSON.parse(appHome("catalogState('pick:m1726')"))
assert.equal(pick.selected.row[0],'m1726')
assert.equal(pick.kind,'movie')
assert(pick.directory.groups.some(g=>g.key==='marvel'))
assert.equal(appHome("openPath('nonexistent')"),false)
assert(appHome("openPath('marvel')"))
assert.equal(appHome("render()[2]"),'Collection')
appHome("tab(0);catalogWrite('t101-1-1',JSON.stringify({seconds:135,at:25,done:false,title:'A'}));catalogWrite('t101-1-2',JSON.stringify({seconds:75,at:30,done:false,title:'A'}))")
assert.equal(appHome("discovery.catalog(catalogSaves()).length"),1)
assert.equal(appHome("discovery.catalog(catalogSaves())[0].sub"),'S1 E2 · 1:15')
assert(appHome("render()[0].some(r=>r[1]==='Continue Watching')"))
appHome("catalogWrite('t101-1-2',JSON.stringify({seconds:70,at:40,done:true}))")
assert.equal(appHome("discovery.catalog(catalogSaves()).length"),0)
assert.equal(appHome("tab(2);render()[2]"),'Library')
assert(appHome("render()[0].some(r=>r[1].includes('My Progress'))"))
console.log('Verified Discover, deduplicated catalog progress, trending picks and optional watch paths.')

// Bookmarks and playback checkpoints share storage but only titles go in Saved titles.
const savedCtx=vm.createContext({catalog})
const libraryRun=code=>run(code,savedCtx)
libraryRun(lib+'\n'+read('ios/Resources/Plan.js')+'\nsetup(catalog,"","library-test");openLibrary()')
const libraryTap=text=>libraryRun("act(render()[0].find(r=>r[1]==="+JSON.stringify(text)+")[8])")
assert.equal(libraryTap('Browse Movies   ›'),'catalog:movie')
savedCtx.testBookmarks={
 m1726:{title:'Iron Man',state:1},t84958:{title:'Loki',state:2},
 m81:{title:'Nausicaä',state:1},t46260:{title:'Naruto',state:1,anime:true},
 't46260-1-1':{seconds:150,at:45,done:false}
}
libraryRun('for(const [id,row] of Object.entries(testBookmarks))catalogWrite(id,JSON.stringify(row))')
assert(libraryRun("libraryAnime('[\"m81\",\"t46260\"]')"))
assert.equal(libraryRun("libraryAnime('bad')"),false)
assert.equal(libraryRun("libraryRows().length"),4)
assert(!libraryRun("render()[0].some(r=>r[1]==='Saved paths')"))
assert.equal(libraryRun("act(render()[0].find(r=>r[9]==='Naruto')[8])"),'catalog:pick:t46260')
assert.equal(libraryRun("JSON.parse(catalogState('pick:m81')).selected.anime"),true)
libraryTap('Movies')
assert.equal(libraryRun('libraryRows().map(v=>v.id).join()'),'m1726')
libraryTap('TV Shows')
assert.equal(libraryRun('libraryRows()[0].watched'),true)
assert.equal(libraryRun('libraryRows().length'),1)
libraryTap('Anime')
assert.equal(libraryRun('libraryRows().length'),2)
libraryRun("input('nausi')")
assert.equal(libraryRun('libraryRows()[0].id'),'m81')
libraryTap('Watch paths')
assert(libraryRun("render()[0].some(r=>r[1]==='Saved paths')"))
assert(!libraryRun("render()[0].some(r=>r[9]==='Nausicaä')"))
libraryTap('In progress')
assert(libraryRun("render()[0].some(r=>r[1]==='Continue Watching')"))
libraryTap('Saved titles')
libraryRun("input('');catalogWrite('m81','')")
assert.equal(libraryRun('libraryRows().length'),1)
assert(libraryRun("state['p:catalog:t46260-1-1']"))
libraryRun("for(let i=100;i<130;i++)catalogWrite('m'+i,JSON.stringify({title:'Film '+i,state:1}))")
libraryTap('All')
assert.equal(libraryRun("render()[0].filter(r=>r[7]==='remote').length"),24)
libraryTap('Show more titles')
assert.equal(libraryRun("render()[0].filter(r=>r[7]==='remote').length"),33)
assert.equal(libraryRun("discoverMissing().split(',').length"),6)
console.log('Verified direct saved grid, category filters, legacy anime, search, pagination, removal, playback and path tabs.')

{
 const {regionalPage,turkishMatches}=await import('../catalog/origins.mjs')
 const {turkishSeries}=await import('./turkish.mjs')
 const sample=await turkishSeries(async group=>({page:1,pages:1,total:2,items:[
  {id:'t74823',original:'Çukur',title:'The Pit',date:'2017-10-23',rating:8,votes:20},
  {id:group==='tr'?'t1':'t2',original:'Kısa',title:'Short'}]}))
 assert.equal(sample.rows.length,3)
 assert.deepEqual(sample.missing,{poster:3,overview:3,rating:2})
 for(const term of ['cukur','Çukur','the pit','74823'])assert.equal(turkishMatches(sample.rows,term,'2017','popular')[0][0],'t74823')
 assert.equal(turkishMatches(sample.rows,'kisa','','popular').length,2)
 assert.equal(turkishMatches(sample.rows,'','','top').length,1)
 await assert.rejects(turkishSeries(async()=>({page:1,pages:2,total:40,items:[]})))
 const result=await regionalPage({kind:'movie',group:'in',term:'film',page:0,active:()=>true,metadata:async op=>op==='search'?
  {items:[{id:'m1'},{id:'m2'}],pages:1}:{items:[{id:'m1',origin:['IN'],language:'ta',title:'Film'},{id:'m2',origin:['JP']}]}})
 assert.deepEqual(result.rows,[['m1','Film']])
 let final
 await loadSchedule({store:{t1:{title:'Show'},t2:{title:'Ended'},t3:{title:'Offline'},t4:{title:'Waiting'},m1:{}},paths:[],lang:'en',active:()=>true,
  json:async()=>({checked:1,rows:[],shows:{}}),metadata:async(op,{id,season})=>{
   if(id==='t3')throw Error()
   if(op==='season')return {episodes:season===2?[[3,'New','2098-01-01']]:[]}
   return {status:id==='t2'?'Ended':'Returning Series',seasons:id==='t1'?[[1,'2020-01-01'],[2,null]]:[]}
  },report:r=>final=r})
 assert.deepEqual(final.rows.map(e=>e.id),['t1'])
 assert.deepEqual(final.missing.map(e=>[e.title,e.group]),[['Ended','Finished series'],['Offline','Could not check'],['Waiting','Awaiting a date']])
 console.log('Verified undated anime, season dates, regional searches and Turkish title merging.')
}

{
 const {seriesId,seriesRows,titleMatches,confirmAired}=await import('../catalog/series.mjs')
 const {turkishMatches}=await import('../catalog/origins.mjs')
 const {playableEpisode}=await import('../catalog/playback.mjs')
 const rows=[['t121461','التفاحة المحرمة','The forbidden apple',''],['t52645','Yasak Elma','Forbidden Fruit','2018-03-19']]
 for(const term of ['The Forbidden Apple','Forbidden apple','التفاحة المحرمة','Yasak Elma','Forbidden Fruit','121461']){
  assert.equal(titleMatches(term)[0][0],'t52645')
  assert.deepEqual(turkishMatches(rows,term,'','popular').map(r=>r[0]),['t52645'])
 }
 assert.deepEqual(seriesRows([...rows,['t245883','Yasak Elma']]),[['t52645','Yasak Elma']])
 assert.equal(seriesId('t311670'),'t311671')
 assert.equal(seriesId('t52888'),'t53684')
 for(const [fragment,id,name] of [['t72939','t77574','Kanatsız Kuşlar'],['t92617','t110044','Kalp Hırsızı']]){
  assert.equal(seriesId(fragment),id)
  assert.deepEqual(seriesRows([[fragment,name],[id,name]]),[[id,name]])
  assert.deepEqual(titleMatches(name),[[id,name]])
  assert.deepEqual(turkishMatches([[fragment,name,'',''],[id,name,'','']],name,'','popular').map(row=>row[0]),[id])
 }
 assert.equal(seriesId('t304551'),'t304551')
 const parts=[12,35,27,36,36,31].map((n,i)=>[i+1,'',n]),full=episodePlan(parts)
 const all=parts.flatMap(([s,,n])=>episodeQueue(Array.from({length:n},(_,i)=>[i+1]),s,parts))
 assert.equal(full.total,177)
 assert(all.every((r,i)=>r.number===i+1&&full.locate(i+1).s===r.s))
 assert.equal(streamPath('t52645',all[176].s,all[176].n),'tv/52645/6/31')
 const unusual=episodeQueue([[1],[3],[4]],2,[[1,'',5],[2,'',3]])
 assert.deepEqual(unusual.map(r=>[r.n,r.number]),[[1,6],[3,7],[4,8]])
 const queue=[{s:0,n:1},{s:1,n:3},{s:2,n:2},{s:2,n:3},{s:2,n:4},{s:1,n:4,date:'2098-01-01'}]
 const show={status:'Returning Series',last:[3,'Last','2020-01-02',2]}
 confirmAired('t1',queue,full,show,playableDate)
 assert(!queue.some(playableEpisode))
 show.status='Ended'
 confirmAired('t1',queue,full,show,playableDate)
 assert.deepEqual(queue.map(playableEpisode),[false,true,true,false,false,false])
 const elif=episodePlan([183,178,199,195,185].map((n,i)=>[i+1,'',n]))
 const final={s:5,n:185}
 confirmAired('t49347',[final],elif,null,playableDate)
 assert(playableEpisode(final)&&!final.date)
 console.log('Confirmed series aliases, all 177 episode positions, playback IDs, missing air dates and future locks.')
}

await import('./episode-test.mjs')

// Replay the catalog bridge into a separate iPhone state and back again.
{
 const ctx=vm.createContext({catalog}),app=code=>run(code,ctx)
 app(lib+'\n'+read('ios/Resources/Plan.js')+'\nsetup(catalog,"","progress")')
 const saved={},player=makePlayer(({id,value})=>{
  ctx.id=id;ctx.value=value
  assert(app('catalogWrite(id,value)'))
  saved[id]=value
 })
 const show='t9855',rows=Array.from({length:1225},(_,i)=>({s:1,n:i+1,number:i+1,date:'2022-01-01'}))
 player.setup({saved})
 assert(player.manual(show,'Series',rows.slice(0,-1),true,1225,rows.at(-1)))
 assert.equal(Object.keys(saved).length,1)
 assert.equal(player.summary(show).count,1224)
 assert.equal(app("discovery.catalog(catalogSaves())[0].sub"),'S1 E1225')
 assert.equal(JSON.parse(app("catalogState('pick:t9855')")).selected.target.n,1225)
 assert(app("render()[0].some(r=>r[1].includes('Up next · S1 E1225'))"))
 app("act(render()[0].find(r=>r[7]==='removeResume')[8])")
 assert(!app("render()[0].some(r=>r[1]==='Continue Watching')"))
 assert.equal(app("Object.keys(catalogSaves()).length"),1)
 const restored=makePlayer(()=>{})
 restored.setup(JSON.parse(app("catalogState('tv')")))
 assert(restored.watched(show,1,1224))
 assert(!restored.watched(show,1,1225))
 assert(player.manual(show,'Series',[rows[99]],false,1225,null))
 assert.equal(player.summary(show).count,1223)
 assert.equal(player.last(show).n,100)
 assert(player.manual(show,'Series',[rows[99]],false,1225,rows.at(-1)))
 assert.equal(player.summary(show).count,1224)
 assert(player.manual(show,'Series',[rows.at(-1)],false,1225,null))
 assert.equal(app("discovery.catalog(catalogSaves()).length"),0)
 assert.equal(app("discoverMissing()"),'scan:t9855')
 const results=rows=>app('discoverUpdate('+JSON.stringify(JSON.stringify({results:rows}))+',false)')
 results([{key:show,last:[2,1226,'2999-01-01'],seasons:[[1,1225],[2,1]]}])
 assert.equal(app("discovery.catalog(catalogSaves()).length"),0)
 results([{key:show,last:[2,1226,'2024-01-01'],seasons:[[1,1225],[2,1]]},
  {key:show+':1',rows:[[1225,'2022-01-01']]},{key:show+':2',rows:[[1226,'2024-01-01']]}])
 assert.equal(app("discovery.catalog(catalogSaves())[0].sub"),'S2 E1226')
 assert.equal(app("discovery.catalog({t9855:JSON.stringify({title:'Series',state:2,watchedAt:Date.parse('2023-01-01')})})[0].sub"),'S2 E1226')
 assert(app("render()[0].some(r=>r[1].includes('Up next · S2 E1226'))"))
 assert.equal(player.manual(show,'Series',[{...rows[0],date:'2999-01-01'}],true,1225,null),false)
 assert(app("throughEpisode('lib-0409591-season-1','20')"))
 assert.equal(app("firstVideo(F['lib-0409591-season-1'])"),20)
 assert(!app("throughEpisode('lib-0409591-season-1','20000')"))
 assert(app("render()[0].some(r=>r[1].includes('Up next · E21'))"))
 console.log('Verified compressed progress, overrides, removal, release returns, path progress and catalog handoff.')
}

{
 const ctx=vm.createContext({catalog}),app=code=>run(code,ctx)
 app(lib+'\n'+read('ios/Resources/Plan.js')+'\nsetup(catalog,"","library")')
 const put=(key,row)=>app('catalogWrite('+JSON.stringify(key)+','+JSON.stringify(JSON.stringify(row))+')')
 const act=name=>app("act(render()[0].find(v=>v[1]==="+JSON.stringify(name)+")[8])")
 const has=name=>app("render()[0].some(v=>v[1]==="+JSON.stringify(name)+")")
 const status=()=>app("libraryRows().find(v=>v.id==='t75')?.status")
 const tv={state:1,title:'My series'},mark={at:2,seconds:30,duration:100,done:false,total:2}
 put('t75',tv)
 assert.equal(status(),'planned')
 put('t75-1-1',mark)
 assert.equal(status(),'watching')
 put('t75-1-1',{...mark,at:3,done:true,seconds:0,next:{s:1,n:2}})
 assert.equal(status(),'watching')
 put('t75-1-2',{...mark,at:4,done:true,seconds:0})
 assert.equal(status(),'completed')
 put('t75',{...tv,list:'hold'})
 put('t75-1-2',{...mark,at:5})
 assert.equal(status(),'hold')
 assert.equal(app("discovery.catalog(catalogSaves()).length"),0)
 put('t75',{...tv,list:'dropped'})
 assert.equal(status(),'dropped')
 app("openLibrary()")
 act('All statuses  ▾');act('Dropped')
 assert.equal(app('libraryRows().length'),1)
 app("tab(0)")
 const movie={id:'m1726',title:'Iron Man',date:'2008-05-02',poster:'/p.jpg'}
 put('m1726',{title:'Iron Man',state:2})
 ctx.trending=JSON.stringify({items:[movie,{...movie,id:'m32',title:'Example'}]})
 ctx.related=JSON.stringify({seed:'m1726',source:'m1726',items:Array.from({length:16},(_,i)=>({...movie,title:'Suggestion '+i,id:'m'+(300+i)}))})
 ctx.episodes=JSON.stringify({items:[{key:'t765-2-1',id:'t765',s:2,n:1,title:'Return',day:'2025-02-03'}]})
 app('discoverUpdate(trending,true);updateInbox(episodes,true)')
 assert.equal(app('discoverMissing()'),'related:m1726')
 assert(has('Trending this week')&&has('Newly added episodes'))
 app('discoverUpdate(related,false)')
 assert(has('Because you watched')&&has('Recommended for you'))
 assert(!app("render()[0].some(v=>v[9]==='Iron Man')"))
 act('✓ Hide watched')
 assert(app("render()[0].some(v=>v[9]==='Iron Man')"))
 assert.equal(app("act(render()[0].find(v=>v[9]==='Return')[8])"),'episode:t765:2:1')
 const pick=app("act(render()[0].find(v=>v[9]==='Suggestion 0')[8])")
 assert.equal(pick,'catalog:pick:m300')
 assert.equal(JSON.parse(app("catalogState('pick:m300')")).selected.row[0],'m300')
 assert(put('recent',['المحقق كونان','Loki']))
 assert.equal(JSON.parse(app("catalogState('tv')")).recents.length,2)
 assert(!app("Object.keys(pending).some(k=>k.includes('recent'))"))
 assert(!put('recent',['a'.repeat(130)]))
 const {typo,matchesFilters,normal}=await import('../catalog/search.mjs')
 assert(typo('Naruto','narotu')&&typo('Detective Conan','detctive conan'))
 assert(typo('المحقق كونان',normal('المحقق كونن')))
 assert(!typo('Loki','london'))
 const match={genreIds:[16],origin:['JP'],date:'2024-01-01',rating:8.2,votes:5}
 assert(matchesFilters(match,{year:'2024',genre:'16',country:'JP',rating:'8'}))
 assert(!matchesFilters(match,{rating:'9'}))
 assert(!matchesFilters(match,{genre:'18'}))
 assert(!matchesFilters(match,{country:'KR'}))
 assert(!matchesFilters(match,{year:'2018'}))
 console.log('Verified automatic library transitions, manual holds, discovery, watched visibility, local history, spelling and combined filters.')
}

{
 const ctx=vm.createContext({catalog})
 const app=code=>run(code,ctx)
 app(lib+'\n'+read('ios/Resources/Plan.js')+'\nsetup(catalog,"","stats");openLibrary()')
 app("act(render()[0].find(v=>v[1]==='My Progress')[8])")
 assert.equal(app("render()[2]"),'Stats')
 assert(app("render()[0].some(v=>v[1]==='Watch statistics')"))
 assert(app("render()[0].some(v=>v[1]==='Play a title to start your yearly review.')"))
 assert(app("catalogWrite('elapsed-t100','75')"))
 assert(!app("catalogWrite('elapsed-t100','100000')"))
 assert(!app("catalogWrite('elapsed-t100','-1')"))
 assert(app("Object.keys(pending).some(k=>k.startsWith('p:time:'))"))
 const saved={'t100-1-1':JSON.stringify({title:'Test series',at:10,done:true,duration:5400,timed:true,total:4,seconds:0,genreIds:[18],origin:['JP']}),
  't101-1-0':JSON.stringify({manual:true,title:'Manual',at:1,done:true,seconds:0,ranges:[[1,50]],end:50,total:52}),
  'm85-0-0':JSON.stringify({title:'Film',at:Date.parse('2024-01-01T12:00:00'),done:true,seconds:0,duration:3600})}
 const log={'time:2025-01-02:t100':3600,'time:2025-01-01:t100':1200,'time:2024-12-31:t100':1800}
 const report=year=>watchStats.report({year,saved,log,films:[],now:new Date(2025,0,2,15)})
 const stats=report(2025)
 assert.deepEqual(stats.totals.map(v=>v[0]),['2h 50m','1h 20m',1,51,'3d',4])
 assert.equal(stats.months[0][1],4800)
 assert.equal(stats.week.at(-1)[1],3600)
 assert.equal(stats.groups[1][1][0][0],'Drama')
 assert.equal(stats.groups[2][1][0][0],'Japan')
 assert.equal(report(2024).months[11][1],1800)
 assert.equal(watchStats.history(saved).length,2)
 ctx.saved=saved
 app("for(const [id,value] of Object.entries(saved))catalogWrite(id,value)")
 assert(app("render()[0].some(v=>v[1]==='Test series · S1 E1')"))
 assert(app("render()[0].some(v=>v[1]==='51')"))
 // Pauses, scrubbing and starting at the resume position do not accrue time.
 for(const file of ['player.js','ios/Resources/Player.html','catalog/playback.mjs']){
  const code=read(file)
  let tick=100000,elapsed=0
  const mock={Date:{now:()=>tick},sample:(_sec,_force,_length,time)=>{elapsed+=time||0}}
  const send=vm.runInNewContext(code.slice(code.indexOf('function trackPosition('),code.indexOf('function formatClock(' ,code.indexOf('function trackPosition(')))+'\ntrackPosition({}, "",0,sample,()=>{},()=>{})',mock)
  send('duration',3000);send('play');send('time',2);tick+=5000;send('time',7)
  tick+=1000;send('time',1000);send('pause');tick+=7000;send('play');send('time',1001)
  tick+=5000;send('time',1006)
  assert.equal(elapsed,10,file)
 }
 console.log('Verified yearly reviews, watch streaks, calendar boundaries, manual marks and seek-safe time tracking.')
}


{
 const {alertTime}=await import('../supabase/functions/watchpath-alerts/plan.mjs')
 const {calendarFile}=await import('../catalog/schedule.mjs')
 const release=Date.parse('2032-01-03T00:30:00Z')
 const prefs=alertLibraryInput({zone:'UTC',tv:['t500'],paths:[],lead:60,quiet:[22,8],movies:['m7']})
 assert.equal(alertTime(prefs,release),Date.parse('2032-01-03T08:00:00Z'))
 assert.equal(alertTime({...prefs,quiet:null},release),release-3600000)
 assert.equal(alertTime({...prefs,lead:1440,quiet:null},release),release-86400000)
 const feed={rows:[[1,2,3,'','2032-01-03',release]],shows:{1:{im:'tt1234567'}}}
 const series=[{id:'t500',im:'tt1234567',title:'Test',episodes:[]},{id:'m7',title:'Film',date:'2032-01-04'}]
 assert.equal(notices(prefs,series,feed,0,Infinity).length,2)
 assert.equal(notices({...prefs,muted:['t500']},series,feed,0,Infinity).length,1)
 const ics=calendarFile([{id:'m7',title:'Movie, title\nBEGIN:VEVENT',movie:true,day:'2032-01-04'},{im:'tt1234567',s:2,n:3,time:release,title:'TV'}])
 assert(ics.includes('DTSTART;VALUE=DATE:20320104')&&ics.includes('DTSTART:20320103T003000Z'))
 assert.equal(ics.split('\r\nBEGIN:VEVENT\r\n').length,3)
 let movies
 await loadSchedule({store:{m7:{state:1}},paths:[],lang:'en',active:()=>true,json:async()=>({checked:1,rows:[],shows:{}}),metadata:async()=>({title:'Film',date:'2999-04-01'}),report:r=>movies=r})
 assert(movies.rows[0].movie)
 const c=vm.createContext({catalog}),a=s=>vm.runInContext(s,c)
 a(lib+'\n'+read('ios/Resources/Plan.js')+'\nsetup(catalog,"","phone")')
 a('begin();finish(JSON.stringify({remote:{},id:"user"}));set("p:catalog:m7",JSON.stringify({title:"Film",state:1}))')
 assert(a('catalogWrite("p:avatar:abcdef123456",JSON.stringify({name:"Pilot",icon:"🍿"}))'))
 assert(a('catalogWrite("switch","abcdef123456")'))
 assert.equal(a('Object.keys(catalogSaves()).length'),0)
 assert(a('catalogWrite("p:journal:m8",JSON.stringify({title:"Other",rating:10,note:"Nice",replays:2,at:15}))'))
 assert(a('catalogWrite("p:reminders",JSON.stringify({lead:60,quiet:[22,8],muted:["t500"]}))'))
 assert.equal(a('JSON.parse(alertLibrary("UTC")).lead'),60)
 const sent=a('JSON.parse(begin())')
 assert(sent['p:pf:abcdef123456:p:journal:m8']&&sent['p:catalog:m7']&&sent['p:avatar:abcdef123456'])
 a('finish(JSON.stringify({remote:JSON.parse(JSON.stringify(sent)),id:"user"}))')
 assert.equal(a('dirty()'),false)
 assert.equal(a('profiles.info(state).journal.m8.rating'),10)
 assert.equal(a('Object.keys(profiles.portable({"wp:session":"secret","p:avatar:main":"test","p:pf:abcdef123456:p:catalog:m7":"oops"})).length'),0)
 assert(a('catalogWrite("switch","main")'))
 assert(a('!!catalogSaves().m7&&!profiles.info(state).journal.m8'))
 assert(!a('catalogWrite("p:journal:m1",JSON.stringify({rating:25}))'))
 const counts=a('watchStats.report({saved:{m8:JSON.stringify({title:"Film",state:2,im:"tt1234567"}),"t7-1-1":JSON.stringify({im:"tt1234568",done:true,seconds:0,at:1})},films:[{id:"film",im:"tt1234567"},{id:"series-season-1",im:"tt1234568",episodes:2}],log:{},size:f=>f.episodes,read:()=>0,seen:()=>[1,2],done:()=>true,genre:()=>""}).totals')
 assert.equal(counts[2][0],1);assert.equal(counts[3][0],2)
 console.log('Verified profile sync isolation, backup filtering, private ratings, shared progress, calendar files, release timing, quiet hours and mutes.')
}


// Shared history, dismissal and profile settings use one key format in both clients.
{
 const c=vm.createContext({catalog}),a=code=>vm.runInContext(code,c)
 a(lib+'\n'+read('ios/Resources/Plan.js')+'\nsetup(catalog,"","profile-tests")')
 const now=Date.now()
 c.now=now
 assert.equal(a("act(render()[0].find(r=>r[1]==='Coming Soon')[8])"),'catalog:soon')
 a('set("p:avatar:main",JSON.stringify({name:"Main",icon:"🎬",color:"#74ddff",photo:"invalid"}))')
 assert.equal(a('activeColor()'),0x74ddff)
 assert.equal(a('personalState("profiles").people.main.photo'),'')
 a('set("p:catalog:t8",JSON.stringify({title:"Series",state:2})); set("p:catalog:t8-1-1",JSON.stringify({title:"Series",done:true,seconds:0,at:now,genreIds:[28]}));set("p:catalog:t89",JSON.stringify({title:"Other",state:1}))')
 assert.equal(a('historyRows().length'),1)
 assert(a('catalogWrite("p:forgot:t8-1-1",String(now))'))
 assert.equal(a('historyRows().length'),0)
 assert(a('!!catalogSaves()["t8-1-1"]'))
 a('set("p:catalog:t8-1-1",JSON.stringify({title:"Series",done:true,seconds:0,at:now+1,genreIds:[28]}))')
 assert.equal(a('historyRows().length'),1)
 a('set("p:played:iron-man:0",now);set("w:iron-man",true);set("p:resume:iron-man:0",125);set("p:resume:iron-man-2:0",52)')
 assert.equal(a('personalState("history").history.length'),2)
 a('catalogWrite("p:forgot:all",String(now+1))')
 assert.equal(a('historyRows().length'),0)
 assert.equal(a('state["p:resume:iron-man:0"]'),125)
 a('catalogWrite("reset-title","path-iron-man")')
 assert.equal(a('state["p:resume:iron-man-2:0"]'),52)
 assert.equal(a('state["p:resume:iron-man:0"]'),0)
 assert(!a('state["w:iron-man"]'))
 assert(a('homeProfile().affinities.get(28)>0'))
 a('discovery.update(JSON.stringify({seed:"t8",source:"t8",items:[{id:"t42",title:"Blocked",poster:"/a.jpg",date:"2000-01-01",genreIds:[28]}]}))')
 assert(a('discovery.personalize(homeProfile(),true,[],[]).because.some(v=>v.id==="t42")'))
 assert(a('catalogWrite("p:avoid:t42",JSON.stringify({hide:true,title:"Blocked"}))'))
 assert(!a('discovery.personalize(homeProfile(),true,[],[]).because.some(v=>v.id==="t42")'))
 a('catalogWrite("p:avoid:t42",JSON.stringify({hide:false,title:"Blocked"}));catalogWrite("reset-title","t8")')
 assert.equal(a('JSON.parse(state["p:catalog:t8"]).list'),'planned')
 assert.equal(a('state["p:catalog:t8-1-1"]'),'')
 assert(a('!!state["p:catalog:t89"]&&!homeProfile().blocked.has("t42")'))
 assert(!a("profiles.clean('p:forgot:bogus','100')"))
 assert(!a("profiles.clean('p:pin:main','123456')"))
 assert(!a("Object.keys(profiles.portable({'p:pin:main':'123456'})).length"))
 console.log('Verified Coming Soon, per-profile appearance, replay after history removal, targeted resets, genre affinity and reversible dismissals.')
}

// Library data uses the same profile keys in the website, app and backups.
{
 const c=vm.createContext({catalog}),a=code=>vm.runInContext(code,c)
 a(lib+'\n'+read('ios/Resources/Plan.js')+'\nsetup(catalog,"","library-tools")')
 const tap=name=>a("act(render()[0].find(r=>r[1]==="+JSON.stringify(name)+")[8])")
 const put=(id,v)=>a('catalogWrite('+JSON.stringify(id)+','+JSON.stringify(JSON.stringify(v))+')')
 assert.equal(tap('Surprise me   ›'),'catalog:surprise')
 a('openLibrary()')
 assert.equal(tap('My lists   ›'),'catalog:lists')
 const list='p:list:aaaa11111111',member='p:member:aaaa11111111:t22'
 assert(put(list,{name:'Weekend',deleted:false}))
 assert(put(member,{title:'Series',active:true,poster:'/ok.jpg'}))
 assert(!put('p:list:other',{name:'Weekend',deleted:false}))
 assert(!put('p:member:aaaa11111111:__proto__',{title:'Bad',active:true}))
 assert.equal(a('personalState("lists").members.aaaa11111111.t22.title'),'Series')
 assert.equal(a('profiles.info(profiles.portable(state)).lists.aaaa11111111'),'Weekend')
 a("activateProfile('bbbb11111111',allProfiles())")
 assert.equal(a('Object.keys(personalState("lists").lists).length'),0)
 a("activateProfile('main',allProfiles())")
 assert(put('t22',{title:'Series',state:1,addedAt:50,episodes:12,rating:9,runtime:24,release:'2000-01-01'}))
 assert(put('t22-1-0',{title:'Series',at:10,total:12,seconds:0,done:true,ranges:[[1,10]],end:10}))
 assert(put('t22-1-8',{title:'Series',at:15,total:12,seconds:600,duration:1500,done:false}))
 assert(put('m30',{title:'Later',state:1,rating:5,runtime:120,addedAt:65,release:'2020-12-01'}))
 assert.equal(a('libraryRows()[0].id'),'m30')
 assert.equal(a('libraryRows()[1].time'),'1h 3m')
 assert.equal(a('watchProgress.remaining(5,0,{count:1}).seconds'),null)
 assert.equal(a("watchProgress.path({id:'test',minutes:60},3,n=>n===1,k=>k==='resume:test:2'?300:0)"),'2 episodes left · About 35m')
 tap('Recently added  ▾')
 tap('Least time left')
 assert.equal(a('libraryRows()[0].id'),'t22')
 for(const [key,id] of Object.entries({progress:'t22',date:'m30',rating:'t22',title:'m30'})){
  assert.equal(a('librarySort="'+key+'";libraryRows()[0].id'),id)
 }
 assert(put('m31',{title:'Future',release:'2999-04-04',state:1}))
 assert(put('m32',{title:'Finished',state:2}))
 assert(put('m33',{title:'Ignored',state:1}))
 assert(put('p:avoid:m33',{title:'Ignored',hide:true}))
 assert.equal(a('JSON.parse(catalogState("surprise")).personal.choices.map(v=>v.id).join()'),'m30')
 a("openLibrary('resume');act(render()[0].find(r=>r[7]==='removeResume')[8])")
 tap('Hidden from Continue Watching (1) ▾')
 tap('Restore')
 assert(a("render()[0].some(r=>r[7]==='removeResume')"))
 assert.equal(a("JSON.parse(catalogSaves()['t22-1-8']).seconds"),600)
 assert(put(member,{title:'Series',active:false}))
 assert(put(list,{name:'',deleted:true}))
 assert.equal(a('Object.keys(personalState("lists").lists).length'),0)
 assert(a('!!catalogSaves().t22'))
 console.log('Verified time left, personalized surprise picks, sorting, private lists and restoring Continue Watching without changing progress.')
}

// Saved titles can be opened without the network. Public guide text stays local.
{
 const c=vm.createContext({catalog}),a=code=>vm.runInContext(code,c)
 a(lib+'\n'+read('ios/Resources/Plan.js')+'\nsetup(catalog,"","offline-check")')
 const put=(id,v)=>a('catalogWrite('+JSON.stringify(id)+','+JSON.stringify(JSON.stringify(v))+')')
 assert.equal(a("act(render()[0].find(r=>r[1]==='Moods   ›')[8])"),'catalog:moods')
 const old={title:'Series',state:1,addedAt:Date.now()-15*86400000}
 assert(put('t55',old))
 assert(put('m56',{...old,title:'Upcoming',release:'2999-03-01'}))
 assert(put('m57',{...old,title:'In progress'}))
 assert(put('m57-0-0',{title:'In progress',seconds:100,duration:5400,done:false,at:Date.now()}))
 assert.equal(a('inboxEpisodes().map(v=>v.id).join()'),'t55')
 a('openInbox();const watchKey=inboxEpisodes()[0].key; markNotice(watchKey,true)')
 assert.equal(a('unreadEpisodes().length'),0)
 assert(a('deleteNotice(watchKey)'))
 assert.equal(a('inboxEpisodes().length'),0)
 assert(a('undoNoticeDeletion([watchKey],owner)'))
 for(const [days,muted,count] of [[0,[],0],[7,['t55'],0],[30,[],0],[14,[],1]]){
  assert(put('p:reminders',{watchlist:days,muted,lead:0,quiet:null}))
  assert.equal(a('inboxEpisodes().length'),count)
 }
 assert(put('offline-guide',{id:'t55',s:1,rows:[[1,'Cached chapter','2021-10-30',23,'Recap']]}))
 assert(!put('offline-guide',{id:'__proto__',s:2,rows:[]}))
 assert(!a('JSON.stringify(profiles.portable(state)).includes("Cached chapter")'))
 a('setup(catalog,save(),"offline-check")')
 assert.match(JSON.parse(a('catalogState("pick:t55")')).offline,/Cached chapter · Recap · 23 min/)
 a("activateProfile('bbbb11111111',allProfiles())")
 assert.equal(a('watchExtras.offline("t55",catalogSaves(),localGuides)'),'')
 assert.equal(a('inboxEpisodes().length'),0)
 const [next]=episodeQueue([[1,'First','2020-01-01',24,'','/still.jpg']],1,[[1,'',1]])
 assert.equal(next.still,'/still.jpg')
 assert.equal(next.minutes,24)
 console.log('Verified Up Next metadata, Moods, reminder eligibility, dismissal, offline guides and profile isolation.')
}

await import('./tv-filter-test.mjs')

{
 const {turkishMovies,validMovies}=await import('./turkish-movies.mjs')
 const now=Date.now(),movie=i=>({id:'m'+i,title:'Film '+i,popularity:2})
 const fixture=async(group,page,dates)=>{
  if(group==='turkish')return {page:1,total:2,pages:1,items:[movie(1),movie(10002)]}
  if(!dates.gte)return {page,total:10001,pages:501,items:[movie(1)]}
  const first=dates.gte==='1800-01-01'
  assert.equal(dates.lte,first?'1999-12-31':'2199-12-31')
  const total=first?5000:5001,offset=(page-1)*20
  return {page,total,pages:Math.ceil(total/20),items:Array.from({length:Math.min(20,total-offset)},(_,i)=>movie((first?0:5000)+offset+i+1))}
 }
 const films=await turkishMovies(fixture)
 assert.equal(films.rows.length,10002)
 assert.equal(films.counts.tr.unique,10001)
 assert(validMovies(films))
 assert(!validMovies({...films,checked:now-8*86400000}))
 assert(!validMovies({...films,rows:[...films.rows,films.rows[0]]}))
 await assert.rejects(turkishMovies(async()=>({page:2,total:1,pages:1,items:[movie(9)]})))
 await assert.rejects(turkishMovies(async()=>({page:1,total:1,pages:1,items:[{id:'t3',title:'TV'}]})))
 console.log('Verified Turkish movie date splitting, deduplication, invalid pages and supplement expiry.')
}
