import {chromium} from 'playwright';
import {readdirSync,readFileSync} from 'node:fs';
import {extname} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL(process.env.CURRENT_BUILD?'../../dist/':'./scratch/source/dist/',import.meta.url));
const files=new Map();
const mime={'.js':'application/javascript','.css':'text/css','.wasm':'application/wasm','.html':'text/html',
 '.woff2':'font/woff2','.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json'};
const info=JSON.parse(readFileSync(root+'build-info.json','utf8'));
for(const name of readdirSync(root,{recursive:true})) if(mime[extname(name)]) files.set('/'+name,readFileSync(root+name));
export async function run(journey) {
  const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
  const errors=[];
  try {
    console.log(JSON.stringify(info));
    for (const [w,h,touch] of [[1366,768,false],[360,740,true]]) {
      const page=await browser.newPage({viewport:{width:w,height:h},isMobile:touch,hasTouch:touch,deviceScaleFactor:touch?2:1});
      page.setDefaultTimeout(4500);
      page.on('pageerror',e=>errors.push(e.message));
      const id=touch?'phone':'desktop';
      const action=name=>page.locator('[data-act="'+name+'"]').filter({visible:true}).first();
      const hit=async(...names)=>{
        for(const name of names) {
          const node=action(name);
          if(!await node.isVisible() && name.startsWith('wing/')) {
            await hit('groups','pick-'+name,'set-selection');
            continue;
          }
          if(!await node.isVisible() && name.startsWith('speed/'))await hit('speed-menu');
          await (touch?node.tap():node.click());
        }
      };
      const shot=async name=>{
        await page.waitForTimeout(120);
        await page.screenshot({path:'scratch/'+(process.env.CURRENT_BUILD?'current-':'')+id+'-'+name+'.png',animations:'disabled',scale:'css'});
      };
      const report=async name=>{
        const data=await page.evaluate(()=>{
          const cards=Array.from(document.querySelectorAll('.unit-card'));
          const groups={};
          for(const [i,row] of cards.entries()) (groups[row.querySelector('small').textContent]??=[]).push(i);
          return {clock:document.querySelector('#clock')?.textContent,
            pause:document.querySelector('#pause')?.title,distress:document.querySelector('#hull-alarm:not([hidden])')?.innerText,
            selected:cards.flatMap((n,i)=>n.getAttribute('aria-pressed')==='true'?[i]:[]),
            title:document.querySelector('#selection')?.textContent,
            hint:document.querySelector('#compact-order')?.textContent,notice:document.querySelector('#battle-notice.show')?.innerText,
            orders:groups};
        });
        console.log(JSON.stringify({id,name,...data}));
        return data;
      };
      await page.route('**/*',route=>{
        const url=new URL(route.request().url());
        const name=url.pathname==='/'?'/index.html':url.pathname;
        if (url.hostname!=='review.invalid' || !files.has(name)) return route.abort();
        return route.fulfill({body:files.get(name),contentType:mime[extname(name)]});
      });
      await page.goto('https://review.invalid/');
      await hit('skirmish','lobby-scenario/passage','lobby-start');
      const board=page.locator('#battle-board');
      await board.waitFor();
      await page.evaluate(()=>document.fonts.ready);
      await page.waitForTimeout(200);
      const point=async(x,y)=>{
        const {x:left,y:top,width:w,height:h}=await board.boundingBox();
        const tall=h>w,pad=w<530?7:12;
        const scale=tall ? Math.min((h-35)/1600,(w-pad)/1000) : Math.min((w-pad)/1600,(h-pad)/1000);
        const dx=(x-800)*scale,dy=(y-500)*scale;
        return [left+w/2+(tall?dy:dx),top+h/2+(tall?-dx:dy)].map(Math.round);
      };
      const drag=async(from,to,button,tag)=>{
        if(touch){
          const session=await page.context().newCDPSession(page);
          const send=(type,x,y)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
          await send('touchStart',...from);
          for(let i=1;i<=7;i++)await send('touchMove',...from.map((v,j)=>v+(to[j]-v)*i/7));
          if(tag) await shot(tag);
          await send('touchEnd');await session.detach();
        } else {
          await page.mouse.move(...from);await page.mouse.down({button});
          await page.mouse.move(...to,{steps:9});
          if(tag)await shot(tag);
          await page.mouse.up({button});
        }
        await page.waitForTimeout(130);
      };
      try {
        await journey({page,id,touch,action,hit,shot,report,point,drag});
      } catch (e) { await shot('failure');throw e; }
      await page.close();
    }
  } finally { await browser.close();  }
  if(errors.length)throw Error(errors.join(', '));
}
