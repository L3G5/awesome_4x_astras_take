// All experiments use disposable copies. Campaign saves and modules stay in .cache/.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {dirname} from 'node:path'
import {fileURLToPath} from 'node:url'

export const file=name=>new URL(name,import.meta.url)
export const cache=name=>file('.cache/'+name)
export const save=(name,data)=>writeFileSync(cache(name+'.json'),JSON.stringify(data,null,2)+'\n')
export const load=name=>JSON.parse(readFileSync(cache(name+'.json')))
export const policies={invest:[1,1],voyage:[2,0],push:[0,0],auto:[0,0]}

export async function sandbox(variant='stock',patch=(k,x)=>x) {
  const source=variant==='stock' ? file('../../') : cache('stock/'), target=cache(variant+'/')
  const names=[...readdirSync(new URL('src/campaign/',source)).filter(k=>k.endsWith('.js')).map(k=>'src/campaign/'+k),
    'src/battle/scenarios.js','src/battle/recording.js', ...readdirSync(new URL('work/helm/',source)).filter(k=>k.endsWith('.wasm')).map(k=>'work/helm/'+k),'work/helm/helm.js',
    'work/balance/style.mjs','work/saves/check.js']
  const digest=createHash('sha256')
  for(const path of names) {
    const dest=new URL(path,target), bytes=readFileSync(new URL(path,source))
    mkdirSync(dirname(fileURLToPath(dest)),{recursive:true})
    digest.update(bytes)
    const body=path.endsWith('.wasm')?bytes:patch(path,bytes.toString())
    writeFileSync(dest,body)
  }
  const mod=name=>import(new URL(name,target))
  await (await mod('work/helm/helm.js')).initHelm()
  const {order}=await mod('work/balance/style.mjs')
  const {assertCampaign}=await mod('work/saves/check.js')
  const campaign=Object.assign({},...await Promise.all(
    ['state','turns','actions','atlas','catalog','conflict','voyages'].map(k=>mod('src/campaign/'+k+'.js'))))
  return {...campaign,order,assertCampaign,digest:digest.digest('hex').slice(0,16)}
}
export function standard(g,s,style,choice=policies[style][1]) {
  const v=g.voyageStatus(s)
  if(!v.v && s.turn>=2) return {type:'promise',choice}
  if(v.ready) {
    const options=g.candidates(s)
    const t=options.find(o=>v.route.kind==='world'?o.id!==0:o.type==='frigate') || options[0]
    if(t) return {type:'appoint',target:t.id}
  }
  return g.order(s,style)
}
export function run(g,s,style,options={}) {
  let n=0,turn
  const battles=[],steps=[]
  while(!s.victory) {
    assert(++n<1600)
    if(s.pending) {
      const result=g.autoConflict(s)
      battles.push({turn:s.turn,world:result.world,win:result.ourVictory,captured:result.captured})
      continue
    }
    if(s.report) {g.dismissReport(s);continue}
    assert.equal(s.phase,'player')
    if(turn!==s.turn) {
      turn=s.turn
      options.onTurn?.(s)
    }
    const a=options.before?.(s)??standard(g,s,style,options.choice)
    if(!a){assert(g.endTurn(s));continue}
    const result=g.perform(s,a)
    assert(result.ok,result.message)
    steps.push({turn:s.turn,...a})
    if(!s.pending) g.victoryCheck(s)
  }
  g.assertCampaign(s)
  return {seed:s.seed,style,...s.victory,battles,steps}
}
