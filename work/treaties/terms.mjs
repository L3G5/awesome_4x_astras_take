import {isolate,here} from './isolate.mjs'
import {loadSaves} from './fixtures.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {stats as oldStats} from '../../src/campaign/state.js'
const live=process.argv.includes('--live')
const data=JSON.parse(readFileSync(new URL('forks.json',here)))
const edits=live?{}:JSON.parse(readFileSync(new URL('proposal.json',here)))

const delay=process.argv.includes('--delay')
if(delay&&!live)edits['src/campaign/rivals.js']=[['if (wantsWar) {','if (wantsWar && r.truce <= s.turn + 1) {']]
await isolate(edits,async dir=>{
  const {fresh,finish,reload,advance,deal,action,pact}=await import(new URL('work/treaties/game.mjs',dir))
  const {order}=await import(new URL('work/balance/style.mjs',dir))
  const {stats,pactYield}=await import(new URL('src/campaign/state.js',dir))
  const {autoConflict}=await import(new URL('src/campaign/conflict.js',dir))
  const {dismissReport}=await import(new URL('src/campaign/turns.js',dir))
  const {tradeReason}=await import(new URL('src/campaign/actions.js',dir))
  // Evaluate the real diplomacy template, substituting text stubs for the DOM and artwork.
  const source=readFileSync(new URL('src/galaxy/panels.js',dir),'utf8')
  const template=source.slice(source.indexOf('export function diplomacy('),source.indexOf('const symbols ='))
  const view=new URL('probe.mjs',dir)
  writeFileSync(view,`
    import {FACTIONS,TIDE_TURNS,FINAL_TURN} from './src/campaign/catalog.js'
    import {pactYield,stats,relation} from './src/campaign/state.js'
    import {tradeReason} from './src/campaign/actions.js'
    import {networks} from './src/campaign/networks.js'
    let html
    const panel=p=>{html=p.body}, icon=()=>'', portrait=icon, back=icon, statusIcon=icon, qty=icon
    const disabled=reason=>reason?'disabled':''
    ${template}
    export function panelText(s,id){
      diplomacy(s,id)
      return html.replace(/<[^>]*>/g,' ').replace(/\\s+/g,' ').trim()
    }`)
  const {panelText}=await import(view)
  const saved=loadSaves()
  const snapshot=reload(saved.pivot)
  const known=panelText(snapshot,2)
  assert.match(known,/At war with Choir/)
  assert.match(known,/60\+ trust/)
  assert.match(known,/\+25 trust/)
  assert.match(known,/20 credits and 4 science per turn/)
  assert.doesNotMatch(panelText(saved.truce,3),/second front/)
  assert.match(panelText(saved.limited,1),/\+22 trust/)
  const cap=saved.capped
  assert.match(panelText(cap,3),/Trust is full/)
  assert.doesNotMatch(action(cap,deal(3,'aid')),/rose/)
  assert.equal(pact(cap,3).trust,100)
  const closing=saved.normal
  assert.match(panelText(closing,3),/War from turn 24 · Trade from turn 26/)
  assert.match(panelText(closing,3),/Cancel now/)
  assert.match(panelText(saved.truce,3),/War from turn 24 · Trade from turn 22/)
  assert.match(panelText(saved.lastChance,3),/before you can attack/)
  const before=saved.immediate
  for(const cmd of data.immediate.prior)action(before,cmd)
  assert.match(panelText(before,3),/20 credits and 4 science per turn/)
  assert.match(panelText(before,3),/cancel during a truce/)
  const wait=reload(before)
  action(before,deal(3,'trade'))
  advance(before)
  advance(wait)
  assert.equal(before.factions[0].credits-wait.factions[0].credits,delay?5:-15)
  const gifted=reload(snapshot)
  action(gifted,deal(2,'aid'))
  assert.deepEqual([finish(snapshot,'invest').winner,finish(gifted,'invest').winner],[2,0])
  const rates=new Set()
  let checked=0
  for(const pilot of [false,true]){
    const params={style:'invest',seed:'SOUND-1'}
    const s=fresh(params)
    while(!s.victory&&s.turn<22){
      const rate=pactYield(s)
      rates.add(rate.credits)
      for(const f of s.factions){
        assert.deepEqual(stats(s,f.id),oldStats(s,f.id))
        checked++
      }
      for(const id of [1,2,3]){
        for(const opt of ['trade','endTrade']){
          if(tradeReason(s,0,id,opt))continue
          const b=reload(s)
          action(b,deal(id,opt))
          const m=opt==='trade'?1:-1
          assert.equal(stats(b).credits-stats(s).credits,m*rate.credits)
          assert.equal(stats(b).science-stats(s).science,m*rate.science || 0)
          assert(panelText(s,id).includes(rate.credits+' credits'+(rate.science?' and 4 science':'')+' per turn'))
        }
      }
      let cmd=order(s,'invest')
      if(!cmd){advance(s);continue}
      if(pilot&&cmd.key==='embassy')cmd={...cmd,key:'pilot'}
      action(s,cmd)
      if(s.pending){autoConflict(s);dismissReport(s)}
    }
  }
  assert.deepEqual(rates,new Set([7,13,14,20]))
  console.log('Verified four rates, '+checked+' faction forecasts, aid at the cap, known wars, truce dates and alignment warnings.')
},live||delay?null:'terms.patch')
