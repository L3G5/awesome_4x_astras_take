export const styles={auto:0,push:0,invest:1,voyage:2,guard:1,quiet:2,march:0,adaptive:0}

// Make a civilian victory attempt with the same agenda but budget some early
// orders for fortifications. One rule at a time changes, no campaign edits.
export function decide(api,s,style,baseline) {
  if (style==='auto') return baseline.order(s,'auto')
  if (style==='adaptive') return api.order(s,'auto')
  if (style==='march') return march(api,s)
  if (style==='quiet') return api.order(s,'invest',id=>api.relation(s,0,id).trust>=15)
  if (style!=='guard') return api.order(s,style)
  const p=s.factions[0], regular=api.order(s,'invest')
  if (regular?.type==='research' && regular.key==='beacon' && !p.tech.includes('shield')) {
    return {type:'research',key:'shield'}
  }
  if (p.orders && p.tech.includes('shield') && !['discover','rank','research','settle','diplomacy'].includes(regular?.type)) {
    for(const w of api.owned(s).sort((a,b)=>Number(a.home>=0)-Number(b.home>=0))) {
      if (w.project || w.buildings.includes('bastion')) continue
      const replace=w.buildings.length>=api.slots(s,w)?w.buildings.find(k=>['market','mine','lab'].includes(k)):null
      if (!api.blueprint(s,w,'bastion',0,replace).reason)
        return {type:'build',world:w.id,key:'bastion',replace}
    }
  }
  return regular
}

// Pursue dominion after building two nearby colonies. Keep early trade with
// the Choir, fortify capitals, and launch a formed fleet rather than sending
// each reinforcement separately. All route and build legality comes from the API.
function march(api,s) {
  const {order,owned,navy,isArmed,at,sensor,relation,flight,tradeReason,power,blueprint,health}=api
  const p=s.factions[0], worlds=owned(s), teams=navy(s)
  const original=order(s,'push')
  if (['rank','research','discover','settle'].includes(original?.type)) return original
  if (!p.orders) return
  const hasArk=t=>t.ships.some(u=>u.type==='colony')
  if (original?.type==='jump' && (s.turn===1 || hasArk(api.fleetOf(s,original.fleet)))) return original
  const queue=(key,allow=()=>true)=>{
    for (const w of worlds.filter(w=>!w.project && allow(w))) {
      const replace=key==='bastion' && w.buildings.length>=api.slots(s,w)?w.buildings.find(b=>b==='mine'||b==='market'):null
      if(!blueprint(s,w,key,0,replace).reason) return {type:'build',world:w.id,key,replace}
    }
  }
  if(worlds.length<3 && !teams.some(hasArk) && !worlds.some(w=>w.project?.key==='colony') && queue('colony')) return queue('colony')
  const active=s.factions.slice(1).filter(f=>!f.eliminated&&relation(s,0,f.id).met)
  const wars=active.filter(f=>relation(s,0,f.id).status==='war')
  const propose=(other,option)=>!tradeReason(s,0,other,option) && {type:'diplomacy',other,option}
  const third=active.find(f=>f.id===3)
  if (third && s.turn<10 && relation(s,0,3).status==='peace' && p.credits>=35) {
    const trade=propose(3,'trade') || propose(3,'aid')
    if(trade)return trade
  }
  const armed=teams.filter(isArmed).sort((a,b)=>power(b)-power(a))
  for (const f of armed) {
    const ally=armed.find(g=>g!==f && f.at===g.at && f.ships.length+g.ships.length<=12)
    if(ally)return {type:'merge',fleet:f.id,other:ally.id}
    const here=s.worlds[f.at]
    if(here.owner===0 && f.ships.some(u=>health(u)<.48) && p.ore>=15)return {type:'repair',fleet:f.id}
    if(!f.moves || power(f)<(here.home===0?51:30)) continue
    const choices=[]
    for(const n of p.known) {
      const w=s.worlds[n]
      if(w.owner<1)continue
      const r=relation(s,0,w.owner)
      if(wars.length && r.status!=='war')continue
      if (r.status==='trade' && active.some(t=>relation(s,0,t.id).status!=='trade'))continue
      const step=flight(s,f,n)
      if (!step.course?.length || (step.reason && step.reason!=='Closed border'))continue
      const guards=api.garrison(w).reduce((v,k)=>v+api.SHIPS[k].power,0)
      const observed=sensor(s,n) ? at(s,n).filter(o=>o.owner===w.owner).reduce((v,t)=>v+power(t),0) : 0
      if(power(f)<(guards+observed)*.93)continue
      const value=(w.home>=0?80:0)+(w.buildings.includes('beacon')?35:0)-17*step.course.length-observed*.36
      choices.push({w,r,value,step})
    }
    const g=choices.sort((a,b)=>b.value-a.value)[0]
    if(g) {
      if (g.r.status==='trade') return propose(g.w.owner,'endTrade')
      if (g.step.reason==='Closed border') {
        const war=propose(g.w.owner,'war')
        if (war) return war
      } else return {type:'jump',fleet:f.id,world:g.w.id}
    }
  }
  const capital=w=>w.home===0
  if (s.turn<=6 && queue('lab')) return queue('lab')
  if (queue('bastion',capital)) return queue('bastion',capital)
  if (s.turn<=6 && queue('mine')) return queue('mine')
  if (api.stats(s).credits<12 && queue('market')) return queue('market')
  if (queue('cruiser') || queue('frigate'))return queue('cruiser') || queue('frigate')
  if (s.turn>7 && queue('bastion',w=>w.home>=0)) return queue('bastion',w=>w.home>=0)
  for (const f of teams.filter(f=>!isArmed(f)&&!hasArk(f)&&f.moves)) {
    const list=p.known.filter(n=>!p.surveyed.includes(n)).map(n=>({n,go:flight(s,f,n)}))
      .filter(c=>!c.go.reason&&!c.go.threat).sort((a,b)=>a.go.course.length-b.go.course.length)
    if(list[0])return {type:'jump',fleet:f.id,world:list[0].n}
  }
}
