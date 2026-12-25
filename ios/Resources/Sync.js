if(location.href!=='https://ashwolf8.github.io/watchpath/account.html?phone=9')return 'AUTH'
try{
 const id=window.wpAccount.owner()
 if(!id||owner&&owner!==id)return 'Use your previous account to sync pending changes.'
 const remote=await window.wpAccount.exchange(JSON.parse(body),id)
 return JSON.stringify({id,remote,remember:window.wpAccount.remembered(),merge:!owner&&localStorage.getItem('wpMerge')==='yes'})
}catch(e){return e.message||'Network error'}
