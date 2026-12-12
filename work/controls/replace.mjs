import {test,act,state,point,snap,save,build} from './browser.mjs'
const rows=[]
await test(async(open,version)=>{
  // Use a generated campaign belonging only to this isolated browser profile.
  const p=await open(390,844,{reducedMotion:'reduce'})
  await point(p,'new','leader/2','start')
  const reference=await state(p)
  for(const [width,height] of [[320,568],[375,667],[390,844],[568,320],[667,375],[740,360],[844,390]]) {
    for(const scale of [100,150]) {
      const sample={width,height,scale}
      try {
        await p.setViewportSize({width,height})
        await p.evaluate(s=>localStorage.setItem('tide.campaign',JSON.stringify(s)),reference)
        await p.reload()
        if(scale!==100) await p.addStyleTag({content:'html{text-size-adjust:'+scale+'%;-webkit-text-size-adjust:'+scale+'%}'})
        await point(p,'new')
        const btn=act(p,'start')
        await btn.scrollIntoViewIfNeeded()
        const b=await btn.boundingBox(),xy=[b.x+b.width/2,b.y+b.height/2].map(Math.round)
        await p.touchscreen.tap(...xy)
        await p.waitForTimeout(120)
        sample.xy=xy
        sample.hit=await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest('button')?.dataset.act,xy)
        await p.touchscreen.tap(...xy)
        await p.waitForTimeout(100)
        sample.preserved=JSON.stringify(await state(p))===JSON.stringify(reference)
        if(!sample.preserved)await snap(p,'replace-'+width+'-'+scale)
      } catch(e){sample.error=e.message.slice(0,200)}
      rows.push(sample)
    }
  }
  save('replace',{build,version,rows})
})
