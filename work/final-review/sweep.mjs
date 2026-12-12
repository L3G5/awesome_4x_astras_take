// Isolated paired campaigns. All generated files, including browser saves, stay local.
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {assertCampaign} from '../saves/check.js'
const local=path=>new URL('.cache/'+path,import.meta.url)
const root=path=>new URL('../../'+path,import.meta.url)
const files=[...readdirSync(root('src/campaign/')).filter(k=>k.endsWith('.js')).map(k=>'src/campaign/'+k),
  'src/battle/scenarios.js','src/battle/recording.js','work/helm/helm.wasm','work/helm/helm.js','work/balance/style.mjs']
const sources=Object.fromEntries(files.map(k=>[k,readFileSync(root(k))]))
const digest=files=>{
  const hash=createHash('sha256')
  Object.values(files).forEach(data=>hash.update(data))
  return hash.digest('hex').slice(0,16)
}
const seedList=JSON.parse(readFileSync(root('work/midgame/followup.json'))).seeds
const policies={invest:[1,1],voyage:[2,0],push:[0,0],auto:[0,0]}
const where={}
function save(name,s,style) {
  if(where[name]) return
  const data=JSON.stringify(s)
  assertCampaign(JSON.parse(data))
  writeFileSync(local(name+'.json'),data)
  where[name]={style,seed:s.seed,turn:s.turn}
}
function isolate(threshold) {
  const folder=local('variant/'+threshold+'/')
  for(const [path,bytes] of Object.entries(sources)) {
    const dest=new URL(path,folder)
    mkdirSync(dirname(fileURLToPath(dest)),{recursive:true})
    let contents=bytes
    if(path==='src/campaign/catalog.js') {
      assert(bytes.toString().includes("xp:28, title:'High command'"))
      contents=bytes.toString().replace("xp:28, title:'High command'","xp:"+threshold+", title:'High command'")
    }
    writeFileSync(dest,contents)
  }
  return path=>import(new URL(path,folder))
}
const total=(rows,fn)=>rows.reduce((n,r)=>n+Number(fn(r)),0)
const median=values=>{
  values=values.filter(x=>x!=null).sort((a,b)=>a-b)
  if(!values.length) return null
  const i=values.length/2
  return (values[Math.floor(i)]+values[Math.ceil(i)-1])/2
}
function describe(rows,baseline) {
  const aligned=rows.filter(r=>r.first)
  const winners=rows.filter(r=>r.winner===0)
  const by=fn=>rows.filter(fn).length
  return {
    n:rows.length,wins:winners.length,changedWinner:by(r=>baseline?.length && baseline.some(b=>b.style===r.style&&b.seed===r.seed&&b.winner!==r.winner)),
    medianEnd:median(rows.map(r=>r.end)),minEnd:Math.min(...rows.map(r=>r.end)),maxEnd:Math.max(...rows.map(r=>r.end)),
    alignment:by(r=>r.reason==='Alignment'),dominion:by(r=>r.reason==='Dominion'),legacy:by(r=>r.reason==='Legacy'),
    voyageByT5:by(r=>r.voyage && r.voyage<=5),promo:by(r=>r.promo),promoByT10:by(r=>r.promo && r.promo<=10),
    medianPromo:median(rows.map(r=>r.promo)),promo4TurnsLeft:by(r=>r.promo && r.end-r.promo>=4),
    lastSignalByT10:by(r=>r.signal && r.signal<=10),signals:total(rows,r=>r.signals),
    lastNarrativeByT10:by(r=>r.latest<=10),longQuiet:by(r=>r.end-r.latest>=10),
    medianGap:median(rows.map(r=>r.end-r.latest)),lastBattleStale:by(r=>r.battles && r.end-r.lastBattle>=5),
    noBattle:by(r=>!r.battles),battles:total(rows,r=>r.battles),noBattleOrStaleAlign:by(r=>r.reason==='Alignment' && (!r.battles || r.end-r.lastBattle>=5)),
    ties:by(r=>r.tie),winnerBelowTop:by(r=>r.winner!==r.top && r.reason!=='Concord defeated'),
    closeLoss:by(r=>r.winner && r.reason==='Alignment' && r.ourProgress>=4),
    firstAlignment:aligned.length,winsAfter:total(aligned,r=>r.winner===0),idleWins:total(aligned,r=>r.idle?.winner===0),
    sameIdle:total(aligned,r=>r.idle?.winner===r.winner && r.idle?.turn===r.end),
    fightsIdle:total(aligned,r=>r.idle?.battles>0),flippedIdle:total(aligned,r=>r.idle?.winner!==r.winner),
  }
}
async function play(threshold,swap=false) {
  const mod=isolate(threshold)
  await (await mod('work/helm/helm.js')).initHelm()
  const {createCampaign,stats}=await mod('src/campaign/state.js')
  const {pathsFrom}=await mod('src/campaign/atlas.js')
  const {perform}=await mod('src/campaign/actions.js')
  const {voyageStatus,candidates}=await mod('src/campaign/voyages.js')
  const {order}=await mod('work/balance/style.mjs')
  const {victoryCheck,endTurn,dismissReport,standings}=await mod('src/campaign/turns.js')
  const {autoConflict}=await mod('src/campaign/conflict.js')
  function idle(s) {
    let battles=0, n=0
    while(!s.victory) {
      assert(++n<800)
      if(s.pending) { autoConflict(s); battles++ }
      else if(s.report) dismissReport(s)
      else assert(endTurn(s))
    }
    return {...s.victory,battles}
  }
  const rows=[]
  for(const [style,[leader,choice]] of Object.entries(policies)) for(const seed of seedList) {
    const s=createCampaign({seed,leader,level:'standard'})
    const prospects=s.worlds.slice(1,3).sort((a,b)=>b.ore-a.ore)
    const lanes=prospects.map(w=>pathsFrom(s,w.id).filter(n=>n!==0 && n!==3).length)
    const r={style,seed,battles:0,signals:0,latest:0,open:[],lanes}
    let steps=0,first,start
    while(!s.victory) {
      assert(++steps<1400)
      if(s.pending) { autoConflict(s); r.battles++; r.lastBattle=s.turn; continue }
      if(s.report) { dismissReport(s); continue }
      if(!start || start.turn!==s.turn) {
        start=JSON.parse(JSON.stringify(s))
        if(!r.first && s.factions[0].alignment>0) {
          first=start
          r.first=s.turn
          r.balance=s.factions[0].credits
          r.idle=idle(structuredClone(first))
        }
      }
      const v=voyageStatus(s)
      let a
      if(!v.v && s.turn>=2) a={type:'promise',choice}
      else if(v.ready) {
        const options=candidates(s)
        const target=options.find(t=>v.route.kind==='world'?t.id!==0:t.type==='frigate') || options[0]
        if(target) a={type:'appoint',target:target.id}
      }
      a??=order(s,style)
      if(!a) { assert(endTurn(s)); continue }
      if(swap && s.turn===1 && a.fleet===2) {
        // Keep charter and opening research fixed. The next regular decision
        // uses the policy's new situation after founding the other colony.
        if(a.type==='jump') {
          assert([1,2].includes(a.world))
          a.world=3-a.world
        } else if(a.type==='settle') {
          a.charter=original.find(b=>b.seed===seed && b.style===style).open.find(x=>x[0]==='settle')[4]
        }
      }
      if(s.turn===1) r.open.push([a.type,a.key,a.fleet,a.world,a.charter])
      if(a.type==='discover') { r.signals++; r.signal=s.turn }
      if(a.type==='rank' && s.admiral.perks.length===2) r.promo=s.turn
      if(['rank','discover','promise','appoint'].includes(a.type)) r.latest=s.turn
      assert(perform(s,a).ok)
      if(!s.pending) victoryCheck(s)
    }
    const ranks=standings(s), {winner,reason,turn:end}=s.victory
    Object.assign(r,{winner,reason,end,top:ranks[0].id,ourProgress:s.factions[0].alignment,
      xp:s.admiral.xp,voyage:voyageStatus(s).v?.completed,tie:ranks.filter(o=>!o.eliminated&&o.alignment>=5&&o.beacons>=3).length>1,
      score:stats(s).score,leaderScore:ranks[0].score})
    if(threshold===28 && !swap) {
      if(first) {
        if(r.idle.winner!==r.winner) save('swing',first,style)
        if(!r.winner && !r.idle.winner && !r.idle.battles) save('coast',first,style)
        if(!r.winner && r.idle.winner) save('protect',first,style)
      }
      if(r.winner && reason==='Alignment' && r.ourProgress>=4) {
        save('near',s,style); save('nearBefore',start,style)
      }
      if(r.winner && r.winner!==r.top && reason==='Alignment') save('surprise',s,style)
      if(!r.winner && r.end-r.lastBattle>=10) save('old',s,style)
      if(r.tie) save('tie',s,style)
      if(reason==='Dominion') save('dominion',s,style)
    }
    rows.push(r)
  }
  return rows
}
const results={build:digest(sources),where,variants:{}}
let original
for(const threshold of [28,32,34,38,42]) {
  const rows=await play(threshold)
  original??=rows
  const all=describe(rows,original)
  const byPolicy=Object.fromEntries(Object.keys(policies).map(style=>[style,describe(rows.filter(r=>r.style===style),original)]))
  results.variants[threshold]={all,byPolicy}
  console.log(threshold,all)
  writeFileSync(local('runs-'+threshold+'.json'),JSON.stringify(rows,null,2))
  writeFileSync(local('summary.json'),JSON.stringify(results,null,2)+'\n')
}
console.log(where)
const swapped=await play(28,true)
results.swapped=Object.fromEntries(Object.keys(policies).map(style=>{
  const rows=swapped.filter(r=>r.style===style)
  const pairs=rows.map(r=>{
    const b=original.find(t=>t.seed===r.seed && t.style===r.style)
    const ark=list=>list.open.find(a=>a[0]==='jump' && a[2]===2)?.[3]
    assert.notEqual(ark(r),ark(b))
    return {seed:r.seed,lanes:r.lanes,before:b.winner,after:r.winner,oldTurn:b.end,newTurn:r.end}
  })
  return [style,{changedWinner:pairs.filter(p=>p.before!==p.after).length,
    gains:pairs.filter(p=>p.before && !p.after).length,losses:pairs.filter(p=>!p.before && p.after).length,pairs}]
}))
writeFileSync(local('summary.json'),JSON.stringify(results,null,2)+'\n')
