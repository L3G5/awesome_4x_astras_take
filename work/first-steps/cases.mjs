import {available} from './available.mjs'
import {readFileSync} from 'node:fs'
const pause=ms=>new Promise(done=>setTimeout(done,ms))
async function colony(tap,leader=null,technology='drive'){
 await tap('new')
 if(leader!==null)await tap('leader/'+leader)
 await tap('start','prospects','jump/2/1','settle/2','settle-as/2/learning','research','study/'+technology)
}
async function explore(tap,state,snapshot,a){
 const scout=(await state()).fleets.find(f=>f.id===3)
 if(scout.at===0){
  await tap('fleet/3','world/2','jump/3/2')
  await snapshot('onTallis',550)
 }
 await tap('zoom-fit')
 await pause(550)
 await tap('world/27')
 await snapshot('aimCarina',500)
 await tap('jump/3/27')
 await snapshot('discovery',500)
 if(await a('resolve/27/0').isVisible())await tap('resolve/27/0')
 else if(await a('close-panel').isVisible())await tap('close-panel')
 await snapshot('backFromCarina')
}
async function voyage(tap,a,choice,snapshot,goal){
 if(await a('voyage').isVisible())await tap('voyage')
 else await tap('rank','voyage')
 await snapshot('voyage')
 await tap('promise/'+choice)
 await snapshot('promise')
 if(goal==='ship'){
   const actor=await a('appoint/1').isVisible()?'appoint/1':'appoint/2'
   await tap(actor);await snapshot('posted')
 }
 await tap('close-panel')
}
async function turn(tap,snapshot,n){
 await tap('end-turn')
 return await snapshot('turn'+n,440)
}
async function appoint(tap,a,snapshot){
 const key=await a('voyage').isVisible()?'voyage':'rank'
 await tap(key)
 if(key==='rank')await tap('voyage')
 await snapshot('assignment')
 if(await a('appoint/1').isVisible())await tap('appoint/1')
 await snapshot('posted')
 await tap('close-panel')
}
async function career(tap,a,snapshot,skill='prospect'){
 await tap('rank');await snapshot('career')
 const promote='promote/'+skill
 if(await a(promote).isEnabled())await tap(promote)
 else await tap('close-panel')
 await snapshot('promotion')
}
export const more={
 async sample({tap,a,page,snapshot,state,touch,trace}){
   await tap('new','start','prospects','jump/2/1','settle/2','settle-as/2/learning','research')
   await page.addStyleTag({content:readFileSync(new URL('available.css',import.meta.url),'utf8')})
   await page.evaluate(available)
   await snapshot('available')
   const switcher=page.locator('.pick-view')
   await (touch?switcher.tap():switcher.click())
   await snapshot('all')
   await (touch?switcher.tap():switcher.click())
   await tap('study/physics','research')
   await page.evaluate(available)
   await snapshot('active')
   await tap('study/bios')
   const s=await state()
   if(s.factions[0].research!=='bios'||s.factions[0].orders!==2)throw new Error('Changing research spent an order')
   trace.research=s.factions[0].research
 },
 async peace({tap,a,state,snapshot}){
  await colony(tap,1,'bios')
  await snapshot('peace')
  await tap('home','build/0')
  await snapshot('infrastructure')
  await tap('build/0/ships')
  await snapshot('ships')
  await tap('commission/0/colony')
  await snapshot('ark')
  await tap('fleet/3','world/2','jump/3/2')
  await snapshot('spent',680)
  await turn(tap,snapshot,2)
  await voyage(tap,a,1,snapshot,'world')
  await snapshot('accepted')
  await explore(tap,state,snapshot,a)
  await turn(tap,snapshot,3)
  await career(tap,a,snapshot)
  if(!(await state()).factions[0].research)await tap('research','study/physics')
  await turn(tap,snapshot,4)
  const next=(await state()).fleets.find(f=>!f.owner&&f.ships.some(u=>u.type==='colony'))
  if(next){
    await tap('home')
    await pause(540)
    await tap('fleet/'+next.id,'world/2')
    await snapshot('thirdSite')
    await tap('jump/'+next.id+'/2','settle/'+next.id,'settle-as/'+next.id+'/industry')
    await snapshot('thirdColony')
  }
  await turn(tap,snapshot,5)
  await appoint(tap,a,snapshot)
  if(!(await state()).factions[0].research)await tap('research','study/drive')
  await turn(tap,snapshot,6)
  await tap('victory');await snapshot('goals')
 },
 async fight({tap,a,page,state,snapshot,touch}){
  await colony(tap)
  await tap('goto/3','jump/1/3','command-battle')
  await snapshot('deploy')
  await tap('unit/0','command/move')
  const b=await page.locator('#battle-board').boundingBox()
  const p=[b.x+b.width*.5,b.y+b.height*.5]
  await (touch?page.touchscreen.tap(...p):page.mouse.click(...p))
  await snapshot('move')
  if(await a('speed-menu').isVisible())await tap('speed-menu')
  await tap('speed/4','pause')
  await snapshot('live',1100)
  for(let i=1;i<=6;i++){
    await page.waitForFunction(()=>document.querySelector('dialog[open] [data-act="after"]')||document.querySelector('#hull-alarm:not([hidden])'),undefined,{timeout:40000})
    if(await a('after').isVisible())break
    await snapshot('critical'+i)
    await tap('distress')
    if(await a('ability').isEnabled())await tap('ability')
    await tap('command/auto','pause')
  }
  await snapshot('report',340)
  await tap('after')
  await snapshot('return',520)
  await career(tap,a,snapshot,'medic')
  await turn(tap,snapshot,2)
  await voyage(tap,a,0,snapshot,'ship')
  await snapshot('backAfterVoyage')
  await tap('home','build/0','build/0/ships','commission/0/colony')
  await turn(tap,snapshot,3)
  await explore(tap,state,snapshot,a)
  await turn(tap,snapshot,4)
  if(!(await state()).factions[0].research)await tap('research','study/physics')
  await turn(tap,snapshot,5)
  await turn(tap,snapshot,6)
 },
 async follow({tap,a,snapshot,state}){
  await colony(tap)
  await tap('goto/3','jump/1/3')
  await snapshot('warning')
  await tap('withdraw')
  await snapshot('back',550)
  await tap('goto/3')
  await snapshot('same',550)
  await turn(tap,snapshot,2)
  await tap('jump/1/3','simulate')
  await snapshot('report')
  await tap('after')
  await snapshot('return')
  await career(tap,a,snapshot,'medic')
  await snapshot('next',650)
 },
 async empty({tap,snapshot}){
  await tap('new','start')
  await snapshot('map',490)
  for(let i=2;i<=6;i++)await turn(tap,snapshot,i)
  await tap('rank');await snapshot('career')
 }
}
