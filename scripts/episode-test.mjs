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

// Verified Turkish historical listings. Test actual timestamps and episode
// coordinates, including older seasons and absolute numbering.
{
 const {reviewedDates}=await import('../catalog/reviewed-dates.mjs')
 const {seriesId}=await import('../catalog/series.mjs')
 const {reviewedCoverage}=await import('./turkish-audit.mjs')
 const counts={t38885:419,t82117:199,t315496:38,t84838:29,t127374:8,t250737:38,t220730:116,t39726:101,t205351:0,t76500:0,t32915:0}
 for(const [id,guide] of Object.entries(reviewedDates)){
  const seasons=guide.parts.filter(p=>p.base||id!=='t315496').map(p=>[p.s,'',p.base,p.start])
  const meta={id,original:guide.original,im:guide.im,date:guide.date,seasons}
  const result=withRepairs(meta)
  assert.equal(episodePlan(result.seasons).total-episodePlan(seasons).total,counts[id])
  assert.equal(withRepairs({...meta,im:'tt0000000'}).fix,undefined)
  for(const part of result.fix.parts){
   const input=guide.parts.find(v=>v.s===part.s)
   const existing=new Map(input.anchors)
   const original=Array.from({length:part.base},(_,i)=>[i+part.first,'Original',existing.get(i+part.first)||null])
   if(id==='t39726'&&part.s===9)original.splice(0,original.length,...input.anchors.map(([n,d])=>[n,'Original',d]))
   const rows=mergeRows(original,part)
   assert.equal(rows.length,part.count)
   assert(rows.every(([n,,d],i)=>n===part.first+i&&d&&d<='2026-12-31'))
   assert.deepEqual(mergeRows(rows,part),rows)
   if(original.length){
    const newer=original.map(r=>r.slice())
    newer[0][2]='2099-01-01'
    assert.equal(mergeRows(newer,part)[0][2],'2099-01-01')
   }
  }
 }
 const deniz=reviewedDates.t205351
 const last=withRepairs({...deniz,id:'t205351',seasons:[[7,'',29,'2015-09-07']]}).fix.parts[0]
 assert.equal(last.rows.at(-1)[0],1287)
 assert.equal(last.rows.at(-1)[1],'2015-10-15')
 assert.deepEqual(mergeRows([[1,'Different cut','']],last),[[1,'Different cut','']])
 const e=reviewedDates.t84838
 assert.deepEqual(reviewedCoverage({key:'t84838',first:e.date,im:e.im,seasons:[[1,1,e.date]]},new Map([[1,[[1,e.date]]]])),{episodes:29,dates:0})
 assert.equal(withRepairs({id:'t84838',...e,seasons:[[1,'',31,e.date]]}).fix,undefined)
 assert.equal(withRepairs({id:'t284640',im:'tt35822586',episodes:6,date:'2025-02-22',seasons:[[1,'',7]]}).seasons[0][2],6)
 assert.equal(withRepairs({id:'t284640',im:'tt35822586',episodes:7,date:'2025-02-22',seasons:[[1,'',7]]}).seasons[0][2],7)
 for(const [source,dest] of Object.entries({"t286534":"t74457","t341190":"t261918","t135816":"t64535","t342864":"t49071","t339271":"t218601","t224576":"t218601","t298074":"t299314","t254989":"t93216","t331926":"t331693","t49904":"t49535"}))assert.equal(seriesId(source),dest)
 for(const other of ['t258810','t312433','t214703','t326771'])assert.equal(seriesId(other),other)
 console.log('Verified Turkish guide anchors, numbering, existing bookmarks, updated primary listings and review totals.')
}

{
 const {archiveGuides}=await import('../catalog/archive-guides.mjs')
 const {reviewedCoverage}=await import('./turkish-audit.mjs')
 const {playableEpisode}=await import('../catalog/playback.mjs')
 for(const [id,guide] of Object.entries(archiveGuides)){
  const {original,date,im,layout}=guide
  const seasons=layout.map(([s,count,start])=>[s,'',count,start])
  const item={id,original,date,im,seasons},result=withRepairs(item)
  assert.equal(result.fix.source,guide.source)
  assert.equal(withRepairs({...item,date:'2000-01-01'}).fix,undefined)
  assert.equal(withRepairs({...item,original:'Different title'}).fix,undefined)
  assert.equal(withRepairs({...item,im:'tt0000000'}).fix,undefined)
  assert.equal(withRepairs({...item,seasons:[...seasons,[999,'',1,date]]}).fix,undefined)
  for(const part of result.fix.parts){
   if(part.patch)continue
   const live=part.base?[[1,'Original',part.rows[0][1]]]:[]
   const merged=mergeRows(live,part)
   assert.equal(merged.length,part.count)
   assert.deepEqual(mergeRows(merged,part),merged)
   const q=episodeQueue(merged,part.s,result.seasons)
   assert(q.every((r,i)=>r.n===i+1&&playableEpisode(r)))
   if(live.length){
    const changed=[[1,'Original','2099-01-01']]
    assert.equal(mergeRows(changed,part),changed)
    assert.equal(merged[0][1],'Original')
   }
  }
 }
 const g=archiveGuides.t312223
 assert.deepEqual(reviewedCoverage({key:'t312223',first:g.date,im:g.im,seasons:g.layout},new Map([[1,[[1,g.date]]]])),{episodes:29,dates:0})
 assert(!playableEpisode(episodeQueue([[1,'Pending',null]],1,[[1,'',1]])[0]))
 const source=archiveGuides.t111685
 const item={...source,id:'t111685',seasons:source.layout.map(([s,c,d])=>[s,'',c,d])}
 const part=withRepairs(item).fix.parts[0]
 const raw=part.order.slice().sort((a,b)=>a-b).map(n=>[n,'Original',null,45])
 const q=episodeQueue(mergeRows(raw,part),2,item.seasons)
 assert.deepEqual(q.slice(20,23).map(r=>[r.number,r.n]),[[51,21],[52,52],[53,23]])
 assert.equal(q[21].date,'2022-02-19')
 assert.equal(q[21].minutes,45)
 assert.equal(raw.at(-1)[2],null)
 raw.at(-1)[0]=22
 assert.equal(mergeRows(raw,part),raw)
}
