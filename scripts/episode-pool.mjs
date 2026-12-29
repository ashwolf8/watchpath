// One start-rate limit and concurrency ceiling per upstream, shared by all
// workers. Successful calls can overlap. A 429 pauses the entire upstream.
export function pool(interval,limit,paused,{clock=Date.now,cooldown=15000}={}){
 const queue=[]
 let active=0,next=0,timer=null,strikes=0
 const stats={calls:0,throttles:0}
 function pump(){
  if(timer||!queue.length||active>=limit)return
  if(paused()){
   for(const job of queue.splice(0))job.reject(Error('Paused'))
   return
  }
  const remaining=next-clock()
  if(remaining>0){
   timer=setTimeout(()=>{timer=null;pump()},remaining)
   return
  }
  const job=queue.shift()
  active++
  stats.calls++
  next=clock()+interval*job.weight
  Promise.resolve().then(()=>job.fn(job.attempt)).then(job.resolve,e=>{
   if(e.message==='429'){
    stats.throttles++
    strikes++
    next=Math.max(next,clock()+Math.max(e.retryAfter||0,cooldown*Math.min(4,strikes)))
    if(job.attempt===0&&strikes<4){
     job.attempt++
     queue.unshift(job)
     return
    }
   }
   job.reject(e)
  }).finally(()=>{active--;pump()})
  pump()
 }
 function run(fn,weight=1){
  return new Promise((resolve,reject)=>{
   queue.push({fn,weight,resolve,reject,attempt:0})
   pump()
  })
 }
 return {run,stats}
}
export async function parallel(items,workers,fn){
 let i=0
 await Promise.all(Array.from({length:Math.min(workers,items.length)},async()=>{
  while(i<items.length)await fn(items[i++])
 }))
}
