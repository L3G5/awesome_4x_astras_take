import assert from 'node:assert/strict'
import {test,act,tabs,enter,focus,state,save,snap,point,build} from './browser.mjs'
const entries=[]
const record=(step,...values)=>{
  entries.push({step,values})
}
const press=async(p,...keys)=>{for(const key of keys)await p.keyboard.press(key)}
const battle=p=>p.evaluate(()=>({
  pause:document.querySelector('#pause')?.innerText.replaceAll('\n',' '),
  clock:document.querySelector('#clock')?.innerText,
  order:Array.from(document.querySelectorAll('.unit-card'),b=>b.dataset.order+'+'+b.dataset.queued),
  lesson:document.querySelector('#lesson-guide')?.innerText,
  selected:document.querySelector('#selection')?.innerText,
}))
async function campaign(p) {
  for(const name of ['new','start','prospects','jump/2/1','settle/2','settle-as/2/industry']) {
    record('campaign '+name,await enter(p,name))
  }
  assert.equal((await state(p)).worlds[1].owner,0)
  await press(p,'r')
  record('study research',await enter(p,'study/physics'))
  const before=await state(p)
  assert.equal(before.factions[0].research,'physics')
  await press(p,'Control+z')
  record('undo research',(await state(p)).factions[0].research,await focus(p))
  await press(p,'r','Escape')
  record('Escape after shortcut',await focus(p))
  await tabs(p,'research')
  await press(p,'Enter','Escape')
  record('Escape after Tab',await focus(p))
  await press(p,'Space')
  record('Space from research',await focus(p),(await state(p)).turn)
  if(await p.locator('dialog').count())await press(p,'Escape')
  await press(p,'f')
  record('F selects next fleet',await focus(p))
  await press(p,'Space')
  record('Space after F',await focus(p),(await state(p)).turn)
  if(await p.locator('dialog').count())await press(p,'Escape')
  await p.waitForTimeout(410)
  await press(p,'Control+Enter')
  record('Ctrl+Enter after F',await focus(p),(await state(p)).turn)
  await p.close()
}
async function school(p) {
  for(const name of ['skirmish','lobby-learn','unit/1'])record('school '+name,await enter(p,name))
  await press(p,'v','Enter','e','Tab','Enter','c','v','ArrowDown','Enter')
  record('ready',await battle(p),await focus(p))
  await press(p,'Space')
  record('Space after escort',await battle(p),await focus(p))
  if((await battle(p)).pause.includes('Begin'))await enter(p,'pause')
  await p.waitForFunction(()=>document.querySelector('#lesson-guide')?.innerText.includes('Select Fleet'),{},{timeout:16000})
  record('lesson auto-pause',await battle(p),await focus(p))
  await press(p,'a','t','v','ArrowDown','Enter')
  record('focus fire',await battle(p),await focus(p))
  await enter(p,'pause')
  await press(p,'Escape')
  record('battle menu',await focus(p),await battle(p))
  await press(p,'Escape')
  record('Escape from menu',await focus(p),await battle(p))
  await press(p,'Escape')
  await enter(p,'delegate')
  record('report',await focus(p),await p.locator('#panel-title').innerText())
  await p.close()
}
async function conflict(p) {
  for(const key of ['skirmish','lobby-start','command/hold']) await enter(p,key)
  await press(p,'v','Enter','q','v','ArrowDown','Enter')
  record('before Space',await battle(p),await focus(p))
  await snap(p,'orders-before-space')
  await press(p,'Space')
  record('after Space',await battle(p),await focus(p))
  await snap(p,'orders-after-space')
  if((await battle(p)).pause.includes('Pause'))await press(p,'Space')
  await point(p,'command/hold')
  await press(p,'v','Enter','q','v','ArrowDown','Enter','Space')
  record('Space after mouse',await battle(p),await focus(p))
  await p.close()
}
async function freeMove(p) {
  for(const k of ['skirmish','lobby-scenario/siege','lobby-start']) await enter(p,k)
  await press(p,'m','v')
  const targets=await p.locator('dialog .mark').evaluateAll(nodes=>nodes.map(n=>n.dataset.act))
  record('Blackout Move target list',await focus(p),targets)
  await snap(p,'blackout-move')
  await press(p,'Enter')
  record('Blackout first target',await battle(p))
  await press(p,'d','v')
  record('Blackout Arrange target list',await focus(p),
    await p.locator('dialog .mark').evaluateAll(nodes=>nodes.map(n=>n.dataset.act)))
  await press(p,'Escape','Escape')
  record('Escape twice',await focus(p),await battle(p))
  await p.close()
}
async function motion(open) {
  const sample=p=>p.evaluate(()=>({
    os:matchMedia('(prefers-reduced-motion: reduce)').matches,
    css:document.documentElement.classList.contains('reduce'),
    saved:JSON.parse(localStorage.getItem('tide.preferences')).reduced,
    playing:document.getAnimations().filter(a=>a.playState==='running').length
  }))
  const p=await open(1366,768,{reducedMotion:'no-preference'})
  record('first visit',await sample(p))
  await p.emulateMedia({reducedMotion:'reduce'})
  await p.waitForTimeout(400)
  record('OS changed',await sample(p))
  await p.reload()
  await act(p,'settings').waitFor()
  await point(p,'settings')
  const menu=p.locator('[data-pref=motion]')
  if(await menu.count()) {
    record('next visit',await sample(p),await menu.inputValue())
    for(const [choice,os] of [['full','reduce'],['reduce','no-preference'],['system','no-preference']]) {
      await menu.selectOption(choice)
      await p.emulateMedia({reducedMotion:os})
      await p.waitForTimeout(300)
      record('mode '+choice,await sample(p))
    }
    await p.emulateMedia({reducedMotion:'reduce'})
    await p.waitForTimeout(300)
    record('changed while open',await sample(p))
    for(const reduced of [true,false]){
      await p.evaluate(reduced=>localStorage.setItem('tide.preferences',JSON.stringify({reduced})),reduced)
      await p.emulateMedia({reducedMotion:reduced?'no-preference':'reduce'})
      await p.reload()
      await point(p,'settings')
      record('migrate '+reduced,await menu.inputValue(),await sample(p))
    }
  } else record('next visit',await sample(p),await p.locator('[data-pref=reduced]').isChecked())
  await p.close()
  const fresh=await open(1366,768,{reducedMotion:'reduce'})
  record('fresh reduced',await sample(fresh))
  await point(fresh,'skirmish','lobby-start')
  const image=()=>fresh.locator('#battle-board').evaluate(el=>el.toDataURL())
  await fresh.waitForTimeout(300)
  const initial=await image()
  await fresh.waitForTimeout(600)
  record('paused reduced',await sample(fresh),initial===await image())
  await fresh.close()
}
await test(async(open,version)=>{
  try {
    await conflict(await open())
    await campaign(await open())
    await motion(open)
    await freeMove(await open())
    await school(await open())
  } finally {save('keyboard',{build,version,entries})}
})
