import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {read,hash,manifest,write,here} from './harness.mjs'
import {propose} from './proposed.mjs'
const file='src/campaign/rivals.js'
const ids={...manifest,[file]:hash(propose(read(read('dist/live').trim()+'/'+file)))}
for(const [file,value] of Object.entries(ids))assert.equal(hash(readFileSync(new URL('../../'+file,here))),value,file+' has changed')
let matched=0
for(const [newTag,oldTag] of [['latestHold','finalOnce'],['latestInit','exactOnce']]) {
 const fresh=JSON.parse(read('dist/'+newTag+'.json'))
 for(const key of Object.keys(fresh)) {
   const file=tag=>'dist/'+tag+'-'+key+'.json'
   assert.equal(hash(read(file(newTag))),hash(read(file(oldTag))))
   matched+=fresh[key].n
 }
}
assert.equal(matched,688)
console.log(matched,'individual campaign records match')
write('current.json',ids)
