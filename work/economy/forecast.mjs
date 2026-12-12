// Recheck the forecast immediately after the rivals move. Probe a disposable copy.
import {trial} from './isolated.mjs'
const edits={
 'src/campaign/turns.js':[
   ['function economy(s) {', `import {forecast as checkBudget} from './state.js'
function economy(s) {
  const now=checkBudget(s)
  globalThis.budget={credits:Math.max(0,s.factions[0].credits+now.net),beacons:now.nextBeacons}`]
 ],
 'work/economy/survey.mjs':[
   ['if(s.turn===prior)break',`if(s.turn===prior)break
   assert.equal(f.credits,globalThis.budget.credits)
   assert.equal(forecast(s).beacons,globalThis.budget.beacons)
   globalThis.observed++
   if(before!==f.credits)globalThis.revised++`],
   ['console.log(JSON.stringify({source,count,summary,examples},null,2))',
    'console.log(JSON.stringify({source,count,observed:globalThis.observed,revised:globalThis.revised},null,2))']
 ]
}
globalThis.observed=0
globalThis.revised=0
await trial(edits,dir=>import(new URL('work/economy/survey.mjs',dir)))
