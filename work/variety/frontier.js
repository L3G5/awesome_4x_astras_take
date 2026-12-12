// A candidate rule. A lane changes geography for everyone, including a
// trading partner that later declares war. No change to fleet movement.
import { PLAYER, FACTIONS } from '../../src/campaign/catalog.js'
import { pathsFrom, tideOpen } from '../../src/campaign/atlas.js'
import { chart, log, relation, surveyed } from '../../src/campaign/state.js'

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
      s.turn<11 || !tideOpen(s) || s.worlds.some(w=>w.heritage?.link!=null)) return []
  const sites=s.worlds.filter(w=>w.heritage && surveyed(s,w.id) &&
      (w.owner===-1 || w.owner===w.heritage.id))
  const pairs=[]
  for(const a of sites.filter(w=>w.heritage.id===PLAYER)) {
    const adjacent=pathsFrom(s,a.id)
    for(const b of sites) {
      const other=b.heritage.id
      if(other===PLAYER || s.factions[other].eliminated || adjacent.includes(b.id)) continue
      const r=relation(s,PLAYER,other)
      if(!r.met || r.status==='war' || (r.status!=='trade' && (a.owner!==-1 || b.owner!==-1))) continue
      if(!pathsFrom(s,b.id).some(n=>adjacent.includes(n)) || !clear(s,a,b)) continue
      pairs.push({from:a.id,to:b.id,other})
    }
  }
  return pairs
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
  const message='Concord and '+FACTIONS[match.other].short+' opened '+a.name+'–'+b.name+' to all fleets.'
  log(s,message,'event',from)
  return {ok:true,message}
}
