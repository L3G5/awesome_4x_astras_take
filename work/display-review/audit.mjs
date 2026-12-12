// Headless mouse journeys on the frozen build. Screenshots stay in .cache.
import {chromium} from '@playwright/test'
import {preview} from 'vite'
import {fileURLToPath} from 'node:url'
import {join,resolve} from 'node:path'
import {mkdirSync,readdirSync,writeFileSync} from 'node:fs'

const cache=file=>fileURLToPath(new URL('.cache/'+file,import.meta.url))
const compact=process.argv.includes('--compact')
const url='http://127.0.0.1:5388/'
mkdirSync(cache('tmp'),{recursive:true})
process.env.TMPDIR=cache('tmp')
const server=await preview({configFile:false,root:cache('game'),cacheDir:'.vite',
  preview:{port:5388,host:'127.0.0.1',strictPort:true},logLevel:'error'})
async function launch(){
  try{return await chromium.launch({executablePath:process.env.CHROMIUM_PATH})}
  catch(e){
    if(process.env.CHROMIUM_PATH||!e.message.includes("Executable doesn't exist"))throw e
    const base=resolve(chromium.executablePath(),'../../..')
    const shell=readdirSync(base).find(k=>k.startsWith('chromium_headless_shell-'))
    if(!shell)throw e
    return await chromium.launch({executablePath:join(base,shell,'chrome-headless-shell-linux64','chrome-headless-shell')})
  }
}

function inventory(){
  const root=document.querySelector('dialog[open]')||document.querySelector('main')
  const controls=[]
  for(const el of root.querySelectorAll('button,input,select,.local-status,.entry small,.seed-preview,.chart-caption,.panel-content,.inspector-scroll')){
    const b=el.getBoundingClientRect()
    if(!b.width||!b.height)continue
    const style=getComputedStyle(el)
    const at=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)
    const action=el.dataset.act||el.id||el.className
    controls.push({action,label:el.innerText.trim().replaceAll('\n',' ').slice(0,72),
      size:parseFloat(style.fontSize),xywh:[b.left,b.top,b.width,b.height].map(Math.round),
      hidden:!el.contains(at),blockedBy:!el.contains(at)?at?.dataset.act||at?.className:null,
      overflow:[el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]})
  }
  return controls
}
const act=(p,k)=>p.locator(':is(dialog[open],body:not(:has(dialog[open])) main) [data-act="'+k+'"]:visible').first()
const bounds=async(p,selector)=>p.locator(selector).evaluate(el=>{
  const frame=el.closest('.panel-content')?.getBoundingClientRect()||{top:0,bottom:innerHeight}
  const b=el.getBoundingClientRect()
  return [Math.round(Math.max(0,Math.min(b.bottom,frame.bottom)-Math.max(b.top,frame.top))),Math.round(b.height)]
})
async function run(browser,key,width,height,dpr=1){
  const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,reducedMotion:'reduce'})
  p.setDefaultTimeout(3800)
  const errors=[],pages={}
  p.on('pageerror',e=>errors.push(e.message))
  const shot=async name=>{
    await p.mouse.move(width-1,height-1)
    await p.evaluate(()=>document.fonts.ready)
    await p.waitForTimeout(name==='galaxy'?400:160)
    pages[name]=await p.evaluate(inventory)
    await p.screenshot({path:cache(key+'-'+name+'.png')})
    writeFileSync(cache(key+'.json'),JSON.stringify({key,width,height,dpr,pages,errors},null,2))
  }
  const go=async(...keys)=>{
    for(const k of keys)await (typeof k==='string'?act(p,k):k).click()
  }
  try{
    await p.goto(url)
    await act(p,'new').waitFor()
    if(compact)await p.addStyleTag({path:fileURLToPath(new URL('compact.css',import.meta.url))})
    await shot('title')
    await go('new')
    await shot('setup')
    const sites=await bounds(p,'.seed-preview')
    await go('start')
    await act(p,'end-turn').waitFor()
    await shot('galaxy')
    await go('menu')
    await shot('menu')
    await go('close-panel','prospects')
    await shot('prospects')
    await go('jump/2/1','settle/2','settle-as/2/industry','home')
    await shot('settled')
    await go(p.locator('.world-node[data-world="3"]'))
    await shot('gate')
    await go('jump/1/3')
    await shot('encounter')
    const support=await bounds(p,'[data-act="support"]')
    await p.reload()
    await act(p,'continue').waitFor()
    if(compact)await p.addStyleTag({path:fileURLToPath(new URL('compact.css',import.meta.url))})
    await shot('return')
    const sub=await bounds(p,'.entry small')
    console.log(key,{sites,support,sub})
    await go('continue','support')
    await shot('support')
    await go('close-panel','command-battle')
    await act(p,'pause').waitFor()
    await shot('deployment')
    await go('wing/all','command/move')
    await shot('order')
    await go('pause','battle-menu')
    await shot('battle-menu')
    await go('delegate','delegate-confirm')
    await act(p,'after').waitFor()
    await shot('report')
    await go('after','rank')
    await shot('rank')
    await go('promote/medic')
    await shot('promoted')
    await go('menu','title')
    await shot('resume')
  }catch(e){
    errors.push(e.message.slice(0,620))
    await shot('stuck')
  }finally{await p.close()}
  console.log(key,Object.keys(pages).length,errors)
  if(errors.length)process.exitCode=1
}
let browser
try{
  browser=await launch()
  console.log(browser.version())
  const sizes=[['laptop',1024,600],['pc',1280,720],['zoom',854,480,1.5],['wide',1920,1080]]
  for(let i=0;i<sizes.length;i+=2)await Promise.all(sizes.slice(i,i+2).map(([key,...a])=>run(browser,(compact?'compact-':'')+key,...a)))
}finally{await browser?.close();await server.close()}
