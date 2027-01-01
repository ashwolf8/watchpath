// This file runs in the iPhone catalog's main frame only.
;(()=>{
 if(location.origin!=='https://getwatchpath.com'||!location.pathname.startsWith('/catalog/'))return
 const main=document.querySelector('main')
 const nav=main?.querySelector(':scope > nav')
 if(!nav)return
 // Keep the catalog's own buttons wired for switching sections in place.
 nav.style.display='none'
 main.style.paddingTop='10px'
 const title=main.querySelector('h1')
 const tools=main.querySelector('header')
 if(title){
  title.style.fontSize='clamp(21px,6.6vw,28px)'
  title.style.margin='0 0 12px'
 }
 if(tools)tools.style.marginBottom='0'
 const picker=document.querySelector('#lang')
 if(picker)picker.style.maxWidth='30vw'
 const choice=document.querySelector('#browseChoice')
 if(choice)choice.style.clear='both'
 let watching=false
 function report(){
  const expanded=!!document.querySelector('dialog.catalog-player[open],dialog.trailer-view[open]')
  if(expanded===watching)return
  watching=expanded
  window.webkit.messageHandlers.catalog.postMessage(JSON.stringify({action:'playbackLayout',expanded}))
 }
 const observer=new MutationObserver(report)
 observer.observe(document.body,{childList:true})
 window.addEventListener('pagehide',()=>observer.disconnect(),{once:true})
 document.addEventListener('close',report,true)
 report()
 window.watchPathSection=kind=>{
  if(!['movie','tv','anime','schedule'].includes(kind)||document.querySelector('dialog[open]'))return false
  const button=nav.querySelector('[data-k="'+kind+'"]')
  if(!button||!button.onclick)return false
  document.activeElement?.blur()
  button.click()
  window.scrollTo(0,0)
  return button.getAttribute('aria-pressed')==='true'
 }
})()
