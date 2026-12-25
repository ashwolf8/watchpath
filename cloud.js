// Public project settings only. Access is checked by Postgres for each user.
const cloud=(()=>{
 const url='https://apyhjqyeltqkddwlwyfg.supabase.co',key='sb_publishable_S2f52nRIijmElyHEtIivNg_rPWYcDXR'
 const sessionKey='wp:session:1'
 const read=()=>{try{return JSON.parse(localStorage.getItem(sessionKey))}catch{return null}}
 const owner=()=>read()?.user?.id
 async function post(path,body,token){
  const response=await fetch(url+path,{method:'POST',headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(18000),redirect:'error'})
  const data=await response.json()
  if(!response.ok)throw Object.assign(Error(data.msg||data.message||data.error_description||'Please sign in again.'),{status:response.status})
  return data
 }
 function save(s){
  if(!s.user?.id||!s.access_token||!s.refresh_token)throw Error('Sign in again.')
  localStorage.setItem(sessionKey,JSON.stringify({user:{id:s.user.id,email:s.user.email},access_token:s.access_token,refresh_token:s.refresh_token,expires_at:s.expires_at||Date.now()/1000+s.expires_in}))
 }
 async function login(email,password,signup){
  const path=signup?'/auth/v1/signup?redirect_to='+encodeURIComponent(location.origin+location.pathname):'/auth/v1/token?grant_type=password'
  const s=await post(path,{email,password})
  if(!s.access_token&&signup)return false
  save(s);return true
 }
 async function exchange(changes,id){
  const run=async()=>{
   let s=read()
   if(!id||owner()!==id)throw Error('Sign in again.')
   if(s.expires_at<Date.now()/1000+90){
    s=await post('/auth/v1/token?grant_type=refresh_token',{refresh_token:s.refresh_token})
    if(s.user?.id!==id||owner()!==id)throw Error('Account changed.')
    save(s)
   }
   const result=await post('/rest/v1/rpc/sync_watchpath',{changes},s.access_token)
   if(owner()!==id)throw Error('Account changed.')
   return result
  }
  return navigator.locks?navigator.locks.request('wp-cloud',run):run()
 }
 function logout(){
  const s=read();localStorage.removeItem(sessionKey)
  if(s)fetch(url+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+s.access_token},keepalive:true}).catch(()=>{})
 }
 return {enabled:!!url&&!!key,owner,read,login,exchange,logout}
})()
