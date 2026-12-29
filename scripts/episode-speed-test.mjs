import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
import {directory} from './episode-index.mjs'
import {pool,parallel} from './episode-pool.mjs'
import {workList,sameSeries,sample} from './episode-audit.mjs'

const now=Date.now()
const input={version:1,at:now,rows:[[3,'tt1234567',100],[2,'tt0099999',300],[1,'tt0099999',200]]}
const lookup=directory(input,now,3)
assert.equal(lookup({im:'tt1234567'}).id,3)
assert.equal(lookup({tvdb:200}).id,1)
assert.equal(lookup({im:'tt0099999'}),undefined)
assert.equal(lookup({im:'tt1234567',tvdb:200}),undefined)
assert.equal(lookup({im:'tt1111111'}),null)
assert(!sameSeries({im:'tt1234567',tvdb:500},lookup({im:'tt1234567',tvdb:500})))
assert.throws(()=>directory(input,now,4))
assert.throws(()=>directory(input,now+49*3600000,3))
assert.throws(()=>directory({...input,rows:[input.rows[0],input.rows[0]]},now,2))

const ids=Array.from({length:2000},(_,i)=>'t'+(i+1))
assert.equal(new Set(sample(ids,120)).size,120)
assert(sample(ids,120).at(-1)===ids[1991])
assert.deepEqual(sample(ids.slice(0,2),120),ids.slice(0,2))
const state=Object.fromEntries(ids.slice(0,1000).map(k=>[k,10]))
const jobs=workList(ids,state,20,8000)
assert.equal(jobs.length,new Set(jobs).size)
assert.equal(jobs.slice(0,100).filter(id=>state[id]).length,20)
assert.equal(jobs.filter(id=>!state[id]).length,1000)

let active=0,peak=0,stopped=false
const poolA=pool(4,2,()=>stopped,{cooldown:30})
const starts=[],seen=[]
await parallel(Array.from({length:18},(_,i)=>i),6,async i=>{
 const result=await poolA.run(async attempt=>{
  starts.push(Date.now())
  if(!i&&!attempt)throw Error('429')
  active++;peak=Math.max(peak,active)
  await wait(12)
  active--
  return i
 })
 seen.push(result)
})
assert.equal(new Set(seen).size,18)
assert.equal(poolA.stats.throttles,1)
assert.equal(poolA.stats.calls,19)
assert(starts[1]-starts[0]>=30)
assert(starts.slice(1).every((v,i)=>v-starts[i]>=4))
assert(peak<=2)
stopped=true
await assert.rejects(poolA.run(()=>0),/Paused/)
const blocked=pool(1,1,()=>false,{cooldown:1})
await assert.rejects(blocked.run(()=>{throw Error('429')}),/429/)
assert.equal(blocked.stats.calls,2)
console.log('Verified duplicate IDs, expiry, work distribution, pacing, backoff and retry limits.')
