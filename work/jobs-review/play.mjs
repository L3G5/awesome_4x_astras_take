// Two fresh campaigns on the same opening. Every change uses the live UI.
import assert from 'node:assert/strict'
import {test,act,point,state,snap,build,save} from './browser.mjs'

const collect=p=>p.evaluate(()=>{
  const value=sel=>document.querySelector(sel)?.textContent.trim()
  const text=sel=>document.querySelector(sel)?.innerText.trim()
  const row=key=>value('[data-job='+key+'] .count')||'locked'
  const jobs=Object.fromEntries(['clerk','grower','engineer','miner','researcher','broker'].map(k=>[k,row(k)]))
  const yields=Object.fromEntries(['credits','ore','science','work','growth'].map(k=>[k,Number(value('[data-yield='+k+'] b'))]))
  const visible=sel=>{
    const b=document.querySelector(sel).getBoundingClientRect()
    return document.querySelector(sel).contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))
  }
  const manual=document.querySelector('option[value=manual]')
  return {focus:document.querySelector('#job-focus').value,jobs,yields,arrival:text('#next-person'),
    manualOption:!manual?'absent':manual.disabled?'disabled':'available',
    target:text('.growth-target'),forecast:value('.after-growth'),
    note:text('.staff-note'),project:text('.job-outlook'),outlookVisible:visible('.job-outlook')}
})
const workers=p=>p.locator('#job-focus')
const building=async(p,key)=>act(p,key).evaluate(b=>({
  text:b.innerText,change:Object.fromEntries([...b.querySelectorAll('.job-impact b')].map(el=>[el.title,el.innerText]))
}))
async function play(open,w,h) {
  const p=await open(w,h,{reducedMotion:'reduce'})
  const run={w,h}
  const steps=async(...keys)=>point(p,...keys)
  const photo=async name=>snap(p,w+'-'+name)
  const show=async name=>{run[name]=await collect(p);await photo(name)}
  const next=async()=>{
    const turn=(await state(p)).turn
    await steps('end-turn')
    await p.waitForFunction(n=>JSON.parse(localStorage.getItem('tide.campaign')).turn===n,turn+1)
  }
  try {
    await steps('new','leader/1','start')
    if(w>900)await p.keyboard.press('j')
    else await steps('colonies','jobs/0')
    await show('start')
    await workers(p).selectOption('growth')
    await show('growth')
    await workers(p).selectOption('balanced')
    await steps('add-job/grower','add-job/grower')
    await show('manual')
    await workers(p).selectOption('credits')
    await show('compare')
    if(run.compare.manualOption==='available'){
      await workers(p).selectOption('manual')
      await show('restored')
      assert.deepEqual(run.restored.jobs,run.manual.jobs)
    }
    await steps('close-panel')
    if(await p.locator('dialog[open]').count())await steps('close-panel')
    assert.equal((await state(p)).worlds[0].staff,undefined)
    await steps('prospects','jump/2/1','settle/2','settle-as/2/learning','research')
    run.domescopy=await act(p,'study/bios').innerText()
    await steps('study/bios','home','build/0')
    run.exchange=await building(p,'commission/0/market')
    await photo('market')
    await steps('commission/0/market')
    await next()
    const label='[data-act="jobs/0"]'
    run.inspector=await p.locator('#inspector '+label).getAttribute('aria-label')
    await steps('colonies')
    run.registry=await act(p,'jobs/0').getAttribute('aria-label')
    await steps('jobs/0')
    await show('pending')
    await workers(p).selectOption('growth')
    await show('pendingGrowth')
    const before=await state(p)
    await steps('staff/0','close-panel')
    assert.equal((await state(p)).factions[0].orders,before.factions[0].orders)
    await steps('undo')
    assert.equal((await state(p)).worlds[0].staff,undefined)
    await steps('colonies','jobs/0')
    await workers(p).selectOption('growth')
    await steps('staff/0','close-panel')
    await next()
    await steps('colonies','jobs/0')
    await show('arrival')
    await steps('close-panel','close-panel')
    await next()
    await next()
    const now=(await state(p))
    run.slot=now.history.find(item=>item.world===0&&item.text.includes('slot'))?.text
    await steps('colonies','build/0')
    run.lab=await building(p,'commission/0/lab')
    await steps('commission/0/lab','close-panel')
    await next()
    await next()
    await steps('colonies','jobs/0')
    await show('full')
    await workers(p).selectOption('science')
    await show('research')
    await steps('staff/0')
    await photo('registry')
    await steps('close-panel')
    await p.reload()
    await steps('continue','colonies','jobs/0')
    await show('reloaded')
    await steps('close-panel','close-panel')
    if(w===390) {
      await p.setViewportSize({width:740,height:360})
      await steps('colonies','jobs/0')
      await workers(p).selectOption('credits')
      await show('landscape')
    }
  } catch(error) {
    run.error=error.message.slice(0,540)
    await photo('stopped')
    console.error(w,run.error)
  } finally {await p.close()}
  return run
}
await test(async(open,version)=>{
  const runs=[]
  for(const [w,h] of [[1366,768],[390,844]]) {
    runs.push(await play(open,w,h))
    save('play',{version,build,runs})
  }
  assert(runs.every(r=>!r.error))
})
