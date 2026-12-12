// Deterministic frame times for comparison only. The runtime pass uses the
// native animation clock. All actions go through the unmodified buttons.
import assert from 'node:assert/strict';
import {browser,battle} from './browser.mjs';

const tag=process.argv[2]||'original';
const scenarios=process.argv.slice(3);
async function inspect(f) {
  // Compare two disjoint selections at the same tick without changing the
  // camera, mouse cursor or WASM state. Count pixels around each selected
  // ship, clipped to the nearest hull. Report in CSS pixel equivalents.
  const {page}=f;
  const read=async(save=false)=>page.evaluate(save=>{
    const canvas=document.querySelector('#battle-board');
    const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    if(save) {window.referenceFrame=data;return;}
    const old=window.referenceFrame, units=window.check.units();
    const selected=[...document.querySelectorAll('.unit-card[aria-pressed=true]')].map(el=>+el.dataset.unit);
    const {width:w,height:h}=canvas.getBoundingClientRect(),pad=w<530?7:12;
    const tall=h>w,dpr=canvas.width/w;
    const sc=tall ? Math.min((h-35)/1600,(w-pad)/1000) : Math.min((w-pad)/1600,(h-pad)/1000);
    for(const u of units){
      const x=(u.x-800)*sc,y=(u.y-500)*sc;
      u.x=w/2+(tall?y:x);u.y=h/2+(tall?-x:y);
    }
    let white=0;
    for(let i=0;i<data.length;i+=4) if (Math.min(data[i],data[i+1],data[i+2])>=200) white++;
    const pixels=selected.map(id=>{
      const u=units[id];
      let count=0;
      for(let y=Math.round((u.y-43)*dpr);y<(u.y+43)*dpr;y++){
        for(let x=Math.round((u.x-43)*dpr);x<(u.x+43)*dpr;x++){
          const i=(y*canvas.width+x)*4;
          if(Math.max(...[0,1,2].map(c=>Math.abs(data[i+c]-old[i+c])))<60)continue;
          const dist=p=>((x+.5)/dpr-p.x)**2+((y+.5)/dpr-p.y)**2;
          const d=dist(u);
          if(d<43**2&&!units.some(v=>v.alive&&dist(v)<d))count++;
        }
      }
      return Math.round(count/dpr**2);
    });
    return {selectionPixels:pixels,brightArea:Math.round(white/dpr**2)};
  },save);
  await f.hit('wing/1');await f.advance(0);await read(true);
  await f.hit('wing/0');await f.advance(0);
  return read();
}

async function encounter(screen,scenario,reduced) {
  const f=await battle(tag,screen,scenario,{reduced});
  try {
    const report={tag,revision:f.revision,screen,scenario,reduced};
    await f.hit('wing/0');await f.shot('entry');
    const initial=await f.state();
    assert.equal(initial.reduced,reduced);
    await f.hit('pause');await f.advance(165);await f.hit('pause');
    const scene=await f.state();
    assert.equal(scene.tick,165);
    assert.deepEqual(scene.selected,initial.selected);
    Object.assign(report,await inspect(f));
    await f.shot('clash');
    await f.hit('formation','layout/wedge','command/move');
    if(!f.touch) {
      await f.page.mouse.move(...f.point(1090,236));
      await f.shot('preview');
    }
    await f.at(1090,236);
    await f.shot('turn');
    const order=await f.state();
    assert(order.selected.every(id=>order.ships[id].order===1));
    report.slots=order.selected.map(id=>[order.ships[id].tx,order.ships[id].ty].map(Math.round));
    await f.hit('pause');await f.advance(36);await f.hit('pause');
    await f.shot('motion');
    const end=await f.state();
    assert.equal(end.tick,201);
    report.positions=end.selected.map(id=>[end.ships[id].x,end.ships[id].y].map(Math.round));
    console.log(JSON.stringify(report));
  } finally {await f.close();}
}

try {
  for(const screen of ['pc','phone']){
    for(const key of scenarios.length?scenarios:['divide','passage','custom','reduced']) {
      await encounter(screen,key==='reduced'?'custom':key,key==='reduced');
    }
  }
} finally {await browser.close();}
