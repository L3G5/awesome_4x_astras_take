import {more} from "./cases.mjs"
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs'
import {createServer} from 'node:http'
import {fileURLToPath} from 'node:url'
import {join,extname} from 'node:path'
import {homedir} from 'node:os'
import {chromium} from 'playwright'
const here=new URL('.',import.meta.url)
const dist=fileURLToPath(new URL(process.argv.includes('--latest')?'dist/v08/':'dist/',here))
const output=dist+'shots/'
mkdirSync(output,{recursive:true})
const mime={'.js':'text/javascript','.html':'text/html','.css':'text/css','.wasm':'application/wasm','.svg':'image/svg+xml','.woff2':'font/woff2','.webp':'image/webp','.json':'application/json'}
const host=createServer((req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname
  const f=join(dist,path==='/'?'index.html':path.slice(1))
  if(!f.startsWith(dist)||!existsSync(f)||!mime[extname(f)]){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':mime[extname(f)]})
  res.end(readFileSync(f))
})
await new Promise(done=>host.listen(0,'127.0.0.1',done))
const address='http://127.0.0.1:'+host.address().port
const shell=homedir()+'/.cache/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-linux64/chrome-headless-shell'
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH||(existsSync(shell)?shell:undefined),headless:true})
const getState=()=>JSON.parse(localStorage.getItem('tide.campaign'))
function capture(){
 const root=document.querySelector('dialog[open]')||document.querySelector('main')
 const s=JSON.parse(localStorage.getItem('tide.campaign'))
 const f=s?.factions[0]
 const txt=el=>el?.innerText?.replace(/\s+/g,' ').trim()||''
 const rect=el=>el.getBoundingClientRect()
 const controls=[...root.querySelectorAll('[data-act], [data-world],select,input')].filter(el=>rect(el).width>0)
 const hit=el=>{
   const {x,y,width:w,height:h}=rect(el)
   return el.contains(document.elementFromPoint(x+w/2,y+h/2))
 }
 const button=el=>el.dataset.act||(el.dataset.world?'world/'+el.dataset.world:el.id)
 const labels=controls.filter(el=>!el.disabled&&hit(el)).map(button)
 const obscured=controls.filter(el=>!el.disabled&&!hit(el)).map(button)
 const disabled=controls.filter(el=>el.disabled&&hit(el)).map(button)
 const box=el=>{const {x,y,width,height}=rect(el);return [x,y,width,height].map(Math.round)}
 const scrolling=[root,...root.querySelectorAll('*')].filter(el=>el.scrollHeight>el.clientHeight+2&&getComputedStyle(el).overflowY==='auto').map(el=>[el.className,el.scrollTop,el.clientHeight,el.scrollHeight])
 return {turn:s?.turn,orders:f?.orders,credits:f?.credits,research:f?.research,tech:f?.tech,xp:s?.admiral.xp,
  colonies:s?.worlds.filter(w=>!w.owner).map(w=>w.name),teams:s?.fleets.filter(f=>!f.owner).map(f=>f.name+'@'+s.worlds[f.at].name+' '+f.moves),
  message:txt(document.querySelector('#toast')),objective:txt(root.querySelector('.directive')),brief:txt(root.querySelector('.mobile-brief')),label:txt(root.querySelector('.panel-head')),
  text:txt(root).slice(0,1850),labels,disabled,obscured,scrolling,
  bounds:Object.fromEntries(controls.filter(el=>/^(jump|end-turn|settle|command-battle|withdraw|simulate|after|pause|study|start|new|leader|promote|world|fleet|expand)\b/.test(button(el))).map(el=>[button(el),box(el)]))}
}
const sizes={desktop:[1440,900],phone:[390,844],wide:[844,390],small:[320,568],short:[740,360]}
async function play(script,id,run){
 const [width,height]=sizes[id],touch=id!=='desktop',key=id+'-'+script
 const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:1})
 await context.route('**/*',r=>r.request().url().startsWith(address+'/')?r.continue():r.abort())
 const page=await context.newPage()
 page.setDefaultTimeout(2800)
 const a=k=>page.locator(':is(dialog[open],body:not(:has(dialog[open])) main) [data-act="'+k+'"]:visible').first()
 const trace={key,width,height,touch,build:JSON.parse(readFileSync(dist+'build-info.json')),steps:{},input:[],errors:[]}
 page.on('pageerror',err=>trace.errors.push(err.message))
 page.on('response',r=>{if(r.status()>=400)trace.errors.push(r.url())})
 const state=()=>page.evaluate(getState)
 const snapshot=async(tag,delay=145,save=true)=>{
  await page.waitForTimeout(delay)
  const step=await page.evaluate(capture)
  trace.steps[tag]=step
  if(save)await page.screenshot({path:output+key+'-'+tag+'.png'})
  return step
 }
 const tap=async(...keys)=>{
   for(const k of keys){
     trace.input.push(k)
     const target=k.startsWith('world/')?page.locator('.world-node[data-world="'+k.split('/')[1]+'"]'):a(k)
     await (touch?target.tap():target.click())
   }
 }
 try{
   await page.goto(address)
   await a('new').waitFor()
   await page.evaluate(()=>document.fonts.ready)
   await run({page,state,tap,a,snapshot,id,touch,key,trace})
 }catch(e){
   trace.errors.push(e.message.slice(0,460))
   await snapshot('error')
 }finally{
   writeFileSync(dist+key+'.json',JSON.stringify(trace,null,1))
   console.log(key,Object.keys(trace.steps).length,'last',trace.input.at(-1),trace.errors[0]?.slice(0,180)||'ok')
   await context.close()
 }
}
const scenarios={
 ...more,
 async opening({tap,snapshot}){
  await snapshot('title')
  await tap('new')
  await snapshot('setup')
  await tap('start')
  await snapshot('map',540)
  await tap('prospects')
  await snapshot('sites')
  await tap('jump/2/1')
  await snapshot('land',720)
  await tap('prospects')
  await snapshot('repeat')
  await tap('settle/2')
  await snapshot('charter')
  await tap('settle-as/2/learning')
  await snapshot('colony',260)
  await tap('research')
  await snapshot('research')
  await tap('study/drive')
  await snapshot('studying')
  await tap('goto/3')
  await snapshot('target',480)
  await tap('jump/1/3')
  await snapshot('engage',630)
  await tap('command-battle')
  await snapshot('deploy',390)
 },
 async speed({tap,snapshot,page,touch,a}){
  await tap('new','start')
  const b=await a('end-turn').boundingBox()
  const at=[b.x+b.width/2,b.y+b.height/2]
  for(let i=0;i<2;i++)await (touch?page.touchscreen.tap(...at):page.mouse.click(...at))
  await snapshot('double',350)
 }
}
try{
 const args=process.argv.slice(2)
 for(const script of args.filter(x=>x in scenarios)){
  const picks=args.filter(x=>x in sizes)
  const ids=picks.length?picks:['phone','desktop','wide']
  for(let i=0;i<ids.length;i+=2)await Promise.all(ids.slice(i,i+2).map(id=>play(script,id,scenarios[script])))
 }
}finally{await browser.close();host.close()}
