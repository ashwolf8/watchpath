import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {words,rank,bucket,normal} from '../catalog/search.mjs'
const read=n=>JSON.parse(readFileSync(join(process.argv[2],n+'.json'),'utf8'))
const tr=read('turkish')
assert(tr.checked&&tr.rows.length>=2200&&tr.rows.length===new Set(tr.rows.map(r=>r[0])).size)
assert(tr.rows.some(r=>r[0]==='t74823'))
const m=read('manifest'),a=read('anime')
const movieIDs=new Set(m.turkishMovies?read('turkish-movies').rows.map(row=>row[0]):[])
assert.equal(movieIDs.size,m.turkishMovies?.total||0)
const indexed=new Set()
for(let i=0;i<256;i++)for(const [id] of read('id-'+i)){
 if(id.startsWith('t'))indexed.add(id)
 else if(movieIDs.size)movieIDs.delete(id)
}
for(const [id] of tr.rows)assert(indexed.has(id),id)
assert.equal(movieIDs.size,0)
const inventory=read('series-ids')
assert.equal(inventory.length,m.counts.tv)
assert.deepEqual(new Set(inventory),indexed)
for(const id of Object.keys(a))if(id.startsWith('t'))assert(indexed.has(id))
assert.deepEqual(read('anime-ids'),Object.keys(a))
for(const [kind,total] of Object.entries(m.counts)){
 const first=read(kind+'-0'),last=read(kind+'-'+Math.floor((total-1)/m.size))
 assert.equal(first.length,m.size)
 assert.equal(last.length,(total-1)%m.size+1)
 for(const [id,title] of [...first.slice(0,5),...last.slice(-5)]){
  assert(read('id-'+(Number(id.slice(1))%256)).some(r=>r[0]===id&&r[1]===title))
  if(kind==='anime')assert(a[id])
 }
}
for(const [id,title] of [['m5801','পথের পাঁচালী'],['t1399','Game of Thrones'],['m1003596','Avengers: Doomsday']]){
 const key=words(title).map(bucket).sort((a,b)=>m.shards[a]-m.shards[b])[0]
 assert(read('s'+key).some(r=>r[0]===id&&rank(r[1],normal(title))<4),id)
}
assert.equal(a.t37854.title,'One Piece')
assert.equal(rank('Spider-Man','spider man'),0)
assert.equal(rank('Eşref Tek','esref'),1)
console.log('Passed catalog searches, ID matches, pagination, aliases and anime guides.')
