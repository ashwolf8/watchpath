import {workList} from './episode-audit.mjs'

// Same single writer and feed as the catalog scan. A deadline or a temporary
// upstream error leaves the unchecked IDs due in the next scheduled run.
export function dailyQueue(list,state,day,budget,inventory,prior,only=false,minimum=2200){
 const known=new Set(list)
 const ids=inventory.rows.map(([id])=>id)
 const regional=new Set(ids)
 if(ids.length<minimum||regional.size!==ids.length||ids.some(id=>!known.has(id)))throw Error('Inconsistent Turkish TV inventory')
 const done={},waiting=[],retry=[]
 for(const id of ids){
  if(prior?.day===day&&prior.done?.[id])done[id]=prior.done[id]
  else if(state[id]<0)retry.push(id)
  else waiting.push(id)
 }
 const pending=waiting.concat(retry).slice(0,budget)
 if(!only&&pending.length<budget){
  const others=list.filter(id=>!regional.has(id))
  pending.push(...workList(others,state,day,budget-pending.length))
 }
 return {regional,pending,report:{day,inventory:inventory.checked,total:ids.length,done}}
}

export function regionalSummary({done,total},shards,review){
 const ids=Object.keys(done)
 const result={total,checked:ids.length,pending:total-ids.length,seasons:0,matched:0,review:0,fixed:0,episodes:0,dates:0}
 for(const id of ids){
  const [seasons,matched]=done[id]
  result.seasons+=seasons
  if(matched)result.matched++
  if(review[id])result.review++
  const fix=shards[Number(id.slice(1))%64].shows[id]
  if(!fix)continue
  result.fixed++
  for(const part of fix.parts){
   result.episodes+=part.missing
   result.dates+=part.rows.length-part.missing
  }
 }
 return result
}
