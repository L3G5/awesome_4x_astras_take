import assert from 'node:assert/strict'
import {writeFileSync,readdirSync} from 'node:fs'
import {hash,read,here} from './engine.mjs'
const data=name=>JSON.parse(read('dist/'+name+'.json'))
const root=read('dist/live').trim()+'/src/campaign/'
const files=Object.fromEntries(readdirSync(new URL(root,here)).filter(x=>x.endsWith('.js')).map(x=>[x,hash(read(root+x))]))
const counts={}
for(const [tag,left,right] of [['live','opening','industrial'],['livehold','test','testmore']]){
 const expected=Object.assign({},data(left).profiles,data(right).profiles)
 for(const [k,v] of Object.entries(data(tag).profiles)){
   const prior=expected[k]
   for(const [i,c] of v.entries()){
     assert.deepEqual(c,prior[i],tag+' '+k+' #'+i)
   }
   counts[k]=(counts[k]||0)+v.length
 }
}
assert.deepEqual(data('livecases'),JSON.parse(read('cases.json')))
writeFileSync(new URL('integration.json',here),JSON.stringify({files,matched:counts,cases:true},null,2)+'\n')
console.log(counts)
