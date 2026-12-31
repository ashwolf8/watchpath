// Public project settings only. Access is checked by Postgres for each user.
const cloud=(()=>{
 const url='https://apyhjqyeltqkddwlwyfg.supabase.co',key='sb_publishable_S2f52nRIijmElyHEtIivNg_rPWYcDXR'
 const sessionKey='wp:session:1'
 const read=()=>{try{return JSON.parse(sessionStorage.getItem(sessionKey)||localStorage.getItem(sessionKey))}catch{return null}}
 const owner=()=>read()?.user?.id
 async function post(path,body,token,method='POST'){
  const response=await fetch(url+path,{method,headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(18000),redirect:'error'})
  const data=await response.json().catch(()=>({}))
  if(!response.ok)throw Object.assign(Error(data.msg||data.message||data.error_description||'Please sign in again.'),{status:response.status})
  return data
 }
 function save(s,remember=!sessionStorage.getItem(sessionKey)){
  if(!s.user?.id||!s.access_token||!s.refresh_token)throw Error('Sign in again.')
  const dest=remember?localStorage:sessionStorage
  dest.setItem(sessionKey,JSON.stringify({user:{id:s.user.id,email:s.user.email},access_token:s.access_token,refresh_token:s.refresh_token,expires_at:s.expires_at||Date.now()/1000+s.expires_in}))
  ;(remember?sessionStorage:localStorage).removeItem(sessionKey)
 }
 async function login(email,password,signup,remember=true){
  const path=signup?'/auth/v1/signup?redirect_to='+encodeURIComponent(location.origin+location.pathname):'/auth/v1/token?grant_type=password'
  const s=await post(path,{email,password})
  if(!s.access_token&&signup)return false
  save(s,remember);return true
 }
 async function exchange(changes,id,tools=null){
  const run=async()=>{
   let s=read()
   if(!id||owner()!==id)throw Error('Sign in again.')
   if(s.expires_at<Date.now()/1000+90){
    s=await post('/auth/v1/token?grant_type=refresh_token',{refresh_token:s.refresh_token})
    if(s.user?.id!==id||owner()!==id)throw Error('Account changed.')
    save(s)
   }
   const result=['family-watch','family-list'].includes(tools?.op)?await post('/functions/v1/watchpath-access',tools,s.access_token):
    tools?await post('/rest/v1/rpc/'+(tools.op?.startsWith('family-')?'watchpath_family':'watchpath_tools'),{payload:tools},s.access_token):
    await post('/rest/v1/rpc/sync_watchpath',{changes},s.access_token)
   if(owner()!==id)throw Error('Account changed.')
   return result
  }
  return navigator.locks?navigator.locks.request('wp-cloud',run):run()
 }
 const passKey='wp:family:unlock'
 async function tools(payload,id){
  const op=payload.op==='enter'?'family-enter':payload.op
  if(!op?.startsWith('family-'))return exchange({},id,payload)
  let grant
  try{grant=JSON.parse(sessionStorage.getItem(passKey))}catch{}
  const ticket=grant?.id===id&&grant.slot===payload.slot?grant.ticket:undefined
  const result=await exchange({},id,{...payload,op,ticket})
  if(result.ticket&&op==='family-enter'){
   sessionStorage.setItem(passKey,JSON.stringify({id,slot:payload.slot,ticket:result.ticket}))
  }else if((op==='family-enter'&&result.status==='ok'&&!ticket)||op==='family-leave'||result.status==='required'||(op==='family-save'&&result.status==='ok'))sessionStorage.removeItem(passKey)
  delete result.ticket
  return result
 }
 function logout(){
  sessionStorage.removeItem(passKey)
  const s=read();(sessionStorage.getItem(sessionKey)?sessionStorage:localStorage).removeItem(sessionKey)
  if(s)fetch(url+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+s.access_token},keepalive:true}).catch(()=>{})
 }
 const redirect=location.origin==='https://getwatchpath.com'?'https://getwatchpath.com/account.html':'https://ashwolf8.github.io/watchpath/account.html'
 const settings=()=>post('/auth/v1/settings',undefined,null,'GET')
 const recover=email=>post('/auth/v1/recover?redirect_to='+encodeURIComponent(redirect),{email})
 const recoveryUser=token=>post('/auth/v1/user',undefined,token,'GET')
 const reset=(token,password)=>post('/auth/v1/user',{password},token,'PUT')
 const b64=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
 async function authorize(provider,remember,mobile){
  if(!['apple','google'].includes(provider))throw Error('Unknown provider.')
  const verifier=b64(crypto.getRandomValues(new Uint8Array(48)))
  const challenge=b64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))))
  sessionStorage.setItem('wp:oauth',JSON.stringify({verifier,remember,at:Date.now()}))
  const params=new URLSearchParams({provider,redirect_to:mobile?'watchpath://auth/callback':redirect,code_challenge:challenge,code_challenge_method:'s256'})
  return url+'/auth/v1/authorize?'+params
 }
 async function complete(code){
  const state=JSON.parse(sessionStorage.getItem('wp:oauth')||'null')
  sessionStorage.removeItem('wp:oauth')
  if(!state||!code||Date.now()-state.at>900000)throw Error('This sign-in expired. Please try again.')
  const s=await post('/auth/v1/token?grant_type=pkce',{auth_code:code,code_verifier:state.verifier})
  save(s,state.remember)
 }
 return {enabled:!!url&&!!key,owner,read,login,exchange,tools,logout,settings,recover,recoveryUser,reset,authorize,complete,remembered:()=>!sessionStorage.getItem(sessionKey)}
})()
