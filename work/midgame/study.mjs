// Generate playable checkpoints through campaign commands. No campaign state edits.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {initHelm} from '../helm/helm.js'
import {assertCampaign} from '../saves/check.js'
import {order} from '../balance/style.mjs'
import {createCampaign, owned, navy, blueprint, stats, relation, isArmed, flight, garrison} from '../../src/campaign/state.js'
import {CATALOG} from '../../src/campaign/catalog.js'
import {priorityNetwork} from '../../src/campaign/networks.js'
import {candidates, voyageStatus} from '../../src/campaign/voyages.js'
import {perform} from '../../src/campaign/actions.js'
import {autoConflict} from '../../src/campaign/conflict.js'
import {endTurn, dismissReport, victoryCheck} from '../../src/campaign/turns.js'

// HUD rendering reads the OS motion preference when the module loads.
globalThis.matchMedia ??= () => ({matches:false})
const {objective} = await import('../../src/galaxy/hud.js')
const here = name=>new URL(name,import.meta.url)
mkdirSync(here('.cache/'),{recursive:true})
const files = [
  ...['actions','atlas','catalog','conflict','dispatches','networks','planning','rivals','state','turns','voyages'].map(k=>'src/campaign/'+k+'.js'),
  'src/galaxy/hud.js','src/battle/scenarios.js','work/helm/helm.js','work/helm/helm.wasm',
  'work/balance/style.mjs','work/midgame/study.mjs',
]
const build = () => {
  const hash = createHash('sha256')
  for(const f of files) hash.update(readFileSync(here('../../'+f)))
  return hash.digest('hex').slice(0,16)
}
const digest = build()
await initHelm()

const seeds = ['ASTERION','ODYSSEY','WATCH',...Array.from({length:13},(_,n)=>String(n))]
const approaches = {invest:[1,1], voyage:[2,0], push:[0,0], auto:[0,0]}
const checkpoints = {}
let takingSnapshots = true
const total = (rows,k)=>rows.reduce((n,r)=>n+Number(r[k]),0)
const prompt = s=>objective(s).match(/<b>(.*?)<\/b>/)?.[1]
const hasProject = (s,w)=>!w.project && Object.keys(CATALOG).some(k=>!blueprint(s,w,k).reason)
const pick = (key,merit,s,info)=>{
  if(!takingSnapshots && key!=='promise') return
  if(checkpoints[key] && merit<=checkpoints[key].merit) return
  const json=JSON.stringify(s)
  assertCampaign(JSON.parse(json))
  checkpoints[key]={merit,seed:s.seed,turn:s.turn,...info}
  writeFileSync(here('.cache/'+key+'.json'),json)
}

function decide(s,style,choice) {
  const status = voyageStatus(s)
  if (!status.v && s.turn>=2) return {type:'promise',choice}
  if (status.ready) {
    const targets=candidates(s)
    const target=targets.find(t=>status.route.kind==='world' ? t.id!==0 : t.type==='frigate') || targets[0]
    if(target) return {type:'appoint',target:target.id}
  }
  // A separate stress case deliberately commissions and detaches extra ships.
  const action = order(s,style==='spread'?'voyage':style)
  if (style!=='spread' || s.turn<7 || !s.factions[0].orders ||
      ['rank','research','discover','settle','diplomacy'].includes(action?.type)) return action
  const teams = navy(s)
  if (teams.length<11) {
    const yard = owned(s).find(w=>!blueprint(s,w,'scout').reason)
    if(yard) return {type:'build',key:'scout',world:yard.id}
    const large = teams.find(f=>f.ships.length>1)
    if(large) return {type:'detach',fleet:large.id,uids:[large.ships.at(-1).uid]}
  }
  return action
}

function inspect(s,style) {
  const me=s.factions[0], income=stats(s), colonies=owned(s), fleets=navy(s)
  const rivals=s.factions.slice(1).filter(o=>!o.eliminated && o.alignment)
  const leading=rivals.toSorted((a,b)=>b.alignment-a.alignment)[0]
  const activeRivals=rivals.filter(r=>stats(s,r.id).beacons>=3)
  const priority=priorityNetwork(s)
  const promptText=prompt(s)
  const active=colonies.filter(w=>hasProject(s,w)).length
  const row={
    turn:s.turn,colonies:colonies.length,fleets:fleets.length,free:active,
    routeCount:fleets.filter(f=>f.destination!==null).length,
    stuck:fleets.filter(f=>f.destination!==null && flight(s,f,f.destination).reason).length,
    tide:['High tide','The Broken Tide'].includes(promptText),prompt:promptText,
    orders:me.orders,actions:[],used:0,battles:0,lone:0,loneLost:0,
    treaties:0,riskyPeace:0,protected:false,defenses:0,continued:0,travel:0,building:0,loneDefense:0,
    align:me.alignment,beacons:income.beacons,races:rivals.length,top:leading?.alignment||0,
    wrongRival:activeRivals.some(r=>priority?.ours || !priority || r.alignment>priority.progress),
    oldPriority:!!leading && rivals[0].alignment<leading.alignment, blocked:false,
    hardPeace:false,
  }
  const contacts=s.factions.slice(1).filter(f=>!f.eliminated && relation(s,0,f.id).met)
  row.warCount=contacts.filter(f=>relation(s,0,f.id).status==='war').length
  row.war=row.warCount>0
  if(leading) {
    const contact=relation(s,0,leading.id)
    row.hardPeace=contact.truce>s.turn && contact.truce>=s.turn+5-leading.alignment
    row.protected=row.hardPeace && activeRivals.includes(leading)
    const targets=owned(s,leading.id).filter(w=>w.buildings.includes('beacon'))
    row.blocked=!targets.some(w=>fleets.some(f=>isArmed(f) && flight(s,f,w.id).course?.length))
  }
  if(s.turn>=8) {
    const info={style,prompt:promptText,colonies:row.colonies,fleets:row.fleets,ready:row.free}
    if(style==='spread') {
      pick('spread',Math.min(11,row.fleets)*10+row.routeCount+row.colonies,s,info)
      return row
    }
    pick('colonies',row.colonies*10+active,s,info)
    pick('fleet',row.fleets*10+row.routeCount,s,info)
    if(row.oldPriority) pick('races',leading.alignment-rivals[0].alignment,s,info)
    // Retain the original planning decision even after its directive changes.
    if(style==='auto' && s.seed==='12' && s.turn===19) pick('pressure',active,s,info)
    if(row.align) pick('funding',row.align,s,info)
    if(row.top) pick('deadline',row.top*5+Number(row.blocked)+Number(row.hardPeace)*2,s,info)
    if(row.top && row.hardPeace) pick('truce',row.top,s,info)
    if(contacts.length===3) pick('relations',new Set(contacts.map(o=>relation(s,0,o.id).status)).size*10+row.warCount,s,info)
    if(voyageStatus(s).complete && voyageStatus(s).lost) pick('lost',s.turn,s,info)
    if(row.beacons<3 && me.tech.includes('beacon')) pick('plan',active*2+row.beacons,s,info)
  }
  return row
}

function campaign(seed,style,[leader,choice]) {
  const s=createCampaign({seed,level:'standard',leader})
  let steps=0, entry, wave=0, lostWhen=null, opportunity=0
  const turns=[]
  while(!s.victory) {
    assert(++steps<1200)
    if (s.pending) {
      const p=s.pending, w=s.worlds[p.world]
      const lone=p.invasion && !p.defend.length && garrison(w).length===1
      const defense=p.attacker!==0
      if (defense) { wave++; entry.defenses++ }
      if (s.turn>=8 && defense && wave===1 && style!=='spread') {
        pick('intercept',Number(lone)*10+navy(s).length,s,{style,world:w.name})
      }
      const result=autoConflict(s)
      if (voyageStatus(s).lost && !lostWhen) lostWhen=s.turn
      entry.battles++
      if (lone) {
        entry.lone++
        entry.loneLost+=Number(result.captured)
        entry.loneDefense+=Number(defense)
      }
      continue
    }
    if(s.report) {
      dismissReport(s)
      continue
    }
    assert.equal(s.phase,'player')
    if (!entry || entry.turn!==s.turn) {
      entry=inspect(s,style)
      turns.push(entry)
      wave=0
      const post=voyageStatus(s)
      if(s.turn>=8 && !post.complete && ['watch','tender'].includes(post.route?.key)) {
        const key=post.route.key==='watch'?'bastion':'yard'
        const possible=owned(s).find(w=>(key!=='yard' || w.id!==0) && !blueprint(s,w,key).reason)
        if(possible) {
          opportunity++
          if(style==='invest') pick('promise',40-s.turn,s,{style,key,world:possible.id})
        }
      }
    }
    const action=decide(s,style,choice)
    if (!action) {
      entry.passed=true
      entry.unused=s.factions[0].orders
      entry.lastPrompt=prompt(s)
      if(s.turn>=8 && style!=='spread' && !entry.actions.length && entry.free) {
        pick('pass',entry.free+entry.top,s,{style,prompt:entry.lastPrompt,ready:entry.free})
      }
      assert(endTurn(s))
      continue
    }
    const before=s.factions[0].orders
    if(action.type==='jump') {
      entry.travel++
      if(navy(s).find(f=>f.id===action.fleet)?.destination===action.world) entry.continued++
    }
    if(action.type==='build') entry.building++
    if(action.option==='peace') {
      entry.treaties++
      const other=s.factions[action.other]
      if(other.alignment && stats(s,other.id).beacons>=3) {
        entry.riskyPeace++
        if(style==='invest' && seed==='5' && s.turn===18) pick('peace',1,s,{style,other:other.id})
      }
    }
    const result=perform(s,action)
    assert(result.ok,JSON.stringify({action,result,style,seed,turn:s.turn}))
    entry.actions.push(action.type)
    entry.used+=before-s.factions[0].orders
    if(!s.pending) victoryCheck(s)
  }
  const status=voyageStatus(s)
  if (status.complete && status.lost && style!=='spread') pick('epilogue',s.turn,s,{style,post:status.route.post,recipient:status.name})
  return {seed,style,...s.victory,voyage:s.admiral.voyage?.completed||null,lost:status.lost,lostWhen,opportunity,
    ranks:turns.flatMap(t=>t.actions.filter(k=>k==='rank').map(()=>t.turn)),turns}
}

function describe(rows) {
  const steps=rows.flatMap(s=>s.turns).filter(t=>t.turn>=8)
  const turnsWith=predicate=>steps.filter(predicate).length
  const race=steps.filter(t=>t.top>0)
  const byReason={}
  for (const {reason} of rows) byReason[reason]=(byReason[reason]||0)+1
  return {
    games:rows.length,wins:rows.filter(x=>!x.winner).length,byReason,
    firstSevenVoyages:rows.filter(x=>x.voyage && x.voyage<8).length,
    completed:rows.filter(x=>x.voyage).length,lost:rows.filter(x=>x.lost).length,
    maxRankByTen:rows.filter(x=>x.ranks[2]<=10).length,
    midgame:steps.length,used:total(steps,'used'),orders:total(steps,'orders'),noActions:turnsWith(t=>!t.actions.length),
    noActionsFreeBuild:turnsWith(t=>!t.actions.length&&t.free),quiet:turnsWith(t=>!t.actions.length&&!t.battles),
    queued:turnsWith(t=>t.routeCount),stuck:turnsWith(t=>t.stuck),
    travel:total(steps,'travel'),continued:total(steps,'continued'),building:total(steps,'building'),
    fiveColonies:turnsWith(t=>t.colonies>=5),fiveFreeSites:turnsWith(t=>t.free>=5),
    gatePrompts:turnsWith(t=>t.tide),gateDuringWar:turnsWith(t=>t.tide&&t.war),
    gateWithIdleBuild:turnsWith(t=>t.tide&&t.free),gateWithQueuedRoute:turnsWith(t=>t.tide&&t.routeCount),
    duringWar:turnsWith(t=>t.war),battles:total(steps,'battles'),lone:total(steps,'lone'),loneLost:total(steps,'loneLost'),
    multiple:turnsWith(t=>t.battles>1),peak:Math.max(...steps.map(t=>t.battles)),
    defenses:total(steps,'defenses'),loneDefense:total(steps,'loneDefense'),sameEndTurn:turnsWith(t=>t.defenses>1),
    rival:race.length,blocked:total(race,'blocked'),truce:total(race,'hardPeace'),protected:total(race,'protected'),
    treaties:total(steps,'treaties'),riskyPeace:total(steps,'riskyPeace'),
    doubleRace:turnsWith(t=>t.races>1),lowerFirst:turnsWith(t=>t.oldPriority),missedActive:turnsWith(t=>t.wrongRival),
    maxFleets:Math.max(...steps.map(t=>t.fleets)),maxColonies:Math.max(...steps.map(t=>t.colonies)),
  }
}

const runs=[]
for(const [style,hero] of Object.entries(approaches)) {
  for(const seed of seeds) runs.push(campaign(seed,style,hero))
}
for(const seed of seeds.slice(0,3)) campaign(seed,'spread',[2,0])
const summary=Object.fromEntries(Object.keys(approaches).map(k=>[k,describe(runs.filter(r=>r.style===k))]))
summary.all=describe(runs)
takingSnapshots=false
const alternate=Object.entries(approaches).flatMap(([style,[leader,choice]])=>
  seeds.map(seed=>campaign(seed,style,[leader,1-choice])))
const appointments=[runs,alternate].map(set=>Object.fromEntries(Object.keys(approaches).map(style=>{
  const games=set.filter(g=>g.style===style)
  return [style,{completed:games.filter(g=>g.voyage).map(g=>g.voyage),lost:total(games,'lost'),
    lostBeforeEnd:games.filter(g=>g.lostWhen && g.lostWhen<g.turn).length,
    chances:total(games,'opportunity'),gamesWithChances:games.filter(g=>g.opportunity).length}]
})))
const report={digest,stable:digest===build(),seeds,summary,checkpoints,appointments}
writeFileSync(here('.cache/turns.json'),JSON.stringify(runs))
writeFileSync(here('.cache/current.json'),JSON.stringify(report,null,2)+'\n')
console.log(JSON.stringify({stable:report.stable,all:summary.all,appointments}))
