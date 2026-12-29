// Match the same tokens when building the index and looking up a title.
export function normal(s){
 return s.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/['’]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
}
export function bucket(w){
 let n=0
 for(const ch of Array.from(w).slice(0,2)) n=(n*131+ch.codePointAt(0))%1024
 return String(n)
}
export function words(s){return normal(s).split(' ').filter(Boolean)}
export function rank(title,query){
 const t=normal(title)
 if(t===query)return 0
 if(t.startsWith(query))return 1
 if(t.includes(' '+query))return 2
 const parts=t.split(' ')
 return query.split(' ').every(w=>parts.some(p=>p.startsWith(w)))?3:4
}


// Bounded edit distance with adjacent transpositions. Only used for fallback matches.
export function typo(title,query){
 const q=query.replaceAll(' ','')
 if(q.length<4||q.length>80)return false
 const limit=q.length>=8?2:1,t=normal(title).replace(/^the /,q.startsWith('the')?'the ':'').replaceAll(' ','')
 if(q.length===t.length){
  const diff=[]
  for(let i=0;i<q.length&&diff.length<3;i++)if(q[i]!==t[i])diff.push(i)
  if(diff.length===2&&q[diff[0]]===t[diff[1]]&&q[diff[1]]===t[diff[0]])return true
 }
 if(Math.abs(q.length-t.length)>limit)return false
 let last,prev=Array.from({length:q.length+1},(_,i)=>i)
 for(let i=1;i<=t.length;i++){
  const row=[i]
  let best=i
  for(let j=1;j<=q.length;j++){
   let d=Math.min(prev[j]+1,row[j-1]+1,prev[j-1]+Number(t[i-1]!==q[j-1]))
   if(i>1&&j>1&&q[j-1]===t[i-2]&&q[j-2]===t[i-1])d=Math.min(d,last[j-2]+1)
   row.push(d);best=Math.min(best,d)
  }
  if(best>limit)return false
  last=prev;prev=row
 }
 return prev[q.length]<=limit
}
export function matchesFilters(item,{genre,country,year,rating}){
 return (!genre||item.genreIds?.includes(+genre))&&(!year||item.date?.startsWith(year))&&
  (!rating||item.votes>0&&item.rating>=+rating)&&(!country||(country==='arabic'?item.language==='ar':item.origin?.includes(country)))
}
