import {trial,readChanges} from './isolated.mjs'
import {readFileSync} from 'node:fs'
import {here} from './core.mjs'
const stranded=JSON.parse(readFileSync(new URL('stranded.json',here)))
async function outcomes(dir){
 const {advance,step,settle,reload,snapshot,source}=await import(new URL('work/economy/core.mjs',dir))
 function test(turn){
   const s=reload(stranded),events=[]
   const fight=p=>events.push({turn:s.turn,world:s.worlds[p.world]?.name})
   const turns=[]
   while(s.turn<26&&!s.victory){
     if(s.turn===turn)step(s,settle())
     const {turn:t,credits,worlds,ships}=snapshot(s)
     turns.push([t,credits,worlds,ships])
     advance(s,fight)
   }
   reload(s)
   return {turns,events,victory:s.victory}
 }
 console.log(JSON.stringify({source,columns:['turn','credits','worlds','ships'],idle:test(),immediate:test(19),delay:test(20)},null,2))
}
if(process.argv.includes('--live'))await outcomes(new URL('../../',here))
else await trial(readChanges('fees'),outcomes)
