import {readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

export const root = new URL('../../',import.meta.url)
export const sources=['work/helm/helm.wasm','work/helm/helm.js','work/saves/check.js','work/balance/style.mjs','work/playtest/players.mjs',
  'src/battle/scenarios.js','src/battle/recording.js',...readdirSync(new URL('src/campaign/',root)).filter(n=>n.endsWith('.js')).map(n=>'src/campaign/'+n)]
export const hash=data=>createHash('sha256').update(data).digest('hex').slice(0,16)
export const fingerprints=(base=root)=>Object.fromEntries(sources.map(p=>[p,hash(readFileSync(new URL(p,base)))]))
export async function load(base=root){
  const api={}
  for(const p of sources.filter(p=>!p.endsWith('.wasm')))Object.assign(api,await import(new URL(p,base)))
  await api.initHelm()
  return api
}

export const copy=s=>JSON.parse(JSON.stringify(s))
export function campaign(api,params,inspect,onTurn) {
  const {style,seed,level}=params
  const s=api.createCampaign({leader:api.styles[style],seed,level})
  for(let i=0;i<1000;i++){
    if(s.victory){api.assertCampaign(s);return s}
    if(s.report){api.dismissReport(s);continue}
    if(s.pending) {
      if(inspect?.(s))return s
      api.autoConflict(s)
      continue
    }
    if(onTurn?.(s))return s
    const command=api.decide(api,s,style,api)
    if(command) {
      const result=api.perform(s,command)
      assert(result.ok,JSON.stringify({params,command,result}))
    }else assert(api.endTurn(s))
  }
  throw new Error('Turn did not complete')
}
