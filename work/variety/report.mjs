import assert from 'node:assert/strict'
import {cache,load,policies,save} from './lab.mjs'
const {galaxy,pathsFrom}=await import(cache('stock/src/campaign/atlas.js'))
const build=load('passage-ECHO').build
function read(name) {
  const t=load(name)
  assert.equal(t.build,build)
  return t.rows
}
const count=(rows,fn)=>rows.filter(fn).length
const ours=c=>c.use.some(u=>u.owner===0)
const rival=c=>c.use.some(u=>u.owner!==0)
const win=r=>r.winner===0
function traffic(rows,n=Infinity) {
  const cases=rows.flatMap(r=>r.choices.slice(0,n).map(p=>({...p,cost:r.cost,base:r.baseline})))
  return {
    branches:cases.length,
    partnerSite:count(cases,c=>c.other!==0),
    crossed:count(cases,c=>c.use.length),
    player:count(cases,ours),
    rival:count(cases,rival),
    both:count(cases,c=>ours(c)&&rival(c)),
    attackOnUs:count(cases,c=>c.use.some(u=>u.owner!==0&&u.defender===0&&u.relation==='war'&&u.battle)),
    formerPartnerAtWar:count(cases,c=>c.other!==0&&c.use.some(u=>u.owner===c.other&&u.relation==='war')),
    differentWinnerVsCost:count(cases,c=>c.result.winner!==c.cost.winner),
    gainedWinVsCost:count(cases,c=>win(c.result)&&!win(c.cost)),
    lostWinVsCost:count(cases,c=>!win(c.result)&&win(c.cost)),
    gainedWinVsBase:count(cases,c=>win(c.result)&&!win(c.base)),
    lostWinVsBase:count(cases,c=>!win(c.result)&&win(c.base))
  }
}
function summary(rows) {
  return {
    campaigns:rows.length,
    offered:count(rows,r=>r.offered),turn11:count(rows,r=>r.offered===11),
    multiple:count(rows,r=>r.choices.length>1),
    multipleWithWinAndLoss:count(rows,r=>r.choices.some(c=>win(c.result))&&r.choices.some(c=>!win(c.result))),
    mostOptions:Math.max(...rows.map(r=>r.choices.length)),
    baseWins:count(rows,r=>win(r.baseline)),
    costWins:count(rows,r=>win(r.cost||r.baseline)),
    firstWins:count(rows,r=>win(r.choices[0]?.result||r.baseline)),
    first:traffic(rows,1),all:traffic(rows)
  }
}
function swapped(rows) {
  const cases=rows.filter(r=>r.changed)
  return {
    campaigns:rows.length,swapped:cases.length,
    differentWinner:count(cases,r=>r.winner!==r.baseline),
    differentPlayerOutcome:count(cases,r=>win(r)!==(r.baseline===0)),
    differentEndpoints:count(cases,r=>r.before.join()!==r.after.join())
  }
}
function geography(rows) {
  const maps=[...new Set(rows.map(r=>r.seed))].map(seed=>galaxy(seed))
  const graph=s=>s.lanes.map(([a,b])=>[Math.min(a,b),Math.max(a,b)].join('-')).sort().join('|')
  const local=s=>[0,1,2].map(n=>pathsFrom(s,n).sort().join(',')).join('|')
  return {seeds:maps.length,distinctGraphs:new Set(maps.map(graph)).size,
    distinctStartingExits:new Set(maps.map(local)).size}
}
const echo=read('passage-ECHO'),surf=read('passage-SURF')
const frontier=read('frontier-ECHO'),wide=read('wide-ECHO')
for(const control of [wide,frontier]) {
  assert.deepEqual(control.map(r=>r.baseline),echo.map(r=>r.baseline))
}
const byStyle=rows=>Object.fromEntries(Object.keys(policies).map(style=>[style,summary(rows.filter(r=>r.style===style))]))
const focus=[...echo,...surf]
const results={build,geography:{echo:geography(echo),surf:geography(surf)},
  firstSignal:{echo:swapped(read('choice-ECHO')),surf:swapped(read('choice-SURF'))},
  development:{frontier:summary(frontier),wide:summary(wide),passage:summary(echo)},
  fresh:summary(surf),freshByPolicy:byStyle(surf),combined:summary(focus)}
save('results',results)
console.log(JSON.stringify({choice:results.firstSignal,fresh:results.fresh,all:results.combined},null,2))
