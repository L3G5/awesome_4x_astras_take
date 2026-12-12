import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {test,act,point,state,snap,build,save} from './browser.mjs'

const example=JSON.parse(readFileSync(new URL('../economy/crew.json',import.meta.url)))
const drafts=p=>p.evaluate(()=>{
  const risk=document.querySelector('.job-outlook')
  const b=risk.getBoundingClientRect()
  const visible=risk.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
  const pay=document.querySelector('.pay-summary')
  const bounds=pay?.getBoundingClientRect()
  const payVisible=pay?.contains(document.elementFromPoint(bounds.x+bounds.width/2,bounds.y+bounds.height/2))
  return {risk:risk.innerText,visible,pay:pay?.innerText,payVisible,growth:document.querySelector('#next-person').innerText}
})
async function rescue(open,w,h) {
  const p=await open(w,h,{reducedMotion:'reduce'})
  const result={w,h}
  try {
    await p.evaluate(s=>localStorage.setItem('tide.campaign',JSON.stringify(s)),example)
    await p.reload()
    const go=(...actions)=>point(p,...actions)
    await go('continue','end-turn')
    result.alert=await p.locator('#panel-title').innerText()
    await go('jobs/0')
    result.before=await drafts(p)
    await snap(p,w+'-warning')
    await p.locator('#job-focus').selectOption('credits')
    result.credits=await drafts(p)
    await go('add-job/researcher')
    result.manual=await drafts(p)
    await snap(p,w+'-rescue')
    await go('staff/0')
    const before=await state(p)
    assert.equal(before.factions[0].orders,example.factions[0].orders)
    // Apply jobs can cover End turn. Let the touch repeat guard expire.
    await p.waitForTimeout(410)
    await go('end-turn')
    await p.waitForFunction(t=>JSON.parse(localStorage.getItem('tide.campaign')).turn===t,example.turn+1)
    const after=await state(p)
    result.creditsAfter=after.factions[0].credits
    result.turn=after.turn
    result.kept=after.fleets.some(f=>!f.owner&&f.ships.some(u=>u.name==='Peregrine'))
  } catch(e) {
    result.error=e.message.slice(0,430)
    await snap(p,w+'-stopped')
  } finally {await p.close()}
  return result
}
await test(async(open,version)=>{
  const rows=[]
  for(const [w,h] of [[390,844],[740,360],[320,568]])rows.push(await rescue(open,w,h))
  save('rescue',{build,version,rows})
  console.log(rows)
  assert(rows.every(r=>!r.error&&r.kept&&r.turn===14&&r.creditsAfter===1))
})
