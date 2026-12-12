// Browser actions use the visible controls and the default board transform.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
import { skirmish } from '../../../src/battle/scenarios.js';

const host=process.env.GAME_URL;
if (!host) throw new Error('Start preview.mjs and pass its GAME_URL to this script.');
const html=await (await fetch(host)).text();
export const revision=html.match(/assets\/index-[\w-]+\.js/)[0];
export const browser=await chromium.launch({ executablePath:process.env.BROWSER_PATH });
export const errors=[];
const captures=new URL('./captures/',import.meta.url);
if(process.env.SHOTS) mkdirSync(captures,{recursive:true});

export async function battle(width,height,touch=false,key='first') {
  const page=await browser.newPage({isMobile:touch,hasTouch:touch,viewport:{width,height},
    deviceScaleFactor:touch?2:1});
  const config=skirmish(key);
  const label=width+'x'+height;
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.setDefaultTimeout(6000);
  const button=key=>page.locator('[data-act="'+key+'"]').filter({visible:true}).first();
  async function hit(...keys) {
    for (const key of keys) {
      const node=button(key);
      if (!await node.isVisible() && key.startsWith('wing/')) {
        await hit('groups','pick-'+key,'set-selection');
        continue;
      }
      if (!await node.isVisible() && key.startsWith('speed/')) await hit('speed-menu');
      await (touch ? node.tap() : node.click());
    }
  }
  await page.goto(host);
  await page.waitForSelector('[data-act="skirmish"]');
  await page.evaluate(()=>document.fonts.ready);
  await hit('skirmish');
  if(key!=='first') await hit('lobby-scenario/'+key);
  await hit('lobby-start');
  const canvas=page.locator('#battle-board');
  await canvas.waitFor();
  await page.waitForTimeout(160);
  async function point(pos) {
    const {x,y}=Number.isInteger(pos)?config.ships[pos]:pos;
    const {x:left,y:top,width:w,height:h}=await canvas.boundingBox();
    const tall=h>w,pad=w<530?7:12;
    const scale=tall ? Math.min((h-35)/1600,(w-pad)/1000) : Math.min((w-pad)/1600,(h-pad)/1000);
    const dx=(x-800)*scale,dy=(y-500)*scale;
    return [left+w/2+(tall?dy:dx),top+h/2+(tall?-dx:dy)].map(Math.round);
  }
  async function place(pos,shift=false,drag=null) {
    const [x,y]=await point(pos);
    if(touch) return page.touchscreen.tap(x,y);
    if(shift) await page.keyboard.down('Shift');
    const button=shift||drag?'right':'left';
    await page.mouse.move(x,y);
    await page.mouse.down({button});
    if(drag) await page.mouse.move(...await point(drag),{steps:7});
    await page.mouse.up({button});
    if(shift) await page.keyboard.up('Shift');
  }
  async function shot(tag) {
    if(!process.env.SHOTS)return;
    await page.waitForTimeout(130);
    await page.screenshot({path:fileURLToPath(new URL(label+'-'+tag+'.png',captures)),scale:'css',animations:'disabled'});
  }
  async function state() {
    return page.evaluate(()=>{
      const rows=[...document.querySelectorAll('.unit-card')], btn=document.querySelector('[data-act="queue"]');
      return {
        selected:rows.filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>+b.dataset.unit),
        orders:rows.map(b=>b.dataset.order),
        depth:rows.map(b=>+b.dataset.queued),
        queue:btn.disabled?'disabled':btn.getAttribute('aria-pressed'),
        notice:document.querySelector('#battle-notice.show')?.innerText,
        brief:document.querySelector('#compact-order')?.innerText,
        clock:document.querySelector('#clock')?.innerText,
      };
    });
  }
  async function layout() {
    const positions=await Promise.all(config.ships.map((_,i)=>point(i)));
    return page.evaluate(positions=>{
      const box=el=>{
        const {x,y,width,height}=el.getBoundingClientRect();
        return [x,y,width,height].map(Math.round);
      };
      const controls=[...document.querySelectorAll('#deploy-tools button:not([hidden])')];
      const covered=positions.flatMap(([x,y],id)=>{
        const el=document.elementFromPoint(x,y);
        return el.id==='battle-board'?[]:[{id,element:el.closest('button')?.dataset.act || el.className}];
      });
      const clipped=[...document.querySelectorAll('.unit-card small,#compact-order,#battle-notice,.target-text')]
        .filter(el=>el.scrollWidth>el.clientWidth+1 && el.offsetWidth)
        .map(el=>[el.innerText,el.clientWidth,el.scrollWidth]);
      const queue=document.querySelector('[data-act="queue"]');
      const status=document.querySelector('#battle-notice.show');
      const notice=status?box(status):null;
      const gap=(a,b)=>Math.max(a[0]-b[0]-b[2],b[0]-a[0]-a[2],a[1]-b[1]-b[3],b[1]-a[1]-a[3]);
      const spacing=notice?gap(box(queue),notice):null;
      const obstacles=notice?positions.flatMap(([x,y],i)=>gap([x-12,y-12,24,24],notice)<0?[i]:[]):[];
      return {notice,spacing,obstacles,buttons:controls.map(b=>[b.dataset.act,...box(b)]),covered,clipped,
        goal:box(document.querySelector('.target-text')),board:box(document.querySelector('#battle-board'))};
    },positions);
  }
  return {page,label,config,button,hit,point,place,shot,state,layout,touch};
}
