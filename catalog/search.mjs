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

