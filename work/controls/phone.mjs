import {test,act,state,point,snap,save,build} from './browser.mjs'
const cases=[]
const record=(label,info)=>{cases.push({label,info})}
const sizes=[[390,844],[320,568],[844,390],[667,375]]
const frame=async p=>p.waitForTimeout(100)
const scene=async(p,name,controls)=>{
  await frame(p)
  const info=await p.evaluate(keys=>{
    const root=document.querySelector('dialog[open]')||document.querySelector('main')
    const controls=keys.map(k=>[...root.querySelectorAll('button')].find(b=>b.dataset.act===k&&b.offsetWidth))
    const hit=(x,y)=>document.elementFromPoint(x,y)?.closest('button')?.dataset.act
    return controls.map((b,i)=>{
      if(!b)return [keys[i],null]
      const {x,y,width:w,height:h}=b.getBoundingClientRect(),r=document.createRange()
      r.selectNodeContents(b)
      return [keys[i],Math.round(w),Math.round(h),hit(x+w/2,y+h/2),b.scrollWidth-b.clientWidth,b.scrollHeight-b.clientHeight,Math.round(r.getBoundingClientRect().width)]
    })
  },controls)
  record(name,info)
  await snap(p,name)
}
const afterTap=async(p,key)=>{
  const b=act(p,key)
  await b.scrollIntoViewIfNeeded()
  const box=await b.boundingBox()
  const x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height/2)
  await point(p,key)
  await frame(p)
  return p.evaluate(([x,y])=>{
    const el=document.elementFromPoint(x,y)
    return [x,y,el?.closest('button')?.dataset.act||el?.tagName]
  },[x,y])
}
const orders=p=>p.evaluate(()=>[...document.querySelectorAll('.unit-card')].map(b=>b.dataset.order))
async function drift(p,n,cancel=false) {
  const b=await p.locator('#battle-board').boundingBox(),{width:w,height:h}=b
  const pad=w<530?7:12,tall=h>w
  const scale=tall?Math.min((h-35)/1600,(w-pad)/1000):Math.min((w-pad)/1600,(h-pad)/1000)
  // Daybreak starts at (256,368) in the default training scenario.
  const x=Math.round(b.x+w/2+(tall?-132:-544)*scale),y=Math.round(b.y+h/2+(tall?544:-132)*scale)
  const c=await p.context().newCDPSession(p)
  const touch=async(type,dx)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:dx==null?[]:[{x:x+dx,y,id:1}]})
  await touch('touchStart',0)
  await touch('touchMove',n)
  await touch(cancel?'touchCancel':'touchEnd')
  await c.detach()
  await frame(p)
  return {x,y,n,cancel,orders:await orders(p),step:await p.locator('#lesson-guide').innerText()}
}
async function sample(open,w,h,scale) {
  const name=w+'-'+scale+'-',p=await open(w,h,{reducedMotion:'reduce'})
  p.setDefaultTimeout(1800)
  try {
    const adjust=()=>p.addStyleTag({content:'html{-webkit-text-size-adjust:'+scale+'%;text-size-adjust:'+scale+'%}'})
    if(scale!==100) await adjust()
    await scene(p,name+'title',['new','skirmish','settings'])
    await point(p,'new')
    await scene(p,name+'new',['leader/1','start'])
    await point(p,'start')
    await scene(p,name+'map',['prospects','build/0','menu','end-turn','next-fleet'])
    await point(p,'prospects')
    record(name+'jump repeat position',await afterTap(p,'jump/2/1'))
    await scene(p,name+'settle',['settle/2','next-fleet','end-turn','undo'])
    await point(p,'settle/2')
    record(name+'confirm repeat position',await afterTap(p,'settle-as/2/industry'))
    const s=await state(p)
    record(name+'colony',[s.turn,s.worlds[1].owner,s.factions[0].orders])
    await p.reload()
    if(scale!==100) await adjust()
    await point(p,'skirmish')
    await scene(p,name+'lobby',['lobby-learn','lobby-start'])
    await point(p,'lobby-learn')
    await scene(p,name+'battle',['targets','pause','battle-menu','unit/1','command/hold','command/retreat','ability'])
    if(scale===100) {
      record(name+'touch cancel',await drift(p,22,true))
      record(name+'micro drag',await drift(p,8))
      await point(p,'wing/all')
      record(name+'drag',await drift(p,14))
      await snap(p,name+'drag')
      await point(p,'wing/all','command/auto')
    }
    await point(p,'unit/1','targets')
    await scene(p,name+'targets',['mark/relay/0','mark/select/1','close-panel'])
    await point(p,'mark/relay/0','ability','unit/2','command/escort','unit/1')
    record(name+'ready',{orders:await orders(p),guide:await p.locator('#lesson-guide').innerText()})
    await scene(p,name+'ready',['pause','targets','reset-placement','queue','deploy'])
    await point(p,'battle-menu')
    await scene(p,name+'menu',['delegate','reset-battle','leave-battle'])
    await point(p,'delegate')
    await scene(p,name+'report',['rematch','another','view-replay'])
  } catch(error) {
    record(name+'obstacle',error.message.slice(0,640))
    await snap(p,name+'obstacle')
  } finally {await p.close()}
}
await test(async(open,version)=>{
  for(const [w,h] of sizes)for(const scale of [100,150])await sample(open,w,h,scale)
  save('phone',{version,build,cases})
})
