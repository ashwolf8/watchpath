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
