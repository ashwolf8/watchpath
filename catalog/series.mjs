import {normal,rank} from './search.mjs'

// Reviewed broadcast fragments. Resolve to the original series before asking
// for any seasons. Different productions with similar names stay separate.
const records=[
 // Cross-checked premiere, cast, or episode references. See README.
 {id:"t74457",other:["t286534"],original:"7YÜZ",names:["7 Yüz","7YÜZ","7 Faces"]},
 {id:"t261918",other:["t341190"],original:"Bir Gece Masalı",names:["Bir Gece Masalı","The Nightfall"]},
 {id:"t64535",other:["t135816"],original:"Eşkıya Dünyaya Hükümdar Olmaz",names:["Eşkıya Dünyaya Hükümdar Olmaz","قطاع الطرق","قطاع الطرق لن يحكموا العالم","Bandits Cannot Rule the World"]},
 {id:"t49071",other:["t342864"],original:"Kurtlar Vadisi: Pusu",names:["Kurtlar Vadisi Pusu","Kurtlar Vadisi: Pusu","وادي الذئاب الكمين"]},
 {id:"t218601",other:["t339271","t224576"],original:"Ben Bu Boşluğu Nasıl?",names:["Ben Bu Boşluğu Nasıl","Ben Bu Boslugu Nasili 2023"]},
 {id:"t299314",other:["t298074"],original:"Ceyda Düvenci ile Bambaşka Sohbetler",names:["Bambaşka Sohbetler","Ceyda Düvenci ile Bambaşka Sohbetler"]},
 {id:"t93216",other:["t254989"],original:"Kuzey Yıldızı: İlk Aşk",names:["Kuzey Yıldızı İlk Aşk"]},
 {id:"t331693",other:["t331926"],original:"Sevdam Karadeniz",names:["Sevdam Karadeniz"]},
 {id:"t49535",other:["t49904"],original:"Yanık Koza",names:["Yanik Koza","Yanık Koza","Burned Cocoon"]},
 // Same original titles and premieres. ATV confirms the original season lengths.
 // https://www.atv.com.tr/kanatsiz-kuslar/46-bolum/izle
 {id:'t77574',other:['t72939'],original:'Kanatsız Kuşlar',names:['Kanatsız Kuşlar','Kanatsiz Kuslar']},
 // https://www.atv.com.tr/kalp-hirsizi/7-bolum/izle
 {id:'t110044',other:['t92617'],original:'Kalp Hırsızı',names:['Kalp Hırsızı','Kalp Hirsizi']},
 {id:'t52645',other:['t121461','t245883'],original:'Yasak Elma',title:'The Forbidden Apple',
  names:['The Forbidden Apple','Forbidden Apple','Forbidden Fruit','Yasak Elma','التفاحة المحرمة','التفاح المحرم','التفاح الحرام','التفاحة الحرام']},
 {id:'t311671',other:['t311670'],original:'Aynılar',names:['Aynılar']},
 {id:'t53684',other:['t52888'],original:'Benzemez Kimse Sana',names:['Benzemez Kimse Sana']}
]
const byId=new Map(records.flatMap(r=>[r.id,...r.other].map(id=>[id,r])))
export const seriesId=id=>byId.get(id)?.id||id
export const seriesTitle=(id,fallback,lang)=>lang==='en'&&byId.get(id)?.title||fallback
export const seriesRow=row=>{
 const r=byId.get(row[0])
 return r?[r.id,r.original]:row
}
export function titleMatches(query){
 const term=normal(query)
 if(term.length<3)return []
 return records.filter(r=>r.names.some(n=>normal(n)===term)||r.other.includes('t'+term)).map(r=>[r.id,r.original])
}
export function aliasRank(id,term){
 const r=byId.get(id)
 if(!r)return 4
 if(r.other.includes('t'+term))return 0
 return Math.min(...r.names.map(n=>rank(normal(n).replaceAll('ı','i'),term)))
}
export function seriesRows(rows){
 const unique=new Map()
 for(const row of rows){
  const resolved=seriesRow(row)
  if(!unique.has(resolved[0]))unique.set(resolved[0],resolved)
 }
 return [...unique.values()]
}

// Explicit release dates always take precedence. Don't invent dates for
// untagged rows or change their actual season/episode playback coordinates.
export function confirmAired(id,rows,plan,show,validDate){
 const last=show?.last
 const ended=show?.status==='Ended'&&last&&last[0]>0&&last[3]>0&&validDate(last[2])
 // Kanal 7's published finale on June 10, 2019 confirms all 940 episodes.
 // https://www.kanal7.com/ozel-haber/kanal-7-elif-dizisi-940-bolum-izle-final-10-haziran-pazartesi
 const elif=id==='t49347'&&plan.parts.map(p=>p.s+'-'+p.count).join(',')==='1-183,2-178,3-199,4-195,5-185'&&validDate('2019-06-10')
 if(!ended&&!elif)return
 for(const row of rows){
  if(row.s>0&&row.n>0&&!row.date&&(elif||row.s<last[3]||row.s===last[3]&&row.n<last[0]))row.confirmed=true
 }
}
