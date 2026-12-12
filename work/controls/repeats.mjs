import {test,act,state,point,snap,save,build} from './browser.mjs'
const results=[]
const phones=[[320,568],[360,640],[375,667],[360,760],[390,844],[393,852],[412,915],[430,932],[667,375],[740,360],[844,390],[915,412]]
async function engage(open,width,height,scale,reducedMotion='reduce') {
  const mobile={isMobile:true,hasTouch:true,reducedMotion}
  const p=await open(width,height,mobile)
  const r={width,height,scale,reducedMotion}
  p.setDefaultTimeout(2600)
  try {
    if(scale!==100)await p.addStyleTag({content:'html{text-size-adjust:'+scale+'%;-webkit-text-size-adjust:'+scale+'%}'})
    await point(p,'new','start',p.locator('[data-world="3"]'))
    const btn=act(p,'jump/1/3')
    await btn.scrollIntoViewIfNeeded()
    const b=await btn.boundingBox()
    const pointXY=[Math.round(b.x+b.width/2),Math.round(b.y+b.height/2)]
    r.point=pointXY
    await p.evaluate(()=>{
      window.taps=[]
      document.addEventListener('click',event=>window.taps.push({t:performance.now(),
        action:event.target.closest('button')?.dataset.act||event.target.tagName}),true)
    })
    await p.touchscreen.tap(...pointXY)
    await p.waitForTimeout(120)
    await p.touchscreen.tap(...pointXY)
    await p.waitForTimeout(250)
    const s=await state(p),events=await p.evaluate(()=>window.taps)
    r.screen=await p.locator('body').getAttribute('data-screen')
    r.dialog=await p.locator('#panel-title').allInnerTexts()
    r.actions=events.map(e=>e.action)
    if(events.length>=2)r.interval=Math.round(events[1].t-events[0].t)
    r.pending=s.pending?.world
    r.battles=s.battles.length
    r.outcome=s.report?.ourVictory
    if(r.battles)await snap(p,'delegated-'+[width,height,scale,reducedMotion].join('-'))
  } catch(error) {
    r.error=error.message.slice(0,180)
  } finally {
    results.push(r)
    await p.close()
  }
}
await test(async(open,version)=>{
  for(const [width,height] of phones)await engage(open,width,height,100)
  for(const [width,height] of [[390,844],[320,568],[375,667],[412,915]]) {
    for(const scale of [125,150])await engage(open,width,height,scale)
  }
  for(const [width,height] of [[390,844],[320,568]])await engage(open,width,height,150,'no-preference')
  save('repeats',{build,version,results})
})
