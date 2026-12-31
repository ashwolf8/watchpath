import assert from 'node:assert/strict'
import {compare,workList,sameSeries} from './episode-audit.mjs'
import {mergeRows,validFix,withRepairs} from '../catalog/repairs.mjs'
import {episodePlan,episodeQueue,streamPath} from '../catalog/playback.mjs'
const now=Date.now(),a='2015-01-01',b='2015-01-08',c='2015-01-15',d='2015-01-22'
const row=(number,airdate,season=1)=>({number,airdate,season,type:'regular',name:'Entry '+number})
const show={im:'tt1234567',tvdb:42,seasons:[[1,3,a]]}
const other={id:954,externals:{imdb:show.im,thetvdb:42}}
const eps=[row(1,a),row(2,b),row(3,c),row(4,d),row(5,'2099-01-01')]
const run=(series=show,rows=[[1,a],[3,c]],source=eps,match=other)=>compare(series,new Map([[1,rows]]),match,source,now)
const fix=run().fix
assert(validFix(fix))
assert.deepEqual(fix.parts[0].rows.map(e=>e[0]),[2,4])
const view=withRepairs({seasons:[[1,'',3]]},fix)
assert.equal(episodePlan(view.seasons).total,4)
const merged=mergeRows([[1,'First',a],[3,'Third',c]],view.fix.parts[0])
assert.deepEqual(merged.map(r=>r[0]),[1,2,3,4])
assert.deepEqual(mergeRows(merged,fix.parts[0]),merged)
assert.equal(streamPath('t345',1,episodeQueue(merged,1,view.seasons)[3].n),'tv/345/1/4')
assert.equal(mergeRows([[2,'New','2099-04-30']],fix.parts[0])[0][2],'2099-04-30')
assert.equal(mergeRows([[1,'Different',b]],fix.parts[0]).length,1)
assert(!validFix({...fix,at:now-101*86400000}))
assert(!validFix({...fix,parts:[{...fix.parts[0],rows:[[1,'2099-04-30']]}]}))
assert(!sameSeries(show,{externals:{imdb:'tt1234568',thetvdb:42}}))
assert(!sameSeries(show,{externals:{imdb:show.im,thetvdb:12}}))
assert(!run(show,undefined,eps,{id:1}).fix)
assert(!run(show,[[1,a],[2,null],[3,d]]).fix)
assert(!run(show,[[1,a]]).fix)
const full=[[1,a],[2,b],[3,c]]
const split={...show,seasons:[[1,3],[2,1,d]]}
assert(!run(split,full).fix)
assert(!run({...show,next:[1,4,'2099-01-01']},full).fix)
assert.equal(run({...show,seasons:[[1,2]]},full,[],null).fix.parts[0].rows[0][0],3)
assert.equal(run(show,[[1,a],[2,null],[3,c]]).fix.parts[0].rows[0][1],b)
const followup=[...eps.slice(0,3),row(1,d,2)]
const sequel=run({...show,status:'Ended',last:[1,3,c]},full,followup)
assert(!sequel.fix&&sequel.issues.includes(2))
assert(!run(show,full,followup).fix)
assert(!run({...show,seasons:[[1,3,a],[2,0,b]]},full,followup).fix)
const second=run({...show,seasons:[[1,3,a],[2,0,d]]},full,followup).fix
assert.equal(second.parts[0].s,2)
assert.equal(withRepairs({seasons:[[1,'',3]]},second).seasons.length,2)
assert(!run(show,full,[...eps.slice(0,3),row(1,d,3)]).fix)
const year=run(show,full,[row(1,a,2015),row(2,b,2015),row(3,c,2015),row(1,d,2016)]).fix
assert.equal(year.parts[0].rows[0][0],4)
assert(!run(show,full,[...eps.slice(0,3),{...row(4,d),type:'special'}]).fix)
const ids=Array.from({length:1300},(_,n)=>'t'+(n+1))
const state={}
for(let day=1;day<=4;day++)for(const id of workList(ids,state,day,500))state[id]=day+1
assert.equal(Object.keys(state).length,1300)
assert.deepEqual(workList(['t1','t2','t3'],{t1:-10,t2:9,t3:12},10,600),['t2','t1'])
console.log('Verified gap filling, season boundaries, alternate numbering, identity checks, expiry, retries and fair full catalog rotation.')

assert.deepEqual(run({...show,last:[1,4,d]},full,[],null).fix.parts[0].rows,[[4,d]])
assert(!run({...show,last:[1,9,d]},full,[],null).fix)
assert(!run({...show,last:[1,4,'2099-01-01']},full,[],null).fix)
assert.equal(run().fix.parts[0].missing,2)

const double=run(show,[[1,a],[3,c],[4,d]],[row(1,a),row(2,a),row(3,c),row(4,d)])
assert(!double.fix&&double.issues.includes(1))
const hole=run(split,[[1,a],[3,c],[4,d]],eps.slice(0,4)).fix
assert.equal(hole.parts[0].count,4)
assert.equal(withRepairs({seasons:[[1,'',3],[2,'',1]]},hole).seasons[0][2],4)

const {dailyQueue,regionalSummary}=await import('./turkish-audit.mjs')
const inventory={rows:[['t1'],['t2'],['t3']],checked:5}
const known=['t1','t2','t3','t4']
const daily=(prior,only=false,day=5)=>dailyQueue(known,{t1:65,t2:-6},day,10,inventory,prior,only,3)
const first=daily({},true)
assert.deepEqual(first.pending,['t1','t3','t2'])
first.report.done.t1=[2,true]
assert.deepEqual(daily(first.report).pending,['t3','t2','t4'])
assert.deepEqual(daily(first.report,true,6).pending,first.pending)
first.report.done.t2=[1,false]
first.report.done.t3=[1,false]
assert.deepEqual(daily(first.report,true).pending,[])
assert.deepEqual(daily(first.report).pending,['t4'])
assert.throws(()=>dailyQueue(known,{},5,10,{rows:[['t9']]},{},false,1))
assert.throws(()=>dailyQueue(known,{},5,10,{rows:[['t1'],['t1']]},{},false,1))
const buckets=Array.from({length:64},()=>({shows:{}}))
buckets[1].shows.t1={parts:[{missing:1,rows:[[1,a],[2,b]]}]}
assert.deepEqual(regionalSummary(first.report,buckets,{t3:[1]}),{total:3,checked:3,pending:0,seasons:4,matched:1,review:1,fixed:1,episodes:1,dates:1})
console.log('Verified daily Turkish checks, restart after interruption, retries and separate counts for existing corrections.')
