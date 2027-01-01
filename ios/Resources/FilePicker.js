// Isolated WebKit world. Watch only the visible file-page interaction and
// document links it creates. No account bridge or network interception.
(() => {
  const host = location.hostname
  if (location.protocol !== 'https:' || !(host === 'bingeapi.st' || /(^|\.)111477\.xyz$/.test(host))) return
  const send = value => window.webkit.messageHandlers.fileTap.postMessage(value)
  let until = 0
  const live = () => Date.now() < until
  function candidate(node) {
    if (!live() || !node?.matches?.('iframe[src],a[href]')) return
    const url = node.tagName === 'IFRAME' ? node.src : node.href
    if (url && url !== location.href && /^https:\/\//i.test(url)) send(url)
  }
  // Catch nested SVG taps and programmatic clicks on temporary anchors.
  window.addEventListener('click', event => {
    const control = event.composedPath().find(el => el?.matches?.('button,a,[role=button],input[type=submit],input[type=button]'))
    if (event.isTrusted) {
      const text = control || event.target
      if (!(control?.hasAttribute('download') || /download|save file|mp4|mkv/i.test(
        [text?.textContent?.slice(0,180),text?.title,text?.ariaLabel,text?.value].join(' ')))) return
      until = Date.now()+15000
      send(true)
    }
    candidate(control)
  }, true)
  new MutationObserver(changes => {
    if (!live()) return
    for (const change of changes) {
      if (change.type === 'attributes') candidate(change.target)
      for (const node of change.addedNodes) {
        candidate(node)
        node.querySelectorAll?.('iframe[src],a[download][href]').forEach(candidate)
      }
    }
  }).observe(document, {childList:true,subtree:true,attributes:true,attributeFilter:['src','href']})
})()
