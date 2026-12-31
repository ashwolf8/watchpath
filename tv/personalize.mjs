// Preferences are local to this account and TV profile. Store only the
// server actually reported by the embed, never the requested server.
export function tvMemory(scope){
 const key='wp:tv:'+scope
 function read(name){
  try{return JSON.parse(localStorage.getItem(key+name))}catch{return null}
 }
 function write(name,data){
  try{localStorage.setItem(key+name,JSON.stringify(data))}catch{}
 }
 const history=read(':servers')
 let records=Array.isArray(history)?history.filter(r=>Array.isArray(r)&&r[2]>Date.now()-30*86400000):[]
 return {
  first:episode=>records.find(r=>r[0]===episode)?.[1],
  remember(episode,id){
   records=[[episode,id,Date.now()],...records.filter(r=>r[0]!==episode)].slice(0,100)
   write(':servers',records)
  },
  captions(arabic){
   const lang=read(':captions')
   return ['','ar','en','tr'].includes(lang)?lang:arabic?'ar':''
  },
  setCaptions:lang=>write(':captions',lang),
  prompts:()=>read(':skip')!==false,
  setPrompts:on=>write(':skip',on)
 }
}

export function serverHistory(servers,memory,episode,now=Date.now){
 let active=0,elapsed=0,tick,last,playing=false
 function reset(){last=undefined;tick=undefined}
 return {
  preference:servers.find(([id])=>id===memory.first(episode))?.[0]||0,
  event(event,value){
   if(event==='serverchange'){
    const id=servers.find(([id,name])=>id&&typeof value==='string'&&name.toLowerCase()===value.trim().toLowerCase())?.[0]||0
    if(id!==active){active=id;elapsed=0;reset()}
   }
   if(['play','pause','ended','error'].includes(event)){
    playing=event==='play'
    reset()
   }
   if(event==='seek'||event==='buffering')reset()
   if(event!=='time'||!playing||!active||elapsed>=30||!Number.isFinite(value)||value<0||value>=86400)return
   const t=now(),wall=(t-tick)/1000,step=value-last
   if(wall>0&&wall<=5&&step>0&&step<=wall*2+.5)elapsed+=Math.min(step,wall)
   last=value;tick=t
   if(elapsed>=30)memory.remember(episode,active)
  }
 }
}

// Rank only titles already approved for the active profile. No viewing
// history is sent to the catalog service for recommendations.
export function picksFor(titles,db,history,library,available){
 const weights=new Map(),seen=new Set([...history.keys(),...library])
 const array=value=>Array.isArray(value)?value.slice(0,12):[]
 const signals=item=>[
  ...array(item.genreIds).map(v=>['genre'+v,3]),
  ...array(item.origin).map(v=>['country'+v,2]),
  ...(item.language?[['language'+item.language,1]]:[])
 ]
 const recent=[...history.values()].sort((a,b)=>b.at-a.at).slice(0,25)
 for(const id of new Set([...recent.map(row=>row.id),...library])){
  const item={...history.get(id)?.last,...db[id]}
  for(const [key,w] of signals(item))weights.set(key,(weights.get(key)||0)+w*(history.has(id)?2:1))
 }
 return titles.filter(id=>!seen.has(id)&&available(db[id]?.date))
  .map(id=>({id,score:signals(db[id]).reduce((sum,[k])=>sum+(weights.get(k)||0),0)}))
  .filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,10).map(x=>x.id)
}
