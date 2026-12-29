self.addEventListener('push',event=>{
 const msg=event.data?.json()
 if(!msg||typeof msg.id!=='string'||typeof msg.title!=='string'||typeof msg.body!=='string')return
 event.waitUntil(self.registration.showNotification(msg.title,{
  body:msg.body,tag:'episode-'+msg.id,icon:'/watchpath-icon.png',data:{schedule:true}
 }))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
  for(const client of windows){
   if(new URL(client.url).pathname!=='/'||client.frameType!=='top-level'||!client.focus)continue
   await client.focus()
   client.postMessage({action:'episodeSchedule'})
   return
  }
  await self.clients.openWindow('/?catalog=schedule')
 })())
})

// Cache only public, versioned TMDB poster images. Never intercept account,
// catalog, player or push requests. Opaque failures must not fill storage.
const posters='watchpath-public-posters-v1'
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
let writes=Promise.resolve()
self.addEventListener('fetch',event=>{
 const req=event.request
 if(req.method!=='GET'||req.destination!=='image'||!/^https:\/\/image\.tmdb\.org\/t\/p\/w(185|342|500)\/[\w-]+\.(jpg|png|webp)$/.test(req.url))return
 const task=(async()=>{
  const cache=await caches.open(posters)
  const cached=await cache.match(req.url)
  if(cached)return {response:cached}
  const response=await fetch(req.url,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer'})
  if(!response.ok||!response.headers.get('content-type')?.startsWith('image/'))throw Error()
  const copy=response.clone()
  writes=writes.then(async()=>{
   await cache.put(req.url,copy)
   const keys=await cache.keys()
   if(keys.length>160)await Promise.all(keys.slice(0,keys.length-140).map(k=>cache.delete(k)))
  }).catch(()=>{})
  return {response,write:writes}
 })()
 event.respondWith(task.then(v=>v.response,()=>fetch(req)))
 event.waitUntil(task.then(v=>v.write,()=>{}))
})
