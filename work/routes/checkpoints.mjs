// Record routine campaigns as playable turn starts + commands for an exact replay.
import assert from 'node:assert/strict'
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {initHelm} from '../helm/helm.js'
import {assertCampaign} from '../saves/check.js'
import {order} from '../balance/style.mjs'
import {createCampaign} from '../../src/campaign/state.js'
import {candidates, voyageStatus} from '../../src/campaign/voyages.js'
import {perform} from '../../src/campaign/actions.js'
import {autoConflict} from '../../src/campaign/conflict.js'
import {endTurn, dismissReport, victoryCheck} from '../../src/campaign/turns.js'

const here = path=>new URL(path,import.meta.url)
const cache = path=>here('.cache/'+path)
const source = [
  ...['actions','atlas','catalog','conflict','rivals','state','turns','voyages'].map(k=>'src/campaign/'+k+'.js'),
  'src/battle/scenarios.js','src/battle/recording.js','work/helm/helm.js','work/helm/helm.wasm',
  'work/balance/style.mjs','work/routes/checkpoints.mjs',
]
const digest = ()=>{
  const hash = createHash('sha256')
  source.forEach(name=>hash.update(readFileSync(here('../../'+name))))
  return hash.digest('hex').slice(0,16)
}

// Same choices, seeds and scripts as work/midgame/study.mjs. Never patch a game.
function decide(s,style,choice) {
  const status = voyageStatus(s)
  if (!status.v && s.turn>=2) return {type:'promise',choice}
  if (status.ready) {
    const targets=candidates(s)
    const target=targets.find(t=>status.route.kind==='world' ? t.id!==0 : t.type==='frigate') || targets[0]
    if(target) return {type:'appoint',target:target.id}
  }
  return order(s,style)
}

const sha=state=>createHash('sha256').update(JSON.stringify(state)).digest('hex')
function simulate(seed,style,[leader,choice]) {
  const s=createCampaign({seed,level:'standard',leader}), turns=[]
  let turn, steps=0
  while (!s.victory) {
    assert(++steps<1200)
    if (s.pending) { autoConflict(s); continue }
    if (s.report) { dismissReport(s); continue }
    assert.equal(s.phase,'player')
    if (s.turn>=8 && turn?.state.turn!==s.turn) {
      const state=JSON.parse(JSON.stringify(s))
      assertCampaign(state)
      turn={state,actions:[]}
      turns.push(turn)
    }
    const action=decide(s,style,choice)
    if (action) {
      turn?.actions.push(action)
      assert(perform(s,action).ok)
      if(!s.pending) victoryCheck(s)
    } else {
      if(turn) turn.finish=sha(s)
      assert(endTurn(s))
    }
  }
  if(turn && !turn.finish) turn.finish=sha(s)
  return {style,seed,turns}
}

const seeds=JSON.parse(readFileSync(here('../midgame/followup.json'),'utf8')).seeds
const policies={invest:[1,1],voyage:[2,0],push:[0,0],auto:[0,0]}
const build=digest()
await initHelm()
mkdirSync(cache(''),{recursive:true})
const names=[]
for(const [style,choice] of Object.entries(policies)) {
  for(const seed of seeds) {
    const game=simulate(seed,style,choice)
    const file=style+'-'+seed+'.json.gz'
    names.push(file)
    writeFileSync(cache(file),gzipSync(JSON.stringify(game)))
  }
}
assert.equal(digest(),build,'Campaign files changed during checkpoint generation')
writeFileSync(cache('index.json'),JSON.stringify({build,names}))
console.log('Recorded',names.length,'campaigns on build',build)
