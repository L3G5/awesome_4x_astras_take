// Check that the untouched control behaves identically to the live ES modules.
import {withVariant,source,changed} from './sandbox.mjs'
import {game} from './measure.mjs'
import assert from 'node:assert/strict'
const production={}
for(const file of Object.keys(source).filter(f=>f.endsWith('.js')&&!f.startsWith('tests/'))) {
  Object.assign(production,await import('../../'+file))
}
await production.initHelm()
production.order=(await import('../balance/style.mjs')).order
const outputs=[]
await withVariant('control',async api=>{
  for(const seed of ['ASTERION','WATCH'])for(const style of ['invest','voyage','guard','quiet','push','march','auto']){
    const options={seed,style,level:'standard',validate:true}
    const live=game(production,production,options)
    const control=game(api,api,options)
    assert.deepEqual(live,control,seed+' '+style)
    outputs.push([seed,style,live.final])
  }
})
assert.deepEqual(changed(),[])
console.log(JSON.stringify({source,outputs},null,2))
