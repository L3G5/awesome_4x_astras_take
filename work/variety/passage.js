// A candidate rule. A lane changes geography for everyone, including a
// trading partner that later declares war. No change to fleet movement.
import { PLAYER, FACTIONS } from '../../src/campaign/catalog.js'
import { path, tideOpen } from '../../src/campaign/atlas.js'
import { chart, known, log, relation, surveyed } from '../../src/campaign/state.js'

// Keep a straight lane off star markers. Coordinates of faint stars are
// visible, but ownership, fleets and discoveries in the fog stay private.
function clear(s,a,b) {
  const x=b.x-a.x,y=b.y-a.y
  return s.worlds.every(w=>{
    if(w===a || w===b) return true
    const t=((w.x-a.x)*x+(w.y-a.y)*y)/(x*x+y*y)
    return t<=0 || t>=1 || Math.hypot(w.x-a.x-t*x,w.y-a.y-t*y)>=50
  })
}

export function offers(s) {
  if(s.phase!=='player' || s.acting!==PLAYER || s.pending || s.report || s.victory ||
      s.factions[PLAYER].eliminated || s.turn<11 || !tideOpen(s) ||
      s.worlds.some(w=>w.heritage?.link!=null)) return []
  const pairs=[]
  const yards=s.worlds.filter(w=>w.owner===PLAYER && w.buildings.includes('yard'))
  for(const a of s.worlds) {
    if(!a.heritage || !surveyed(s,a.id)) continue
    const other=a.heritage.id
    if(a.owner!==-1 && a.owner!==PLAYER && a.owner!==other) continue
    const r=relation(s,PLAYER,other)
    if(other!==PLAYER && (s.factions[other].eliminated || !r.met || r.status!=='trade')) continue
    for(const b of yards) {
      if(a===b || !clear(s,a,b)) continue
      if(pairs.some(p=>p.from===b.id && p.to===a.id)) continue
      // Physical distance over charted stars at high tide, ignoring borders.
      const course=path(s,a.id,b.id,PLAYER,n=>known(s,n))
      if(!course || course.length<3) continue
      pairs.push({from:a.id,to:b.id,other,distance:course.length})
    }
  }
  return pairs.sort((a,b)=>b.distance-a.distance)
}

export function passage(s,from,to) {
  if(!s.factions[PLAYER].orders) return {ok:false,message:'No orders left'}
  const match=offers(s).find(p=>p.from===from && p.to===to)
  if(!match) return {ok:false,message:'No joint survey available'}
  const a=s.worlds[from], b=s.worlds[to]
  s.factions[PLAYER].orders--
  s.lanes.push([from,to])
  a.heritage.link=to
  // Apply the normal survey rule to already visited endpoints.
  for(const f of s.factions) {
    if(f.eliminated) continue
    if(surveyed(s,from,f.id)) chart(s,to,f.id)
    if(surveyed(s,to,f.id)) chart(s,from,f.id)
  }
  const sponsor=match.other ? 'Concord and '+FACTIONS[match.other].short : 'Concord'
  const message=sponsor+' opened '+a.name+'–'+b.name+' to all fleets.'
  log(s,message,'event',from)
  return {ok:true,message}
}
