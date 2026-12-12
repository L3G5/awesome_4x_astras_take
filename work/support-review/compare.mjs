import {play,scenarios,summarize} from './trials.mjs'
import {engine,seeds,write} from './harness.mjs'
import {response} from './prep.mjs'
const [mode,list='group,groupBare,convoy,industry,escorted,invest',n=32,start=0,level='standard',tag=mode]=process.argv.slice(2)
const out={},g=await engine(response(mode))
for(const key of list.split(',')){
 const rows=seeds(+n,+start).map(seed=>play(g,seed,scenarios[key],level))
 const result=out[key]=summarize(rows)
 console.log(mode,key,result.w,result.turn,result.fights,result.flips,result.unpaid)
 write('dist/'+tag+'-'+key+'.json',rows)
}
write('dist/'+tag+'.json',out)
