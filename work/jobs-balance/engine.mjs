import {readFileSync,writeFileSync,cpSync,mkdtempSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
export const here=new URL('.',import.meta.url)
export const read=path=>readFileSync(new URL(path,here),'utf8')
export const hash=text=>createHash('sha256').update(text).digest('hex').slice(0,16)
export async function engine(file='original.js') {
 const live=file==='live'
 const start=new URL(read(live?'dist/live':'dist/root').trim()+'/',here)
 const dir=pathToFileURL(mkdtempSync(fileURLToPath(new URL('dist/run-',here)))+'/')
 cpSync(start,dir,{recursive:true})
 const change=(file,fn)=>{
   const path=new URL('src/campaign/'+file+'.js',dir)
   const old=readFileSync(path,'utf8'),updated=fn(old)
   assert.notEqual(updated,old)
   writeFileSync(path,updated)
 }
 const load=path=>import(new URL(path,dir))
 const model=live?readFileSync(new URL('src/campaign/workforce.js',start),'utf8'):file?read(file):null
 if(model&&!live){
   writeFileSync(new URL('src/campaign/population.js',dir),model)
   change('state',s=>{
     const i=s.indexOf('export function output('),j=s.indexOf('export function pactYield(')
     assert(i>0&&j>i)
     return `import {colonyOutput} from './population.js'\n`+s.slice(0,i)+`export const output=(s,w)=>colonyOutput(w,s.factions[w.owner]?.tech||[]);\n`+s.slice(j)
       .replace('const y=output(s,w);','const y=finishing?colonyOutput(w,[...f.tech,finishing]):output(s,w);')
       .replace("y.work+(finishing==='forge'?3:0)",'y.work')
       .replace("y.growth*(finishing==='bios'?2:1)",'y.growth')
   })
   change('actions',s=>`import {validStaff} from './population.js'\n`+s.replace("    case 'research': {",`    case 'jobs':
      if(!w || w.owner!==id || !validStaff(w,action.plan))return fail('Invalid jobs')
      w.staff=structuredClone(action.plan)
      return success('Jobs updated.')
    case 'research': {`))
   change('turns',s=>`import {reassign} from './population.js'\n`+s.replace('w.project = null;', 'w.project = null; reassign(w);').replace('w.growth -= 100; w.pop++;','w.growth -= 100; w.pop++; reassign(w);'))
   change('conflict',s=>s.replace('w.owner = winner;', 'delete w.staff; w.owner = winner;'))
 }
 change('turns',s=>s.replace('function economy(s) {','function economy(s) {\n  globalThis.audit.before(s);')
   .replace('if(ship.post) service(s,\'retired\'','globalThis.audit.unpaid(id,ship); if(ship.post) service(s,\'retired\'')
   .replace('  economy(s);','  economy(s); globalThis.audit.after(s);'))
 const h=await load('work/helm/helm.js')
 await h.initHelm()
 const game={}
 for(const file of ['state','actions','turns','conflict','catalog',...(model?[live?'workforce':'population']:[])])Object.assign(game,await load('src/campaign/'+file+'.js'))
 Object.assign(game,await load('work/balance/style.mjs'),await load('work/saves/check.js'))
 return {...game,model:model?hash(model):'passive'}
}
