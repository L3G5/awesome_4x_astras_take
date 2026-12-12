import {trial,combine,readChanges} from './isolated.mjs'
import {here} from './core.mjs'
const root=new URL('../../',here)
async function check(dir,old=false){
 process.env.ECONOMY_CONTROL=old?'1':'0'
 await import(new URL('tests/networks.test.js',dir))
 await import(new URL('work/economy/checks.mjs',dir))
}
if(process.argv.includes('--live'))await check(root)
else{
 await check(root,true)
 const fees=readChanges('fees'),slots=readChanges('slots')
 await trial(combine(fees,slots),dir=>check(dir))
 for(const [name,edits] of Object.entries({fees,slots}))await trial(edits,()=>{},name)
}
