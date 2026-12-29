// The published patch is limited to dated regular episodes missing from
// WatchPath's source. TVmaze episode data is adapted under CC BY-SA 4.0.
import {dayOK,num,validFix} from '../catalog/repairs.mjs'
export function sameSeries(show,other){
 const imdb=other?.externals?.imdb,tvdb=other?.externals?.thetvdb
 if(show.im&&imdb&&show.im!==imdb||show.tvdb&&tvdb&&show.tvdb!==tvdb)return false
 return Boolean(show.im&&show.im===imdb||show.tvdb&&show.tvdb===tvdb)
}
const consecutive=rows=>rows.every(([n],i)=>n===i+1)
function comparable(episodes){
 const groups=new Map()
 for(const e of episodes){
  if(e.type!=='regular'||!num(e.season)||!num(e.number))continue
  if(!groups.has(e.season))groups.set(e.season,[])
  groups.get(e.season).push(e)
 }
 return groups
}
export function compare(show,lists,other,episodes,now){
 const maze=other&&sameSeries(show,other)?other.id:null
 let groups=comparable(maze?episodes:[])
 // For a single continuous run, TVmaze can group the same sequence by
 // calendar year. Re-index only full, ordered year blocks. The same dates
 // and alignment checks below still have to pass.
 if(show.seasons.length===1&&show.seasons[0][0]===1&&groups.size>1&&[...groups.keys()].every(y=>y>=1900&&y<=2100)){
  const sorted=[...groups].sort((a,b)=>a[0]-b[0]).flatMap(([,a])=>a.slice().sort((x,y)=>x.number-y.number))
  if(sorted.every((e,i)=>e.airdate&&(!i||e.airdate>=sorted[i-1].airdate)&&
     (i&&e.season===sorted[i-1].season?e.number===sorted[i-1].number+1:e.number===1))){
   groups=new Map([[1,sorted.map((e,i)=>({...e,season:1,number:i+1}))]])
  }
 }
 const today=new Date(now).toISOString().slice(0,10)
 const aired=d=>dayOK(d)&&d<=today
 const eligible=e=>aired(e.airdate)&&(e.airstamp?Date.parse(e.airstamp)<=now:e.airdate<today)
 const parts=[],issues=[]
 let fromMaze=false,previous=null
 const seasons=new Map(show.seasons.map(([s,count])=>[s,count]))
 const lastSeason=Math.max(0,...seasons.keys())
 const last=show.last
 const extra=last&&num(last[0])&&num(last[1])&&aired(last[2])&&last[0]===lastSeason+1&&last[1]===1?[last[0]]:[]
 const ordered=[...new Set([...seasons.keys(),...groups.keys(),...extra])].sort((a,b)=>a-b)
 for(const s of ordered){
  const declared=seasons.get(s)||0
  const rows=lists.get(s)||[]
  const byN=new Map(rows.map(([n,d])=>[n,d]))
  const fixes=new Map(),anchors=[]
  const dates=new Set(rows.map(r=>r[1]).filter(Boolean))
  if(byN.size!==rows.length||rows.some(([n])=>!num(n))||!Number.isInteger(declared)||declared<0){
   issues.push(s);previous=null;continue
  }
  // A season response can lead the summary. Publish actual rows only.
  if(consecutive(rows))for(const [n,d] of rows){
   if(n>declared&&aired(d)&&n===declared+fixes.size+1)fixes.set(n,[n,d])
  }
  // The series endpoint can confirm an aired row ahead of its season
  // endpoint. Require a known exact position, not an inferred run length.
  if(last?.[0]===s&&num(last[1])&&aired(last[2])&&!byN.get(last[1])&&!dates.has(last[2])&&
     (byN.has(last[1])&&last[1]<=declared||consecutive(rows)&&last[1]===rows.length+1&&s>=lastSeason)){
   fixes.set(last[1],[last[1],last[2]])
  }
  const source=(groups.get(s)||[]).slice().sort((a,b)=>a.number-b.number)
  const terminal=source.at(-1)
  const aligned=source.length&&source.every((e,i)=>e.number===i+1&&
   (!byN.get(e.number)||!e.airdate||byN.get(e.number)===e.airdate))
  const matches=source.filter(e=>eligible(e)&&byN.get(e.number)===e.airdate)
  // Require the same numbering and two independent matching broadcast
  // dates. An entire subsequent season needs a matched prior finale.
  const linked=aligned&&new Set(matches.map(e=>e.airdate)).size>=2&&
   matches[0].number<=2&&matches.at(-1).number>=Math.max(...byN.keys(),0)-1
  // A guide can put a separately catalogued sequel after the original's
  // finale. Require evidence on the new season itself before importing it.
  const corroborated=source.length&&(show.seasons.some(r=>r[0]===s&&r[2]===source[0].airdate)||
   [last,show.next].some(e=>e?.[0]===s&&dayOK(e[2])&&source[e[1]-1]?.airdate===e[2]))
  const follows=aligned&&corroborated&&s>=lastSeason&&!rows.length&&previous?.s===s-1&&previous.day<source[0].airdate
  if(linked||follows){
   if(linked)for(const e of [matches[0],matches.at(-1)])anchors.push([e.number,e.airdate])
   for(const e of source){
    if(!eligible(e))break
    if(byN.get(e.number)||fixes.has(e.number))continue
    // A guide may roll S2E1 into the tail of S1. Never extend an earlier
    // season across a later TMDB season or move its absolute numbering.
    if(e.number>declared&&s<lastSeason)break
    // Same-day gaps often represent a double-length broadcast already
    // included in another slot. Require manual review for those.
    if(!byN.has(e.number)&&dates.has(e.airdate))continue
    if(show.next?.[0]===s&&show.next[1]<=e.number&&!aired(show.next[2]))break
    // Don't extrapolate through a conflicting or absent earlier row.
    if(e.number>1&&!byN.has(e.number-1)&&!fixes.has(e.number-1))break
    fixes.set(e.number,[e.number,e.airdate,String(e.name||'').slice(0,160)])
    fromMaze=true
   }
  }
  previous=linked&&eligible(terminal)&&byN.get(terminal.number)===terminal.airdate&&terminal.number===rows.length?
   {s,day:terminal.airdate}:null
  if(fixes.size){
   const additions=[...fixes.values()].sort((a,b)=>a[0]-b[0])
   const missing=additions.filter(([n])=>!byN.has(n)).length
   const count=Math.max(declared,additions.at(-1)[0],rows.length+missing)
   const internal=count>declared&&rows.length===declared&&rows.at(-1)?.[0]===count&&additions.at(-1)[0]<=declared
   if(rows.length||additions.length===count)parts.push({s,count,anchors,rows:additions,base:declared,
    missing,internal})
  }
  if((declared>rows.length+Array.from(fixes.keys()).filter(n=>!byN.has(n)).length)||
     source.some(e=>eligible(e)&&!byN.has(e.number)&&!fixes.has(e.number))||(!aligned&&source.length&&rows.length!==source.length))issues.push(s)
 }
 const fix={at:now,seasonCheck:1,parts,...(fromMaze?{maze}:{})}
 if(parts.length&&!validFix(fix,now))throw Error('Invalid correction')
 return {fix:parts.length?fix:null,issues}
}
export function workList(ids,state,day,budget){
 const fresh=[],due=[]
 for(const id of ids){
  const when=state[id]
  if(when==null)fresh.push(id)
  else if(Math.abs(when)<=day)due.push(id)
 }
 due.sort((a,b)=>Math.abs(state[a])-Math.abs(state[b]))
 // Interleave rechecks so a time-limited run still advances the first pass.
 const jobs=[]
 let i=0,j=0
 while(jobs.length<budget&&(i<fresh.length||j<due.length)){
  if(j<due.length&&(i===fresh.length||jobs.length%5===0))jobs.push(due[j++])
  else jobs.push(fresh[i++])
 }
 return jobs
}

// Fixed strata give a repeatable sample across the popularity-ordered queue.
export function sample(ids,size){
 if(size>=ids.length)return ids.slice()
 return Array.from({length:size},(_,i)=>ids[Math.floor((i+0.5)*ids.length/size)])
}
