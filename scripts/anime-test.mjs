import assert from 'node:assert/strict'
import {mappings,pending,buildLabels} from './anime-refresh.mjs'
const {series,sources}=mappings({
 m8:{parts:[['1',0,700,1]]},
 t1:{parts:[['0',0,200,12],['1',0,30,12],['2',0,40,6],['2',6,50,6]]},
 t2:{parts:[['a',0,22,6],['a',0,23,0]]},
 t3:{parts:[['1',0,700,12],['1',3,701,20]]},
 t4:{parts:[['1',0,-55,12],['2',0,0,0]]},
 t5:{parts:[['1',0,30,12]]}
})
assert.deepEqual(Object.keys(series),['t1','t2','t5'])
assert.deepEqual(series.t2,[[0,0,22,6],[0,6,23,0]])
assert.equal(sources.size,5)
const now=Date.now()
const cache={30:{through:12,recap:[2],filler:[],at:now},40:{through:7,recap:[],filler:[5],at:now},
 50:{through:6,recap:[],filler:[5],at:now},23:{through:5,recap:[],filler:[],at:now},22:{retry:now+60000}}
const result=buildLabels(series,cache,now)
assert.deepEqual(result.shows.t1,[[1,0,12,12,[],[2]],[2,6,6,6,[5],[]]])
assert.equal(result.shows.t2,undefined)
assert.deepEqual(result.shows.t5,[result.shows.t1[0]])
assert.deepEqual(pending(sources,cache,now),[])
assert.deepEqual(pending(sources,cache,now+86400001).map(x=>x.mal),[22,23])
assert.equal(pending(sources,cache,now+15*86400000).length,5)
console.log('Verified anime offsets, exclusions, deduplication, refresh intervals and retries.')
