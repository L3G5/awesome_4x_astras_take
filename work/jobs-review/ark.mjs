// Follow legal commands from seed 22, including all intervening rival turns.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {cache,build,save} from './browser.mjs'
const part=path=>import(pathToFileURL(cache('game/'+path+'.js')))
const {initHelm}=await part('work/helm/helm')
await initHelm()
const {createCampaign,output}=await part('src/campaign/state')
const {perform}=await part('src/campaign/actions')
const {endTurn}=await part('src/campaign/turns')
const {jobsFor}=await part('src/campaign/workforce')
const {assertCampaign}=await part('work/saves/check')
const s=createCampaign({leader:1,seed:'22'})
const step=(type,extra)=>{
  const r=perform(s,{type,...extra})
  assert(r.ok,r.message)
}
step('jump',{fleet:3,world:1})
step('jump',{fleet:3,world:6})
step('jobs',{world:0,plan:{focus:'growth'}})
step('jump',{fleet:2,world:1})
step('settle',{fleet:2,charter:'learning'})
step('research',{key:'bios'})
assert.equal(s.worlds[6].event,'ark')
while(s.turn<7)assert(endTurn(s))
const home=s.worlds[0]
const take=()=>({turn:s.turn,pop:home.pop,output:output(s,home),jobs:jobsFor(home)})
const before=take()
step('discover',{world:6,choice:0})
const after=take()
assertCampaign(JSON.parse(JSON.stringify(s)))
console.log(build,before,after)
save('ark',{build,before,after})
