// Regular episode flags from MyAnimeList via Jikan Edge. Special episodes never shift absolute numbering.
const episodeTypes=(()=>{
 const ids={tt0409591:'t46260',tt0988824:'t31910',tt0434665:'t30984',tt0388629:'t37854',tt0088509:'t12609',tt0121220:'t12971',tt4644488:'t62715',tt7441658:'t73223',tt6342474:'t70881',tt1528406:'t46261',tt0131179:'t30983'}
 const data={"t46260":{"filler":[97,101,102,103,104,105,106,136,137,138,139,140,143,144,145,146,147,148,149,150,151,152,153,154,155,156,157,158,159,160,161,162,163,164,165,166,167,168,169,170,171,172,173,174,175,176,177,178,179,180,181,182,183,184,185,186,187,188,189,190,191,192,193,194,195,196,197,198,199,200,201,202,203,204,205,206,207,208,209,210,211,212,213,214,215,216,217,218,219],"recap":[26],"through":220},"t30984":{"filler":[33,50,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,91,92,93,94,95,96,97,98,99,100,101,102,103,104,105,106,107,108,109,128,129,130,131,132,133,134,135,136,137,147,148,168,169,170,171,172,173,174,175,176,177,178,179,180,181,182,183,184,185,186,187,188,189,204,205,213,214,228,229,230,231,232,233,234,235,236,237,238,239,240,241,242,243,244,245,246,247,248,249,250,251,252,253,254,255,256,257,258,259,260,261,262,263,264,265,287,298,299,303,304,305,311,312,313,314,315,316,317,318,319,320,321,322,323,324,325,326,327,328,329,330,331,332,333,334,335,336,337,338,339,340,341,355],"recap":[266,295],"through":366},"t37854":{"filler":[50,51,54,55,56,57,58,59,60,98,99,102,131,132,133,134,135,136,137,138,139,140,141,142,143,196,197,198,199,200,201,202,203,204,205,206,213,214,215,216,220,221,222,223,224,225,291,292,303,317,318,319,326,327,328,329,330,331,332,333,334,335,336,382,383,384,406,407,426,427,428,429,492,497,498,499,542,575,576,577,578,590,626,627,628,747,748,749,750,780,781,782,895,896,907,1029,1030],"recap":[279,280,281,282,283,457,458],"through":1180},"t12609":{"filler":[30,31,32,33,45,79,80,81,82,83,127,128,129,130,131,132,149,150,151,152,153],"recap":[],"through":153},"t12971":{"filler":[9,10,12,13,14,15,16,39,40,41,42,43,100,102,108,109,110,111,112,113,114,115,116,117,124,125,170,171,174,195,196,197,198,199,202,203,274,288],"recap":[],"through":291},"t62715":{"filler":[2,15,42,43,44,45,46,50,52,53,68,69,70,73,74,75,76],"recap":[],"through":131},"t73223":{"filler":[3,13,55,56,68,82,125,131,134,135,142,143,144,145,146,147,148],"recap":[29,66,123,124],"through":170},"t70881":{"filler":[32,33,34,35,48,49,50,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,91,92,96,97,104,105,112,113,114,116,117,118,119,120,121,122,123,124,125,126,127,128,129,130,131,132,133,134,135,136,137,138,139,140,152,153,154,155,156,172,209,224,227,232,233,234,235,236,237,238,239,240,241,242,243,244,245,246,247,248,249,250,251,252,253,254,255,256,257,258,259,260,261,262,263,264,265,266,267,268,269,270,271,272,273,274,275,276,277,278,279,280,281],"recap":[],"through":293},"t30983":{"filler":[6,14,17,19,21,24,25,26,29,30,33,36,37,41,44,45,47,51,53,55,56,59,61,62,64,65,66,67,71,73,74,79,80,83,87,88,89,90,92,93,94,95,97,106,107,108,109,110,111,119,120,123,124,125,126,127,135,140,143,148,149,150,151,152,155,158,159,160,161,165,169,175,179,180,181,182,183,184,185,186,187,196,197,198,201,202,203,204,207,208,209,210,211,214,215,216,225,232,235,236,237,245,248,251,252,255,256,257,260,261,262,264,265,273,276,281,282,283,294,295,296,297,298,299,300,303,314,315,318,319,320,321,322,328,337,342,348,349,352,353,357,360,363,364,365,368,369,370,373,376,377,378,379,380,384,388,389,392,393,397,403,404,405,409,410,413,414,418,419,420,423,424,426,433,434,437,439,440,441,442,448,450,451,452,456,459,461,468,471,475,478,480,483,486,489,512,518,519,520,527,536,539,540,541,544,547,548,553,556,562,565,566,567,570,577,582,588,591,594,595,596,599,602,603,604,605,606,607,629,630,631,634,635,636,637,638,639,640,641,658,663,664,665,666,669,670,677,678,679,680,686,687,688,689,692,693,694,695,696,697,698,707,708,709,716,717,718,719,720,721,726,729,730,733,735,736,737,742,743,750,753,757,758,761,762,767,768,769,774,775,776,777,778,784,789,790,791,794,795,796,797,798,799,800,801,802,803,804,805,806,807,813,816,817,818,819,820,821,824,825,826,829,833,834,835,838,839,840,841,842,845,846,851,852,855,856,857,858,859,860,865,868,869,870,871,875,876,877,880,883,884,891,892,893,898,899,900,903,904,905,906,907,908,911,912,913,914,915,918,921,922,923,924,929,930,931,932,933,934,935,936,937,938,939,940,943,944,945,946,947,948,949,950,951,955,956,957,958,959,960,961,962,963,964,965,966,967,968,969,970,975,976,977,978,979,980,981,982,985,986,987,988,989,990,991,992,996,997,998,999,1002,1006,1007,1008,1009,1010,1013,1014,1015,1016,1017,1021,1022,1023,1026,1027,1028,1030,1031,1032,1036,1037,1039,1040,1041,1043,1044,1047,1048,1049,1050,1051,1052,1055,1056,1057,1058,1062,1063,1064,1065,1066,1067,1068,1069,1070,1073,1074,1075,1076,1080,1081,1082,1083,1084,1087,1088,1089,1090,1091,1092,1095,1096,1097,1100,1101,1102,1103,1104,1107,1108,1111,1112,1113,1114,1117,1118,1119,1120,1121,1122,1125,1126,1127,1128,1129,1132,1133,1134,1137,1138,1139,1140,1141,1142,1143,1146,1147,1152,1153,1154,1155,1156,1157,1158,1159,1160,1161,1162,1163,1168,1173,1174,1175,1176,1177,1180,1181,1182],"recap":[],"through":1215},"t31910":{"filler":[57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,91,92,93,94,95,96,97,98,99,100,101,102,103,104,105,106,107,108,109,110,111,112,144,145,146,147,148,149,150,151,170,171,176,177,178,179,180,181,182,183,184,185,186,187,188,189,190,191,192,193,194,195,196,223,224,225,226,227,228,229,230,231,232,233,234,235,236,237,238,239,240,241,242,271,279,280,281,284,285,286,287,288,289,290,291,292,293,294,295,303,304,305,306,307,308,309,310,311,312,313,314,315,316,317,318,319,320,347,348,349,350,351,352,353,354,355,356,357,358,359,360,361,376,377,389,390,394,395,396,397,398,399,400,401,402,403,404,405,406,407,408,409,410,411,412,413,416,417,422,423,427,428,429,430,431,432,433,434,435,436,437,438,439,440,441,442,443,444,445,446,447,448,449,450,460,461,464,465,466,467,468,469,480,481,482,483],"recap":[257,258,259,260],"through":500},"t46261":{"through":328,"filler":[9,19,50,70,71,72,73,74,75,125,126,127,128,129,130,131,132,133,134,135,136,137,138,139,140,141,142,143,144,145,146,147,148,149,150,202,203,204,205,206,207,208,209,210,211,212,213,214,215,216,217,218,219,220,221,222,223,224,225,226,268],"recap":[]}}
 // Reviewed Japanese broadcast numbers, excluding specials. Jikan had stopped
 // marking anime-original cases after 1182. Keep these when its feed refreshes.
 // https://www.detectiveconanworld.com/wiki/List_of_anime-original_cases
 const reviewedConan=[[554,555],[1183,1183],[1186,1186],[1188,1192],[1195,1203],[1206,1213],[1217,1225]]
 function withReviewedCases(row){
  const filler=new Set(row.filler)
  for(const [first,last] of reviewedConan)for(let n=first;n<=last;n++)filler.add(n)
  return {through:Math.max(row.through,1225),filler:[...filler].filter(n=>!row.recap.includes(n)).sort((a,b)=>a-b),recap:row.recap}
 }
 data.t30983=withReviewedCases(data.t30983)
 const known=new Set(Object.values(ids))
 function update(rows){
  if(!rows||typeof rows!=='object')return
  for(const [k,r] of Object.entries(rows)){
   if(!known.has(k)||!Number.isInteger(r?.through)||r.through<(data[k]?.through||1)||r.through>5000)continue
   if(![r.filler,r.recap].every(a=>Array.isArray(a)&&a.length<=r.through&&a.every(n=>Number.isInteger(n)&&n>0&&n<=r.through)))continue
   const row={through:r.through,filler:r.filler,recap:r.recap}
   data[k]=k==='t30983'?withReviewedCases(row):row
  }
 }
 function find(k,n){
  const r=data[k]
  return r?.recap.includes(n)?'Recap':r?.filler.includes(n)?'Filler':''
 }
 // Watch paths with verified IMDb identity and matching season counts.
 const aligned={"tt0168366":"t60572","tt6342474":"t70881","tt0088509":"t12609","tt0121220":"t12971","tt29485149":"t236994","tt4644488":"t62715","tt0139774":"t12697","tt9335498":"t85937","tt5626028":"t65930","tt2051178":"t45845","tt0774809":"t37858","tt3621796":"t61415","tt6424454":"t72304","tt2250192":"t45782","tt0426719":"t45952","tt3741634":"t61374","tt1528406":"t46261","tt15414478":"t248947","tt0421357":"t37863","tt1355642":"t31911","tt0112159":"t890","tt2301807":"t43168","tt12011442":"t110911","tt32864316":"t229858","tt9525238":"t90677","tt7954970":"t76047","tt2076817":"t43295","tt7978710":"t78204","tt19798344":"t195053","tt26346675":"t195923","tt4008500":"t68573","tt3218680":"t61295","tt6071336":"t67882","tt11547516":"t96420","tt15356258":"t132636","tt26916286":"t221301","tt19848562":"t199966"}
 // Separate, sparse catalog feed. Each segment holds the TMDB season (0 means
 // absolute regular numbering), starting offset, mapped size and MAL flags.
 const url='https://raw.githubusercontent.com/ashwolf8/watchpath/anime-live/labels.json'
 let feed=null
 function install(input){
  try{
   if(!input||input.length>1000000)return false
   const next=typeof input==='string'?JSON.parse(input):input
   if(next?.version!==1||!Number.isSafeInteger(next.checked)||next.checked<1||next.checked>Date.now()+300000||next.checked<=(feed?.checked||0))return false
   if(!next.shows||typeof next.shows!=='object')return false
   const entries=Object.entries(next.shows)
   if(!entries.length||entries.length>15000)return false
   const number=n=>Number.isInteger(n)&&n>=0&&n<=5000
   for(const [id,parts] of entries){
    if(!/^t[1-9]\d{0,8}$/.test(id)||!Array.isArray(parts)||!parts.length||parts.length>150)return false
    const ends=new Map()
    for(const part of parts){
     if(!Array.isArray(part)||part.length!==6)return false
     const [s,start,count,through,filler,recap]=part
     if(![s,start,count,through].every(number)||!through||count&&through>count||start<(ends.get(s)||0))return false
     if(![filler,recap].every(a=>Array.isArray(a)&&a.length<=through&&a.every(n=>Number.isInteger(n)&&n>0&&n<=through)))return false
     ends.set(s,start+(count||through))
    }
    if(ends.has(0)&&ends.size!==1)return false
   }
   feed=next
   return true
  }catch{return false}
 }
 function mapped(id,s,n,count,absolute,total){
  for(const [season,offset,length,through,filler,recap] of feed?.shows[id]||[]){
   if(season&&season!==s)continue
   const size=season?count:total
   const local=(season?n:absolute)-offset
   if(!size||offset+(length||through)>size||!(local>=1&&local<=through))continue
   if(recap.includes(local))return 'Recap'
   if(filler.includes(local))return 'Filler'
  }
  return ''
 }
 function combine(a,b){
  return a==='Recap'||b==='Recap'?'Recap':a||b
 }
 function path(f,n){
  if(f.season===0)return ''
  const id=ids[f.im]||aligned[f.im]
  if(!id)return ''
  const absolute=(f.episodeOffset||0)+n
  const prior=ids[f.im]?find(id,absolute):''
  // Some legacy paths partition the same series differently from TMDB.
  // Only use their verified absolute numbering, never the path season.
  if(!aligned[f.im])return prior
  return combine(prior,mapped(id,f.season,n,f.episodes,absolute,f.season===1?f.episodes:0))
 }
 function season(k,s,rows){
  if(s<=0||(!data[k]&&!feed?.shows[k]))return null
  const parts=rows.filter(r=>r[0]>0).sort((a,b)=>a[0]-b[0])
  const current=parts.find(r=>r[0]===s)
  if(!current||!Number.isInteger(current[2])||current[2]<1)return null
  const prefix=parts.filter(r=>r[0]<=s)
  const continuous=prefix.length===s&&prefix.every(([num,,count],i)=>num===i+1&&Number.isInteger(count)&&count>0)
  const before=continuous?prefix.slice(0,-1).reduce((sum,r)=>sum+r[2],0):0
  const total=continuous&&parts.every(([num,,count],i)=>num===i+1&&Number.isInteger(count)&&count>0)?parts.reduce((sum,r)=>sum+r[2],0):0
  if(!feed?.shows[k]&&(!continuous||before>=data[k].through))return null
  return n=>{
   if(!Number.isInteger(n)||n<1||n>current[2])return ''
   return combine(continuous?find(k,before+n):'',mapped(k,s,n,current[2],before+n,total))
  }
 }
 return {data,update,path,season,install,url,get feed(){return feed}}
})()

// Shared profile format. The original unprefixed keys always belong to Main.
const profiles=(()=>{
 const avatars=['🎬','🍿','🦊','🐼','🌙','🚀','🎧','🐉','🪐','🐈','⚡','🌊']
 const valid=id=>typeof id==='string'&&/^(main|[a-f0-9]{12})$/.test(id)
 const title=id=>/^(?:[mt][1-9]\d{0,9}|path-[a-z0-9-]{1,150})$/.test(id)
 const parse=s=>{try{return JSON.parse(s)||{}}catch{return {}}}
 const prefix=id=>id==='main'?'':'p:pf:'+id+':'
 const wire=(id,k)=>k.startsWith('p:avatar:')?k:prefix(id)+k
 function split(all,id){
  const current={},rest={},p=prefix(id)
  for(const [k,v] of Object.entries(all)){
   if(k.startsWith('p:avatar:'))current[k]=v
   else if(p?k.startsWith(p):!k.startsWith('p:pf:'))current[k.slice(p.length)]=v
   else rest[k]=v
  }
  return {current,rest}
 }
 function pack(data,id){return Object.fromEntries(Object.entries(data).map(([k,v])=>[wire(id,k),v]))}
 function clean(key,value){
  if(typeof value!=='string')return
  if(/^p:forgot:(?:all|[mt]\d+-\d+-\d+|path-[a-z0-9-]{1,150}:\d+)$/.test(key)&&/^\d{1,15}$/.test(value))return Number(value)
  if(value.length>(key.startsWith('p:avatar:')?25000:3800))return
  const v=parse(value)
  if(/^p:list:[a-f0-9]{12}$/.test(key)&&typeof v.name==='string'&&v.name.length<=60&&typeof v.deleted==='boolean'&&(v.deleted||v.name.trim()))return {name:v.name.trim(),deleted:v.deleted}
  if(/^p:member:[a-f0-9]{12}:[mt][1-9]\d{0,9}$/.test(key)&&typeof v.title==='string'&&v.title.length<=500&&typeof v.active==='boolean')return {title:v.title,active:v.active,poster:/^\/[\w.-]+$/.test(v.poster)?v.poster:'',at:Number.isSafeInteger(v.at)?v.at:0}
  if(/^p:avoid:[mt][1-9]\d{0,9}$/.test(key)&&typeof v.title==='string'&&v.title.length<=500&&typeof v.hide==='boolean')return {title:v.title,hide:v.hide}
  if(key==='p:reminders'){
   if(![0,15,60,1440].includes(v.lead)||!Array.isArray(v.muted)||v.muted.length>500||v.muted.some(x=>typeof x!=='string'||!/^(?:[mt][1-9]\d{0,8}|tt\d{5,10})$/.test(x)))return
   const quiet=v.quiet
   if(quiet&&(!Array.isArray(quiet)||quiet.length!==2||!quiet.every(n=>Number.isInteger(n)&&n>=0&&n<=23)||quiet[0]===quiet[1]))return
   return {watchlist:[0,7,14,30].includes(v.watchlist)?v.watchlist:14,lead:v.lead,quiet:quiet||null,muted:[...new Set(v.muted)]}
  }
  if(key.startsWith('p:avatar:')&&valid(key.slice(9))&&typeof v.name==='string'&&v.name.trim()&&v.name.length<=32&&avatars.includes(v.icon))return {name:v.name.trim(),icon:v.icon,color:libraryTools.colors.includes(v.color)?v.color:libraryTools.colors[0],photo:libraryTools.photo(v.photo)?v.photo:''}
  if(key.startsWith('p:journal:')&&title(key.slice(10))&&typeof v.title==='string'&&v.title.length<=500&&typeof v.note==='string'&&v.note.length<=1200&&Number.isInteger(v.rating)&&v.rating>=0&&v.rating<=10&&Number.isInteger(v.replays)&&v.replays>=0&&v.replays<=9999)
   return {title:v.title,note:v.note,rating:v.rating,replays:v.replays,at:Number.isSafeInteger(v.at)?v.at:0,seed:/^[mt]tt\d{5,10}$/.test(v.seed)?v.seed:''}
 }
 function info(state,current='main'){
  const people={main:{name:'Main',icon:avatars[0]}},journal={},dismissed={},lists={},members={}
  for(const [k,v] of Object.entries(state)){
   if(k.startsWith('p:list:')){
    const list=clean(k,v)
    if(list&&!list.deleted)lists[k.slice(7)]=list.name
   }
   if(k.startsWith('p:member:')){
    const [, ,key,id]=k.split(':'),item=clean(k,v)
    if(item?.active)(members[key]??={})[id]=item
   }
   if(k.startsWith('p:avatar:')){const person=clean(k,v);if(person)people[k.slice(9)]=person}
   if(k.startsWith('p:avoid:')&&clean(k,v)?.hide)dismissed[k.slice(8)]=clean(k,v).title
   if(k.startsWith('p:journal:')&&clean(k,v))journal[k.slice(10)]=clean(k,v)
  }
  const reminders=clean('p:reminders',state['p:reminders'])||{lead:0,quiet:null,muted:[]}
  return {people,current,journal,reminders,dismissed,lists,members}
 }
 function alerts(saved,reminders){
  const cutoff=new Date(Date.now()-172800000).toISOString().slice(0,10)
  const movies=Object.keys(saved).filter(id=>/^m[1-9]\d{0,8}$/.test(id)&&parse(saved[id]).state===1&&parse(saved[id]).release>=cutoff).sort().slice(0,500)
  const {watchlist,...release}=reminders;return {...release,movies}
 }
 // Only library records are portable. No credentials, device IDs or push subscriptions.
 function portable(data){
  const result={}
  for(const [k,v] of Object.entries(data)){
   if(/^p:catalog:[mt][1-9]\d{0,9}(?:-\d{1,4}-\d{1,5})?$/.test(k)&&typeof v==='string'&&v&&v.length<=3200){
    const x=parse(v)
    if(typeof x.title!=='string'||x.title.length>500)continue
    if(k.includes('-')?typeof x.done!=='boolean'||!Number.isSafeInteger(x.at)||!Number.isInteger(x.seconds)||x.seconds<0||x.seconds>=86400:![1,2].includes(x.state))continue
    if(x.poster&&!/^\/[\w.-]+$/.test(x.poster))delete x.poster
    if(!Array.isArray(x.genreIds)||!x.genreIds.every(Number.isInteger))delete x.genreIds
    if(!Array.isArray(x.origin)||!x.origin.every(c=>typeof c==='string'&&/^[A-Z]{2}$/.test(c)))delete x.origin
    if(k.startsWith('p:catalog:t')&&k.endsWith('-0')&&(!Array.isArray(x.ranges)||x.ranges.some(pair=>!Array.isArray(pair)||pair.length!==2||!pair.every(n=>Number.isInteger(n)&&n>0&&n<100000))))continue
    if(typeof x.im!=='string'||!/^tt\d{5,10}$/.test(x.im))delete x.im
    result[k]=JSON.stringify(x)
   }else if(/^p:(?:journal:|avoid:|forgot:|list:|member:)/.test(k)&&clean(k,v))result[k]=v
   else if(/^(?:w:[a-z0-9-]+|e:[a-z0-9-]+:\d+|s:[a-z0-9-]+:[a-z0-9-]+)$/.test(k)&&k.length<210&&v===true)result[k]=true
   else if(/^r:[a-z0-9-]{1,150}$/.test(k)&&[1,2,3,4,5].includes(v))result[k]=v
   else if(/^p:(?:(?:played|length|resume):[a-z0-9-]{1,150}:\d+|(?:activity|follow|last):[a-z0-9-]{1,150}|time:\d{4}-\d\d-\d\d:[a-z0-9-]{1,155})$/.test(k)&&Number.isSafeInteger(v)&&v>=0&&v<(/played|activity/.test(k)?8640000000000000:86401))result[k]=v
  }
  return result
 }
 return {valid,pack,split,wire,avatars,clean,info,alerts,portable}
})()


// History visibility is independent of progress. A later viewing is visible again.
const libraryTools=(()=>{
 const colors=['#c1fa65','#74ddff','#c9a2ff','#ffabcb','#ffd16d','#60efd0']
 const photo=s=>typeof s==='string'&&s.length<=24000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(s)
 function visible(rows,records){
  const since=Number(records['p:forgot:all'])||0
  return rows.filter(r=>r.date>Math.max(since,Number(records['p:forgot:'+r.key])||0)).sort((a,b)=>b.date-a.date)
 }
 function history(saved,films,read,state){
  const list=watchStats.history(saved)
  for(const f of films){
   const count=f.episodes||0
   for(let n=count;n>=(count?1:0);n--){
    const date=Number(read('played:'+f.id+':'+n))
    if(Number.isSafeInteger(date)&&date>0)list.push({date,key:'path-'+f.id+':'+n,id:'path-'+f.id,title:f.title+(n?' · E'+((f.episodeOffset||0)+n):'')})
   }
  }
  return visible(list,state)
 }
 function reset(data,id){
  const changes={}
  if(/^path-[a-z0-9-]{1,150}$/.test(id)){
   const ref=id.slice(5)
   for(const k of Object.keys(data)){
    if(k==='w:'+ref||k.startsWith('e:'+ref+':'))changes[k]=false
    const parts=k.split(':')
    if(parts[0]==='p'&&parts[2]===ref&&['activity','last','resume','played','length'].includes(parts[1]))changes[k]=0
   }
  }else if(/^[mt][1-9]\d{0,9}$/.test(id)){
   const k='p:catalog:'+id
   for(const key of Object.keys(data))if(key.startsWith(k+'-'))changes[key]=''
   if(data[k])try{
    const b=JSON.parse(data[k])
    changes[k]=JSON.stringify({...b,state:1,list:'planned',listAt:Date.now(),watchedAt:undefined})
   }catch{}
  }
  return changes
 }
 return {colors,photo,visible,history,reset}
})()

// Only public guide text is cached. Watch state is read from the active
// profile each time an offline copy is opened.
const watchExtras=(()=>{
 const parse=s=>{try{return JSON.parse(s)||{}}catch{return {}}}
 const valid=id=>/^[mt][1-9]\d{0,8}$/.test(id)
 function reminders(saved,settings,now=Date.now()){
  const days=settings?.watchlist??14
  if(![7,14,30].includes(days))return []
  const day=86400000,today=new Date(now).toISOString().slice(0,10)
  const progress=watchProgress.summaries(watchProgress.parse(saved)),rows=[]
  for(const [id,text] of Object.entries(saved)){
   if(!valid(id)||settings?.muted?.includes(id))continue
   const b=parse(text),r=progress.get(id)
   if(b.state!==1||!b.title||b.list&&b.list!=='planned'||r?.count||r?.partial?.length||r?.last?.done||b.release>today)continue
   const added=b.addedAt||b.listAt
   if(!Number.isSafeInteger(added)||added<=0)continue
   const due=Math.max(added,Date.parse(b.release)||0)+days*day
   if(due>now||due<=now-30*day)continue
   rows.push({key:'watch-'+id+'-'+added,id,title:b.title,poster:b.poster,time:due,day:new Date(due).toISOString().slice(0,10),watchlist:true,name:'Still on your watchlist'})
  }
  return rows.sort((a,b)=>b.time-a.time)
 }
 function put(cache,value){
  if(typeof value!=='string'||value.length>1000000)return
  const {id,s,rows,overview}=parse(value)
  if(!valid(id)||!Number.isInteger(s)||s<0||s>9999||!Array.isArray(rows)||rows.length>5000)return
  const episodes=[]
  for(const row of rows){
   if(!Array.isArray(row)||!Number.isInteger(row[0])||row[0]<1||row[0]>99999)return
   const [n,name,date,minutes,tag]=row
   episodes.push([n,typeof name==='string'?name.slice(0,100):'',/^\d{4}-\d\d-\d\d$/.test(date)?date:'',Number.isInteger(minutes)&&minutes>0&&minutes<1440?minutes:0,['Filler','Recap'].includes(tag)?tag:''])
  }
  const key=id+':'+s
  const item={id,s,episodes,overview:typeof overview==='string'?overview.slice(0,700):'',day:new Date().toISOString().slice(0,10)}
  const next=[item,...cache.filter(v=>v.id+':'+v.s!==key)].slice(0,80)
  let size=0
  return next.filter(v=>(size+=JSON.stringify(v).length)<=650000)
 }
 function offline(id,saved,cache){
  const b=parse(saved[id])
  if(!valid(id)||!b.title||!b.state)return ''
  const info=cache.filter(v=>v.id===id),marks=watchProgress.parse(saved)
  const row=watchProgress.summaries(marks).get(id)
  const text=[b.title,libraryStatus.labels[libraryStatus.of(b,row)]]
  if(row?.count&&id[0]==='t')text.push(row.count+' episodes watched')
  if(row?.seconds)text.push('Resume at '+Math.floor(row.seconds/60)+':'+String(row.seconds%60).padStart(2,'0'))
  if(info.length)text.push('Saved on this device · '+info[0].day)
  const overview=info.find(v=>v.overview)?.overview
  if(overview)text.push('\n'+overview)
  const seasons=info.filter(v=>v.s>0&&v.episodes.length).sort((a,b)=>a.s-b.s)
  if(id[0]==='t'&&!seasons.length)text.push('\nOpen an episode guide while online to keep a copy here.')
  if(seasons.length)text.push('\nDownloaded guides only')
  for(const part of seasons){
   text.push('\nSeason '+part.s)
   for(const [n,name,date,minutes,tag] of part.episodes){
    const mark=watchProgress.get(marks,id,part.s,n)
    const status=mark?.done?'✓ ':mark?.seconds?'▶ ':''
    text.push([status+'E'+n,name,tag,minutes?minutes+' min':'',date].filter(Boolean).join(' · '))
   }
  }
  return text.join('\n')
 }
 return {put,offline,reminders}
})()
