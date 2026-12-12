import {test,act,state,point,snap,save,focus,enter,tabs,build} from './browser.mjs'
const cases=[]
const record=(label,info)=>{cases.push({label,info})}
const gate=p=>p.locator('[data-world="3"]')
const summary=async p=>{
  const s=await state(p)
  return {
    focus:await focus(p),turn:s.turn,orders:s.factions[0].orders,
    fleet:s.fleets.filter(f=>f.id===1).map(f=>[f.at,f.moves]),battle:s.pending?.world,
    undo:await act(p,'undo').isEnabled({timeout:120}).catch(()=>false),
    reported:s.report?.name
  }
}
async function repeat(p) {
  await enter(p,'new')
  await enter(p,'start')
  await enter(p,'world/3')
  await tabs(p,'jump/1/3')
  record('before Enter',await summary(p))
  await p.keyboard.down('Enter')
  await p.waitForTimeout(520)
  record('Enter down',await summary(p))
  await snap(p,'enter-encounter')
  // Playwright emits repeat=true on a second down of an unreleased key.
  await p.keyboard.down('Enter')
  await p.keyboard.up('Enter')
  await p.waitForTimeout(200)
  record('Enter repeated',await summary(p))
  await snap(p,'enter-repeated')
  await p.close()
}
async function pointer(p) {
  await point(p,'new','start','research','study/drive')
  await p.keyboard.press('f')
  const b=await gate(p).boundingBox()
  const x=b.x+b.width/2,y=b.y+b.height/2
  await p.mouse.move(x,y)
  await p.mouse.down({button:'right'})
  await p.mouse.move(x+32,y+30,{steps:5})
  await p.mouse.up({button:'right'})
  record('right drag',await summary(p))
  await gate(p).click({button:'right'})
  record('right click',await summary(p))
  await p.keyboard.press('Escape')
  record('Escape while pending',await summary(p))
  await point(p,'command-battle','battle-menu','delegate')
  record('delegate confirmation',await focus(p))
  await p.keyboard.press('Escape')
  record('cancel delegate',await focus(p))
  await p.keyboard.press('Escape')
  record('close battle menu',await focus(p))
  await point(p,'battle-menu','delegate','delegate-confirm')
  record('real result',await summary(p))
  await point(p,'after')
  record('after report',await summary(p))
  await p.close()
}
async function actionCenter(p,k) {
  const node=act(p,k)
  await node.scrollIntoViewIfNeeded()
  const b=await node.boundingBox()
  return [Math.round(b.x+b.width/2),Math.round(b.y+b.height/2)]
}
async function under(p,xy) {
  return p.evaluate(([x,y])=>{
    const el=document.elementFromPoint(x,y)
    return el?.closest('button')?.dataset.act||el?.id||el?.tagName
  },xy)
}
const orders=p=>p.evaluate(()=>[...document.querySelectorAll('.unit-card')].map(b=>b.dataset.order))
async function tapTwice(open,width,height,scale) {
  const p=await open(width,height,{reducedMotion:'reduce'})
  const key=width+'-'+scale+'-'
  p.setDefaultTimeout(2400)
  try {
    if(scale!==100)await p.addStyleTag({content:'html{text-size-adjust:'+scale+'%;-webkit-text-size-adjust:'+scale+'%}'})
    await point(p,'new','start')
    const collisions=await p.evaluate(()=>{
      const items=Array.from(document.querySelectorAll('#map-nav button>span:last-child')).filter(n=>n.offsetWidth>0)
      const boxes=items.map(b=>{
        const range=document.createRange()
        range.selectNodeContents(b)
        return range.getBoundingClientRect()
      })
      return items.flatMap((b,i)=>i>0&&boxes[i].top<boxes[i-1].bottom&&boxes[i-1].right>boxes[i].left?
        [[items[i-1].innerText,b.innerText,Math.round(boxes[i-1].right-boxes[i].left)]]:[])
    })
    record(key+'label overlap',collisions)
    await point(p,gate(p))
    const engage=await actionCenter(p,'jump/1/3')
    await point(p,'jump/1/3')
    await act(p,'command-battle').waitFor()
    await p.waitForTimeout(120)
    record(key+'after Engage',[engage,await under(p,engage),await focus(p)])
    await snap(p,key+'encounter')
    const command=await actionCenter(p,'command-battle')
    await p.touchscreen.tap(...command)
    await p.locator('#battle-board').waitFor()
    await p.waitForTimeout(120)
    const again=await under(p,command),before=await orders(p)
    await p.touchscreen.tap(...command)
    await p.waitForTimeout(80)
    record(key+'double command',[command,again,before,await orders(p)])
    await snap(p,key+'double-command')
  } catch(err) {
    record(key+'obstacle',err.message.slice(0,420))
    await snap(p,key+'obstacle')
  } finally {await p.close()}
}
await test(async(open,version)=>{
  try {
    await repeat(await open())
    await pointer(await open(1366,768,{reducedMotion:'reduce'}))
    for(const [w,h] of [[390,844],[320,568],[844,390],[667,375]]) {
      for(const scale of [100,150]) await tapTwice(open,w,h,scale)
    }
  } finally {save('encounter',{build,version,cases})}
})
