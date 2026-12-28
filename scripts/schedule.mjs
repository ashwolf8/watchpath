// Upcoming regular episodes adapted from TVmaze, CC BY-SA 4.0.
// Never infer a time from airstamp alone. Undated airtimes may default to noon.
export function packSchedule(episodes,now=Date.now()){
 const rows=[],shows={},seen=new Set()
 for(const e of episodes){
  const show=e._embedded?.show, ext=show?.externals
  if(!Number.isSafeInteger(show?.id)||!ext||e.type!=='regular'||!(e.season>0&&e.number>0))continue
  const im=/^tt[0-9]{5,10}$/.test(ext.imdb)?ext.imdb:null
  const tvdb=Number.isSafeInteger(ext.thetvdb)&&ext.thetvdb>0?ext.thetvdb:null
  if(!im&&!tvdb)continue
  const day=e.airdate,key=[show.id,e.season,e.number].join('-')
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||seen.has(key))continue
  const time=/^\d{2}:\d{2}$/.test(e.airtime)&&/([+-]\d\d:\d\d|Z)$/.test(e.airstamp)?Date.parse(e.airstamp):null
  if(Date.parse(day)<now-2*86400000)continue
  seen.add(key)
  shows[show.id]??={im,tvdb,title:show.name,poster:show.image?.medium}
  rows.push([show.id,e.season,e.number,e.name,day,time||null])
 }
 return {checked:now,source:'https://www.tvmaze.com/api',license:'https://creativecommons.org/licenses/by-sa/4.0/',shows,rows}
}
