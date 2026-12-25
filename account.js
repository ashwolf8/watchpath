'use strict'
const el=id=>document.getElementById(id)
const query=new URLSearchParams(location.search),phone=query.has('phone'),modern=query.get('phone')==='9'
const msg=el('status'),form=el('form'),prefs=el('prefs'),back=el('back')
const fragment=new URLSearchParams(location.hash.slice(1))
if(location.hash||query.has('code')||query.has('error'))history.replaceState(null,'',location.pathname+(phone?location.search:''))
let mode,token,busy=false
back.hidden=!back||phone
el('merge').hidden=!phone
const show=(id,on)=>el(id).hidden=!on
function screen(next,text){
 mode=next
 msg.id='status'
 msg.textContent=text||''
 el('title').textContent=({options:'Sign in',email:'Sign in with email',recover:'Forgot password?',reset:'Set a new password',account:'Your account',pending:'Connecting…',signup:'Create account'})[mode]
 for(const id of ['retry','switchUser'])show(id,false)
 show('methods',mode==='options')
 show('form',['email','recover','reset','signup'].includes(mode))
 if(mode==='options')el('methods').append(prefs)
 else form.insertBefore(prefs,el('login'))
 show('prefs',['options','email','signup'].includes(mode))
 el('email').disabled=mode==='reset'
 show('address',mode!=='reset')
 el('password').disabled=mode==='recover'
 el('password').value=el('password2').value=''
 el('password').autocomplete=mode==='email'?'current-password':'new-password'
 el('label').textContent=mode==='reset'?'New password':'Password'
 show('secret',mode!=='recover')
 show('repeat',mode==='reset')
 el('password2').required=mode==='reset'
 show('forgot',mode==='email')
 show('create',mode==='email')
 el('login').textContent=({recover:'Send reset link',reset:'Update password',signup:'Create account'})[mode]||'Sign in'
 el('other').textContent=['signup','recover','reset'].includes(mode)?'Back to sign in':'Other sign-in options'
}
function ready(){
 localStorage.removeItem('wpReauth')
 if(!phone)return location.replace('./')
 screen('account','Signed in. Tap Check sign-in above to finish connecting.')
 msg.id='phone-ready'
}
function rememberChoice(){
 if(phone)localStorage.setItem('wpMerge',el('import').checked?'yes':'no')
 return el('remember').checked
}
async function options(text='Sync your watchlist across devices.'){
 screen('options',text)
 const providers=['apple','google']
 for(const k of providers)el(k).disabled=true
 try{
  const {external}=await cloud.settings()
  const missing=[]
  for(const k of providers){
   const active=!!external[k]&&(!phone||modern)
   el(k).disabled=!active
   if(!active)missing.push(k==='apple'?'Apple':'Google')
  }
  el('notice').textContent=phone&&!modern?'Update WatchPath for more sign-in options.':missing.length?missing.join(' and ')+(missing.length===1?' is':' are')+' not available yet.':''
 }catch{el('notice').textContent='Could not check Apple and Google availability.'}
}
async function finishOAuth(url){
 try{
  if(!url)throw Error('Sign-in cancelled.')
  const redirect=new URL(url)
  if(phone&&(redirect.protocol!=='watchpath:'||redirect.host!=='auth'||redirect.pathname!=='/callback'))throw Error('Invalid sign-in link.')
  if(!redirect.searchParams.get('code'))throw Error('Sign-in was cancelled or expired.')
  await cloud.complete(redirect.searchParams.get('code'))
  ready()
 }catch(err){options(err.message)}
}
window.watchpathCallback=finishOAuth
for(const k of ['apple','google'])el(k).onclick=async()=>{
 if(mode!=='options'||el(k).disabled)return
 screen('pending','Finish signing in with '+(k==='google'?'Google':'Apple')+'.')
 try{location.assign(await cloud.authorize(k,rememberChoice(),phone))}
 catch(err){options(err.message)}
}
el('emailBtn').onclick=()=>{screen('email','Use your WatchPath email and password.');el('email').focus()}
el('forgot').onclick=()=>screen('recover','Enter your account email to receive a password reset link.')
el('create').onclick=()=>screen('signup','Use at least 8 characters for your password.')
el('other').onclick=()=>{
 token=null
 if(mode==='email')options()
 else screen('email','Use your WatchPath email and password.')
}
el('retry').onclick=()=>location.reload()
el('switchUser').onclick=()=>options('Sign in to another account. Progress stays separate.')
form.onsubmit=async e=>{
 e.preventDefault()
 if(busy)return
 busy=true
 const email=el('email').value.trim(),password=el('password').value
 for(const b of form.querySelectorAll('button'))b.disabled=true
 try{
  if(mode==='recover'){
   await cloud.recover(email)
   screen('email','If this email has an account, check your inbox for a reset link. Open it to choose a new password.')
   return
  }
  if((mode==='signup'||mode==='reset')&&password.length<8)throw Error('Use at least 8 characters.')
  if(mode==='reset'){
   if(!token)throw Error('Request a new reset link.')
   if(password!==el('password2').value)throw Error('The passwords do not match.')
   await cloud.reset(token,password)
   token=null
   screen('email','Password updated. Sign in with your new password.')
   return
  }
  if(await cloud.login(email,password,mode==='signup',rememberChoice()))ready()
  else screen('email','Check your inbox to confirm your email, then sign in.')
 }catch(err){msg.textContent=err.message}
 finally{busy=false;for(const b of form.querySelectorAll('button'))b.disabled=false}
}
async function start(){
 if(typeof cloud==='undefined'||!cloud.enabled){
  screen('pending','Could not load sign-in. Check your connection and try again.')
  return show('retry',true)
 }
 window.wpAccount={...cloud,async exchange(changes,id){
  try{return await cloud.exchange(changes,id)}
  catch(err){
   if(phone&&[400,401].includes(err.status)&&cloud.owner()===id){
    localStorage.setItem('wpReauth',id)
    screen('email','Please sign in again to reconnect.')
   }
   throw err
  }
 }}
 if(query.has('error')||fragment.has('error'))return options('This link expired or sign-in was cancelled. Please try again.')
 if(!phone&&fragment.get('type')==='recovery'){
  token=fragment.get('access_token')
  screen('pending','Checking your reset link…')
  try{
   if(!token)throw Error()
   const user=await cloud.recoveryUser(token)
   if(!user.email)throw Error()
   el('email').value=user.email
   screen('reset','Choose a new password for '+user.email+'.')
  }catch{token=null;screen('recover','This reset link is invalid or expired. Request another one.')}
  return
 }
 if(!phone&&query.has('code'))return finishOAuth(location.origin+location.pathname+'?'+query)
 const id=cloud.owner()
 if(!id)return options()
 if(phone){
  if(localStorage.getItem('wpReauth')===id)return screen('email','Please sign in again to reconnect.')
  return ready()
 }
 back.textContent='Back to watchlist'
 screen('pending','Checking your saved sign-in…')
 try{
  await cloud.exchange({},id)
  screen('account','Signed in as '+cloud.read().user.email)
  show('switchUser',true)
 }catch(err){
  screen('email',[401,400].includes(err.status)?'Your session expired. Sign in again to resume syncing.':'Could not verify your account. Check your connection and try again.')
  show('retry',true)
 }
}
start()
addEventListener('hashchange',()=>{if(location.hash&&!phone)location.reload()})
