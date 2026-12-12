import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCampaign } from '../src/campaign/state.js';
import { victoryCheck, standings } from '../src/campaign/turns.js';
import { decidingMoment } from '../src/campaign/finale.js';
import { territories } from '../src/galaxy/territory.js';

test('no navy or battle is required to explain a simultaneous finish',()=>{
  const s=createCampaign();
  for(const id of [0,1]) {
    s.factions[id].alignment=5;
    for(let i=0;i<3;i++){
      const w=s.worlds[id*7+i];
      w.owner=id;w.pop=4;w.buildings.push('beacon');
    }
  }
  s.factions[1].marks=7;
  victoryCheck(s);
  const r=standings(s);
  assert.equal(s.victory.winner,1);
  const text=decidingMoment(s);
  assert.match(text,/5\/5 alignment with beacons at Veyra/);
  assert.match(text,/Two empires finished together/);
  assert.ok(text.includes(r[0].score+' to '+r[1].score));
});
test('the same turn 40 standings that decide Legacy explain its tiebreak',()=>{
  const s=createCampaign();
  s.turn=40;
  victoryCheck(s,true);
  assert.equal(s.victory.reason,'Legacy');
  assert.match(decidingMoment(s),/Turn 40/);
  const a={id:0,score:310,capitals:2}, b={id:1,score:310,capitals:1};
  s.victory.winner=0;
  assert.match(decidingMoment(s,[a,b]),/more capitals/);
  b.capitals=2;
  assert.match(decidingMoment(s,[a,b]),/order favored Concord/);
});

test('a common border disappears only between two charted colonies of the same power',()=>{
  const a={id:1,owner:1,x:-140,y:0}, b={id:2,owner:1,x:140,y:0};
  const neighbors=territories([a,b]);
  assert.equal(neighbors.length,2);
  for(const r of neighbors) assert.equal(r.vertices.filter(v=>v.shared).length,1);
  b.owner=2;
  const separate=territories([a,b]);
  for(const r of separate) assert.ok(r.vertices.every(v=>!v.shared && Math.abs(v.x)>=5.99));
  b.owner=-1;
  assert.equal(territories([a,b]).length,1);
  assert.ok(territories([a])[0].vertices.some(v=>v.x>50));
});
