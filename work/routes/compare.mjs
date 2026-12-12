// Compare route rules in disposable copies. No source files are changed.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {dirname} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=new URL('../../',import.meta.url), cache=new URL('.cache/',import.meta.url)
const local=(part,base=cache)=>new URL(part,base)
const sources=[
  ...['actions','atlas','catalog','conflict','rivals','state','turns','voyages','networks'].map(k=>'src/campaign/'+k+'.js'),
  'src/battle/scenarios.js','src/battle/recording.js','work/helm/helm.js','work/helm/helm.wasm','work/balance/style.mjs',
]
function copy(file,filename) {
  mkdirSync(dirname(fileURLToPath(filename)),{recursive:true})
  writeFileSync(filename,file)
}

// The original state module permits known Warden watches as intermediate
// points outside sensor range. All variants keep attacks on a watch legal.
const shipped=process.argv.includes('--shipped')
const own=process.argv.includes('--snapshot') ? local('original/') : root
const sourceAt=name=>shipped || own!==root
  ? readFileSync(local(name,own))
  : execFileSync('git',['show','a5dfec2:'+name],{cwd:root})
const controls={baseline:'',human:'if (id === PLAYER && w.vault) return false;',
  rivals:'if (id !== PLAYER && w.vault) return false;',shared:'if (w.vault) return false;',
  remember:`if (w.vault) return false;
    if (to === f.destination && f.recent?.turn === s.turn && f.recent.avoid.includes(n) && !sensor(s,n,id)) return false;`,
  noReturn:`if (w.vault) return false;
    if (to === f.destination && f.recent?.turn === s.turn && f.recent.from === n) return false;`}
controls.hold=controls.shared
controls.holdMemory=controls.remember
controls.stay=controls.shared
const source=Object.fromEntries(sources.map(name=>[name,sourceAt(name)]))
const digest=createHash('sha256')
for(const file of Object.values(source)) digest.update(file)
function isolated(name) {
  const folder=local('compare/'+name+'/')
  for(const [path,bytes] of Object.entries(source)) {
    let file=bytes
    if(!shipped && path==='src/campaign/state.js') {
      const test='return !sensor(s,n,id) || !dangerous(s,id,w);'
      const original=bytes.toString()
      assert(original.includes(test) && !original.includes('if (w.vault) return false;'),'Review the current route rule first')
      file=original.replace(test,controls[name]+'\n    '+test)
    }
    if(path==='src/campaign/actions.js') {
      const before='const { next,cost } = preview;'
      const after='const fight = startConflict(s,fleet,location.id);'
      const original=bytes.toString()
      assert(original.includes(before) && original.includes(after))
      file='let watch; export function observe(fn) { watch = fn; }\n'+original
        .replace(before,before+'\n      const afterJump = watch(s,fleet,action,preview);')
        .replace(after,after+'\n      if (!fight) afterJump();')
      if(name==='remember' || name==='holdMemory') {
        file="import {sensor, dangerous} from './state.js';\n"+file.replace(before,before+`
      const prior = fleet.destination === action.world && fleet.recent?.turn === s.turn ? fleet.recent.avoid : [];
      const avoid = c.known.filter(n => sensor(s,n,id) ? dangerous(s,id,s.worlds[n]) : prior.includes(n));
      fleet.recent = next === action.world ? null : { turn:s.turn, avoid };`)
      } else if(name==='noReturn') {
        file=file.replace(before,before+`
      fleet.recent = next === action.world ? null : { turn:s.turn, from:fleet.at };`)
      }
    }
    if(path==='src/campaign/rivals.js' && ['hold','holdMemory','stay'].includes(name)) {
      const here='const holding = here.owner === id && border(here);'
      const push='goals.push({ n,weight:'
      const pick='if (pick && pick.weight > 0)'
      file=bytes.toString()
      assert(file.includes(here) && file.includes(push) && file.includes(pick))
      file=file.replace(here,here+`
    const rest = holding && at(s,team.at).filter(o=>o !== team && o.owner === id && isArmed(o)).reduce((n,o)=>n+power(o),0);
    const duty = holding && rest < holding ? (here.home >= 0 || here.buildings.includes('beacon') ? 149 : 129) : 0;`)
      if(name==='stay') file=file.replace(pick,'if (pick && pick.weight > duty)')
      else file=file.replace(push,'if (guard && merit <= duty) continue;\n      '+push)
    }
    copy(file,local(path,folder))
  }
  return path=>import(local(path,folder))
}

const seeds=JSON.parse(readFileSync(local('work/midgame/followup.json',root))).seeds
const policies={invest:[1,1],voyage:[2,0],push:[0,0],auto:[0,0]}
const examples={}
const plus=(stats,k,n=1)=>stats[k]=(stats[k]||0)+n
async function play(name) {
  const mod=isolated(name)
  const {initHelm}=await mod('work/helm/helm.js')
  await initHelm()
  const {createCampaign,flight,sensor,dangerous,known,at,isArmed}=await mod('src/campaign/state.js')
  const {candidates,voyageStatus}=await mod('src/campaign/voyages.js')
  const {observe,perform}=await mod('src/campaign/actions.js')
  const {autoConflict}=await mod('src/campaign/conflict.js')
  const {endTurn,dismissReport,victoryCheck}=await mod('src/campaign/turns.js')
  const {order}=await mod('work/balance/style.mjs')
  const totals={scripted:{},auto:{},rivals:{}}, outcome={}, games=[]
  let style,previous,pairs,stamp=0
  observe((s,f,a,p)=>{
    const side=f.owner ? 'rivals' : style==='auto' ? 'auto' : 'scripted'
    const stats=totals[side]
    const id=f.owner, from=f.at, prior=previous[f.id], goal=a.world
    const interior=p.course.slice(0,-1)
    const watch=interior.some(n=>s.worlds[n].vault)
    const eyes=new Set(s.factions[id].known.filter(n=>sensor(s,n,id) && dangerous(s,id,s.worlds[n])))
    const z=++stamp
    plus(stats,'jumps')
    if(s.turn>=8) plus(stats,'midgame')
    if(goal===f.destination) {
      plus(stats,'continued')
      if(s.turn>=8) plus(stats,'midgameContinued')
    }
    if(watch) plus(stats,'viaWatch')
    if(s.worlds[p.next].vault && p.next===goal) plus(stats,'watchAttacks')
    const reversal=prior && prior.from===p.next && prior.next===from && prior.turn===s.turn
    const repeat=reversal && prior.goal===goal && f.destination===goal
    if(reversal) plus(stats,repeat?'reverse':'retarget')
    if(repeat && z===prior.stamp+1) plus(stats,'immediate')
    if(repeat && prior.warning) plus(stats,'predicted')
    if(reversal && !repeat) {
      plus(stats,prior.fought?'afterCombat':f.destination==null?'afterArrival':'newOrder')
      if(prior.reversal) plus(stats,'triple')
      if(f.destination==null && !prior.fought && !p.threat && goal===p.next) {
        plus(stats,'thereAndBack')
        if(prior.stamp+1===stamp) plus(stats,'pairDirect')
        if(!prior.surveyed) plus(stats,'pairSurvey')
        if(isArmed(f)) plus(stats,'pairArmed')
        const guard=s.worlds[from].owner===id && s.worlds[goal].owner===id
        if(guard) plus(stats,'pairGuard')
        const pair=[from,goal].sort().join('/')
        if(pairs[f.id]?.pair===pair && pairs[f.id].turn===s.turn-1) plus(stats,'samePairAgain')
        pairs[f.id]={pair,turn:s.turn}
        const key=name+'-'+side+'-pair'
        if(!examples[key] && prior.surveyed && prior.stamp+1===stamp) {
          const describe=n=>({name:s.worlds[n].name,owner:s.worlds[n].owner,
            builds:s.worlds[n].buildings,ships:at(s,n).map(o=>[o.name,o.id,o.owner])})
          examples[key]={style,seed:s.seed,turn:s.turn,owner:id,fleet:f.id,name:f.name,at:describe(from),return:describe(goal)}
          writeFileSync(local(key+'.json'),JSON.stringify(s))
        }
      }
    }
    const record=previous[f.id]={turn:s.turn,from,next:p.next,goal,stamp:z,reversal,fought:true,
      surveyed:s.factions[id].surveyed.includes(p.next)}
    return ()=>{
      record.fought=false
      if(f.destination==null) return
      const next=flight(s,f,goal)
      if(next.next!==from) return
      const path=next.course.slice(0,-1)
      const hidden=path.filter(n=>eyes.has(n) && !sensor(s,n,id))
      const revealed=interior.filter(n=>!eyes.has(n) && sensor(s,n,id) && dangerous(s,id,s.worlds[n]))
      const reason=watch || path.some(n=>s.worlds[n].vault)?'Warden':hidden.length?'lostSight':revealed.length?'sawThreat':'newRoute'
      record.warning=reason
      plus(stats,'pointsBack')
      plus(stats,'back · '+reason)
      if(next.reason) plus(stats,'deferred')
      if(!next.reason && f.moves>0 && s.factions[id].orders>0) plus(stats,'canReverseNow')
      if(repeat && prior.warning && !next.threat) {
        plus(stats,'loops')
        const key=name+'-'+side
        if(!examples[key]) {
          const world=n=>s.worlds[n].name
          examples[key]={style,seed:s.seed,turn:s.turn,owner:id,fleet:f.id,name:f.name,
            at:world(f.at),first:world(from),goal:world(goal),route:next.course.map(world),
            previous:prior.warning,now:reason,hidden:hidden.filter(n=>known(s,n,id)).map(world),revealed:revealed.map(world)}
          writeFileSync(local(key+'.json'),JSON.stringify(s))
        }
      }
    }
  })
  for(const [policy,[leader,choice]] of Object.entries(policies)) {
    style=policy
    for(const seed of seeds) {
      previous={}; pairs={}
      const s=createCampaign({seed,level:'standard',leader})
      let n=0
      while(!s.victory) {
        assert(++n<1200)
        if(s.pending) { plus(outcome,'battles'); autoConflict(s); continue }
        if(s.report) { dismissReport(s); continue }
        const status=voyageStatus(s)
        let action
        if(!status.v && s.turn>=2) action={type:'promise',choice}
        else if(status.ready) {
          const options=candidates(s)
          const target=options.find(t=>status.route.kind==='world'?t.id!==0:t.type==='frigate') || options[0]
          if(target) action={type:'appoint',target:target.id}
        }
        action ??=order(s,style)
        if(action) {
          assert(perform(s,action).ok)
          if(!s.pending) victoryCheck(s)
        } else assert(endTurn(s))
      }
      games.push({seed,style,...s.victory})
      plus(outcome,'games')
      plus(outcome,'turns',s.turn)
      plus(outcome,'winner '+s.victory.winner)
      plus(outcome,'end · '+s.victory.reason)
    }
  }
  console.log(name,JSON.stringify({totals,outcome}))
  return {totals,outcome,games}
}
const result={build:digest.digest('hex').slice(0,16),examples,runs:{}}
for(const name of (shipped?['shipped']:Object.keys(controls))) {
  const {totals,outcome,games}=await play(name)
  const file='compare/'+name+'/games.json'
  writeFileSync(local(file),JSON.stringify(games))
  const base=shipped?games:JSON.parse(readFileSync(local('compare/baseline/games.json')))
  const changed=games.filter((g,i)=>g.winner!==base[i].winner).length
  result.runs[name]={totals,outcome,changed}
  writeFileSync(local(shipped?'shipped-detail.json':'variants.json'),JSON.stringify(result,null,2)+'\n')
}

// Keep a compact summary alongside the detailed local trace.
const compact={build:result.build,runs:{}}
for(const [name,{totals,outcome,changed}] of Object.entries(result.runs)) {
  const row=shipped ? {outcome} : {outcome,changed}
  for(const [side,t] of Object.entries(totals)) {
    const fields=['jumps','viaWatch','watchAttacks','pointsBack','reverse','loops','pairGuard','samePairAgain']
    row[side]=Object.fromEntries(fields.map(k=>[k,t[k]||0]))
  }
  compact.runs[name]=row
}
writeFileSync(local(shipped?'shipped.json':'routing.json'),JSON.stringify(compact,null,2)+'\n')
