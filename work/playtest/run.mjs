import {withVariant,source,harness,changed,historical} from './sandbox.mjs'
import {game,summarize} from './measure.mjs'
import assert from 'node:assert/strict'
const args=Object.fromEntries(process.argv.slice(2).map(item=>item.split('=')))
const names=(args.names||'control').split(','),profiles=(args.styles||'invest,voyage,push,auto').split(',')
const levels=(args.levels||'standard').split(',')
const defaultSeeds=['ASTERION','ODYSSEY','WATCH','0','1','2','3','4','5','6','7','8']
const seeds=args.seeds?args.seeds.split(','):args.n?Array.from({length:+args.n},(_,i)=>(args.prefix||'Delta')+'-'+(i+1)):defaultSeeds
const observed={node:process.version,source,historical,harness:harness(),seeds,profiles,levels,variants:{}}
await withVariant('control',async baseline=>{
  for(const name of names) {
    const variant=observed.variants[name]={}
    async function test(api,deltas) {
      variant.files=deltas
      if(args.patch) return
      for(const level of levels) for(const style of profiles) {
        const results=seeds.map(seed=>game(api,baseline,{seed,style,level,trace:!!args.trace,validate:!!args.validate}))
        const summary=summarize(results)
        const details=args.details?results:undefined
        variant[level+'/'+style]={summary,details}
        const q=summary
        console.error(name,level[0],style,'W',q.wins+'/'+q.n,'T',q.turn,'battle',q.battle,'big',q.prompt,'near',q.near,'invasions',q.invasions,'held',q.held,'fleet',q.fleetDefense,'flips',q.instant+'/'+q.repeated,'race',q.starts+'/'+q.attacked,'checks',q.overlap)
      }
    }
    if(name==='control') await test(baseline,{})
    else await withVariant(name,test,{patch:!!args.patch})
  }
})
observed.sourceChanged=changed()
if(!args.patch)console.log(JSON.stringify(observed))
if(observed.sourceChanged.length)console.error('Changed during run', observed.sourceChanged)
