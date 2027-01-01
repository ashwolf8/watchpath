import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
const js=readFileSync(new URL('../Resources/FilePicker.js',import.meta.url),'utf8')
function frame(hostname) {
  let click,observe
  const events=[]
  const window={addEventListener:(type,cb)=>{if(type==='click')click=cb},webkit:{messageHandlers:{fileTap:{postMessage:v=>events.push(v)}}}}
  const location={hostname,protocol:'https:',href:'https://'+hostname+'/download/test'}
  vm.runInNewContext(js,{window,location,document:{},MutationObserver:class{constructor(cb){observe=cb}observe(){}}})
  return {click,observe,events}
}
assert.equal(frame('challenges.cloudflare.com').click,undefined)
assert.equal(frame('111477.xyz.invalid').click,undefined)
for(const host of ['bingeapi.st','p.111477.xyz']){
 const {click,observe,events}=frame(host)
 const button={matches:s=>s.startsWith('button'),hasAttribute:()=>false,textContent:'Download'}
 const anchor={tagName:'A',matches:()=>true,href:'https://p.111477.xyz/file1'}
 const iframe={tagName:'IFRAME',matches:()=>true,src:'https://p.111477.xyz/file2'}
 click({isTrusted:false,composedPath:()=>[anchor]})
 observe([{addedNodes:[iframe]}])
 assert.deepEqual(events,[])
 click({isTrusted:true,composedPath:()=>[{},button]})
 click({isTrusted:false,composedPath:()=>[anchor]})
 observe([{addedNodes:[iframe]}])
 assert.deepEqual(events,[true,anchor.href,iframe.src])
}
console.log('Nested taps, generated links, short-lived file frames and origin tests passed.')
