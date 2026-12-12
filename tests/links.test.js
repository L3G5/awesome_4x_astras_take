import test from 'node:test';
import assert from 'node:assert/strict';
import { battleLink, campaignLink, readLink } from '../src/links.js';
import { ADMIRALS, LEVELS } from '../src/campaign/catalog.js';
import { createCampaign } from '../src/campaign/state.js';
import { ARENAS, SKIRMISHES, skirmish } from '../src/battle/scenarios.js';
import { DRILLS } from '../work/drills/drills.js';

test('every preset, trial, patrol and lesson has a shareable start',()=>{
  for(const scenario of [...Object.keys(SKIRMISHES),'patrol'])
    assert.deepEqual(readLink(battleLink(scenario)),{scenario});
  for(const d of DRILLS)
    assert.deepEqual(readLink(battleLink('trials',d.id)),{scenario:'trials',trial:d.id});
  assert.deepEqual(readLink('#learn'),{lesson:true});
});

test('custom battle links keep the exact ship order and random seed',()=>{
  const types=['colony','carrier','cruiser','scout','frigate'];
  for(const arena of Object.keys(ARENAS)) for(let enemy=1;enemy<=4;enemy++) for(let n=1;n<=18;n++) {
    const blue=Array.from({length:n},(_,i)=>types[(3*i+enemy)%5]);
    const red=Array.from({length:19-n},(_,i)=>types[(i+2*n)%5]);
    const custom={blue,red,enemy,arena};
    const link=battleLink('custom',null,custom);
    const shared=readLink(link);
    assert.deepEqual(shared,{scenario:'custom',lineup:custom});
    assert.deepEqual(skirmish(shared.scenario,shared.lineup),skirmish('custom',custom));
  }
});

test('a campaign link contains only the setup and round-trips punctuation and Unicode',()=>{
  assert.deepEqual(readLink('#campaign=15'),{campaign:{seed:'15',leader:0,level:'standard'}});
  for(const level of Object.keys(LEVELS)) for(const leader of ADMIRALS.keys()) {
    const opts={seed:'冬潮 +#&% /? 🌊',leader,level};
    const hash=campaignLink({...opts,turn:6,credits:74,shipName:'Dancer'});
    assert.equal(hash.includes('Dancer'),false);
    assert.deepEqual(readLink(hash),{campaign:opts});
    assert.deepEqual(createCampaign(readLink(hash).campaign),createCampaign(opts));
  }
});

test('incomplete, ambiguous, out-of-range or unknown challenges stay at title',()=>{
  const custom='#battle=custom&field=shadow&blue=fscra&red=s&rival=1';
  for(const hash of ['', '#', '#learn=1','#trial=first','#battle=trials','#battle=first&battle=divide',
    '#battle=first&leader=0','#battle=custom','#battle=constructor','#campaign=+','#campaign=E&level=toString',
    '#campaign=A&admiral=3','#campaign=A&admiral=01','#campaign='+('a'.repeat(33)),
    '#campaign=ABC%0D%0AE','#campaign=ABC%E0','#trial=folio&trial=signal',custom+'&rival=2',
    custom.replace('fscra','s'.repeat(19)),custom.replace('fscra',''),custom.replace('fscra','ffq'),
    custom.replace('shadow','__proto__'),custom.replace('rival=1','rival=0'),custom.replace('rival=1','rival=5')])
    assert.equal(readLink(hash),null,hash);
});
