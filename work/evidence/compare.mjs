import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {assertCampaign} from '../saves/check.js';
const data=name=>readFileSync(new URL('dist/'+name,import.meta.url));
const runs={};
for(const policy of ['alloy','growth']) {
  const [pc,touch]=['desktop','touch'].map(platform=>JSON.parse(data(platform+'-'+policy+'.json')));
  for(const field of ['buildNo','log','actions','report','ending','battles','issues']) assert.deepEqual(pc[field],touch[field]);
  assert.deepEqual(pc.issues,[]);
  runs[policy]=pc;
}
const {alloy,growth}=runs;
assert.deepEqual(alloy.log.slice(0,9),growth.log.slice(0,9));
assert.deepEqual(alloy.battles,growth.battles);
assert.deepEqual(alloy.ending,growth.ending);
assert.equal(alloy.buildNo,growth.buildNo);
for(const [run,t] of [[alloy,15],[growth,16]]) {
  assert.deepEqual(run.actions.filter(([,a])=>a==='commission/2/beacon'),[[t,'commission/2/beacon']]);
  assert.equal(run.log.at(-1).alignment[0],5);
}
const tie=data('desktop-growth-tie.json.gz');
assert.deepEqual(tie,data('touch-growth-tie.json.gz'));
const check=assertCampaign(JSON.parse(gunzipSync(tie)));
assert.equal(check.turn,21);
assert.equal(check.admiral.voyage.name,'Daybreak');
const result={
  build:alloy.buildNo,admiral:'Mara Voss',difficulty:'Commander',seed:'ASTERION',
  views:['desktop','touch'].map(v=>JSON.parse(data(v+'-alloy.json')).viewport),
  sameBattles:alloy.battles,epilogue:alloy.ending,
  columns:['turn','credits','alloy','science','Tallis population','Concord','Veyr','Khar','Choir'],
};
for(const [policy,record] of Object.entries(runs)) result[policy]={
  interactions:record.actions.length,report:record.report,
  turns:record.log.map(r=>[r.turn,r.credits,r.alloy,r.science,r.tallis,...r.alignment]),
};
const target=name=>new URL(name,import.meta.url);
writeFileSync(target('pair.json'),JSON.stringify(result,null,2).replace(/\[\s*(\d+(?:,\s*\d+){8})\s*\]/g,(_,nums)=>'['+nums.replace(/\s+/g,' ')+']')+'\n');
writeFileSync(target('tie.json.gz'),tie);
console.log('Both pairs matched throughout. Verified the turn 21 save and recorded the two timelines.');
