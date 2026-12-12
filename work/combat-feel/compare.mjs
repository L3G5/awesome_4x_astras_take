import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('./local/'+name+'.jsonl',import.meta.url),'utf8').trim().split('\n').map(JSON.parse);
const old=read('original'),updated=read('candidate');
assert.equal(updated.length,8);
assert.equal(old.length,updated.length);
for(const [i,a] of old.entries()) {
  const b=updated[i];
  for(const key of ['screen','scenario','reduced','slots','positions']) assert.deepEqual(a[key],b[key]);
  const {screen,scenario,reduced,slots,positions}=a;
  console.log(JSON.stringify({screen,scenario,reduced,original:a.selectionPixels,candidate:b.selectionPixels,slots,positions}));
}
