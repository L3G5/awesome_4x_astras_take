import test from 'node:test';
import assert from 'node:assert/strict';
import { HEIGHT, WIDTH, FORMATIONS, initHelm, createBattleSync } from '../work/helm/helm.js';
import { ARENAS, SKIRMISHES, skirmish } from '../src/battle/scenarios.js';
import { createOrders } from '../work/orders/waypoints.js';

await initHelm();

const mixed=[...SKIRMISHES.divide.blue,...Array(12).fill('frigate')];
const geometry=(arena,blue)=>skirmish('custom',{arena,blue,red:['colony'],enemy:2});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

for(const arena of Object.keys(ARENAS)) {
  test(arena+' destinations are legal and match preview, including groups aimed at rocks',()=>{
    for(const blue of [['scout','frigate','cruiser'],SKIRMISHES.passage.blue,mixed,Array(18).fill('cruiser')]) {
      const sim=createBattleSync(geometry(arena,blue));
      const ids=blue.map((_,i)=>i);
      const targets=[{x:0,y:0,heading:.74},{x:800,y:500},{x:WIDTH,y:HEIGHT},...sim.rocks,...sim.points];
      for (const formation of FORMATIONS) for(const {x,y,heading} of targets) {
        const command=formation==='line'?'attackMove':'move';
        const order={x,y,heading,formation};
        const preview=sim.preview(ids,command,order);
        assert.equal(preview.length,blue.length);
        assert.equal(sim.order(ids,command,order),blue.length);
        const taken=[];
        for(const p of preview) {
          const u=sim.ships[p.id];
          assert.equal(u.tx,p.x);
          assert.equal(u.ty,p.y);
          assert.ok(p.x>=u.r && p.x<=WIDTH-u.r && p.y>=u.r && p.y<=HEIGHT-u.r);
          for(const rock of sim.rocks) assert.ok(distance(p,rock)>=u.r+rock.r-.001);
          for(const q of taken) assert.ok(distance(p,q)>=u.r+sim.ships[q.id].r-.001);
          taken.push(p);
        }
      }
    }
  });
}

test('a queued return passage through Drift belt completes for the whole Column',()=>{
  const cfg=geometry('shadow',mixed);
  Object.assign(cfg.ships.at(-1),{x:1570,y:962,speed:0,damage:0,hp:100000});
  cfg.ai=[true,false];
  const sim=createBattleSync(cfg);
  const orders=createOrders(sim);
  const fleet=mixed.map((_,i)=>i);
  const outward={x:1360,y:500,formation:'column',heading:0};
  const home={x:220,y:500,formation:'column',heading:Math.PI};
  orders.order(fleet,'move',outward);
  assert.equal(orders.append(fleet,'move',home),18);
  orders.step(90);
  for(const id of fleet) {
    const u=sim.ships[id];
    assert.equal(orders.depth(id),0);
    assert.ok(u.x<700 && Math.hypot(u.x-u.tx,u.y-u.ty)<=2*u.r,'ship '+id+' should be near its final slot');
  }
});

test('an impossible formation leaves the previous orders intact',()=>{
  const cfg=geometry('breach',mixed);
  cfg.rocks=[{x:800,y:500,r:2000}];
  const sim=createBattleSync(cfg);
  const orders=createOrders(sim);
  const fleet=mixed.map((_,i)=>i);
  assert.equal(orders.order(fleet,'hold'),18);
  const before=structuredClone(sim.ships);
  const order={x:800,y:500,formation:'wedge'};
  assert.deepEqual(sim.preview(fleet,'move',order),[]);
  assert.equal(orders.order(fleet,'move',order),0);
  assert.ok(orders.error);
  assert.deepEqual(sim.ships,before);
});
