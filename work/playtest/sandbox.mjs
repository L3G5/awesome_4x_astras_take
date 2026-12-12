// Read one snapshot. Every candidate imports its own code, simulation and save
// checker from a fresh, private folder below work/playtest.
import {readFileSync,mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {join,dirname} from 'node:path'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {modify} from './rules.mjs'
import {proposal} from './proposal.mjs'

const files=['src/battle/scenarios.js','src/battle/recording.js','work/helm/helm.js','work/helm/helm.wasm',
  'work/saves/check.js','work/balance/style.mjs','tests/campaign.test.js',
  ...['actions','atlas','catalog','conflict','networks','rivals','state','turns','voyages'].map(n=>'src/campaign/'+n+'.js')]
const here=fileURLToPath(new URL('.',import.meta.url))
const load=()=>Object.fromEntries(files.map(f=>[f,readFileSync(join(here,'../..',f),f.endsWith('wasm')?undefined:'utf8')]))
const live=load()
const original={...live}
// After integration, pass before=1 to reconstruct the comparison in memory.
// Default runs always take current production files as the control.
export const historical=process.argv.includes('before=1')
if(historical) {
  if(original['src/campaign/rivals.js'].includes('function canChallenge('))proposal(original,true)
  const file='src/campaign/actions.js'
  original[file]=original[file].replace('shared && w.owner !== id &&','shared && w.owner === -1 &&')
}
const hash=x=>createHash('sha256').update(x).digest('hex').slice(0,16)
const fingerprint=tree=>Object.fromEntries(files.map(f=>[f,hash(tree[f])]))
export const source=fingerprint(original)
export const changed=()=>files.filter(f=>hash(loadOne(f))!==hash(live[f]))
const loadOne=f=>readFileSync(join(here,'../..',f))
export const harness=()=>Object.fromEntries(['sandbox.mjs','rules.mjs','measure.mjs','run.mjs','players.mjs','proposal.mjs'].map(f=>[f,hash(readFileSync(join(here,f)))]))

export async function withVariant(name,test,{patch=false}={}) {
  const dir=mkdtempSync(join(here,'.test-'))
  try {
    const tree={...original}
    const base=name.replace(/\+recall$/,'')
    if (base==='proposal') {
      if(!tree['src/campaign/rivals.js'].includes('function canChallenge('))proposal(tree)
    } else if (base!=='control') modify(tree,base)
    if (name.endsWith('+recall')) {
      const file='src/campaign/actions.js'
      tree[file]=tree[file].replace('shared && w.owner === -1 &&','shared && w.owner !== id &&')
      assert(tree[file].includes('shared && w.owner !== id &&'))
    }
    if (name==='control') assert.deepEqual(fingerprint(tree),source)
    let delta=''
    for(const file of files) {
      const target=join(dir,file)
      mkdirSync(dirname(target),{recursive:true})
      writeFileSync(target,tree[file])
      if (patch && original[file]!==tree[file]) {
        const predecessor=join(dir,'original.js')
        writeFileSync(predecessor,original[file])
        const p=spawnSync('diff',['-u','--label','a/'+file,'--label','b/'+file,predecessor,target],{encoding:'utf8',timeout:5000})
        assert.equal(p.status,1)
        delta+=p.stdout
      }
    }
    if (patch) process.stdout.write(delta)
    const api={}
    for(const file of files.filter(f=>f.endsWith('.js')&&!f.startsWith('tests/'))) {
      Object.assign(api,await import(pathToFileURL(join(dir,file))))
    }
    await api.initHelm()
    api.order=(await import(pathToFileURL(join(dir,'work/balance/style.mjs')))).order
    const altered=files.filter(f=>original[f]!==tree[f])
    return await test(api,Object.fromEntries(altered.map(f=>[f,hash(tree[f])])),dir)
  } finally {
    rmSync(dir,{recursive:true,force:true})
  }
}
