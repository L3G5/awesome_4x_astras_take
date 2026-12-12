import assert from 'node:assert/strict'
import {writeFileSync,cpSync,mkdtempSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {here,read} from './engine.mjs'
const copy=read('dist/live').trim()+'/'
const state='src/campaign/state.js',employment='src/campaign/employment.js'
if(process.argv.includes('--check')){
 console.log(await timing(new URL(copy,here),true))
}else{
const dir=pathToFileURL(mkdtempSync(fileURLToPath(new URL('dist/preview-',here)))+'/')
cpSync(new URL(copy,here),dir,{recursive:true})
writeFileSync(new URL(state,dir),read(copy+state)
 .replace('// Forecast that sequence without running AI or side effects on the live state.',`// Forecast that sequence without running AI or side effects on the live state.
const finishes = (f,income) => f.research && f.science+income.science>=TECH[f.research].cost ? f.research : null;`)
 .replace('const finishing=f.research && f.science+income.science>=TECH[f.research].cost ? f.research : null;','const finishing=finishes(f,income);')
 .replace('// Estimate against current employment and the current technology, including','// Include any technology due on this turn at current employment, plus')
 .replace('export function workTurns(s,w,remaining) {',`export function workTurns(s,w,remaining,finishing) {
  const f=s.factions[w.owner];
  if (finishing===undefined && (f?.research==='bios' || f?.research==='forge')) {
    finishing=finishes(f,stats(s,w.owner));
  }
  const tech=finishing?[...f.tech,finishing]:f?.tech||[];`)
 .replace('const y=output(s,next);','const y=colonyOutput(next,tech);'))
writeFileSync(new URL(employment,dir),read(copy+employment)
 .replace('workTurns(s,draft,w.project.remaining)','workTurns(s,draft,w.project.remaining,empire.finishing)'))
writeFileSync(new URL('dist/patched',here),fileURLToPath(dir))
console.log(JSON.stringify({before:await timing(new URL(copy,here),false),after:await timing(dir,true)},null,2))
}
async function timing(dir,corrected){
 const g={}
 for(const p of ['work/helm/helm.js',state,employment,'src/campaign/actions.js','src/campaign/turns.js'])Object.assign(g,await import(new URL(p,dir)))
 await g.initHelm()
 const s=g.createCampaign({leader:1}),w=s.worlds[0]
 const ask=c=>assert(g.perform(s,c).ok)
 ask({type:'jump',fleet:2,world:1})
 ask({type:'settle',fleet:2,charter:'learning'})
 ask({type:'research',key:'bios'})
 for(let i=1;i<=4;i++){
  if(i===3)ask({type:'research',key:'forge'})
  if(i===4)ask({type:'build',world:1,key:'lab'})
  assert(g.endTurn(s))
 }
 const card=g.blueprint(s,w,'frigate')
 ask({type:'build',world:0,key:'frigate'})
 const preview=g.staffPreview(s,w)
 assert.equal(preview.empire.finishing,'forge')
 assert.equal(preview.rates.work,15)
 assert.equal(preview.project,corrected?1:2)
 assert.equal(card.turns,corrected?1:2)
 const from=s.turn,remaining=w.project.remaining
 // 58 science banked. Switch one researcher to a clerk and the
 // output in this example still clears 76. A larger change on Iris can delay it.
 const iris=s.worlds[1],base=structuredClone(s)
 const original=g.staffPreview(s,iris)
 const projected=g.staffPreview(s,iris,{focus:'credits'})
 assert.equal(original.project,corrected?1:2)
 assert.equal(projected.project,2)
 assert.equal(projected.empire.finishing,null)
 assert.deepEqual(s,base)
 const credits=structuredClone(s)
 assert(g.perform(credits,{type:'jobs',world:1,plan:{focus:'credits'}}).ok)
 assert(g.endTurn(credits))
 assert.equal(credits.worlds[1].project.key,'lab')
 assert(g.endTurn(s))
 assert.equal(w.project,null)
 assert.equal(iris.project,null)
 return {from,remaining,work:preview.rates.work,buildCard:card.turns,jobs:preview.project,arrived:s.turn,labBalanced:original.project,labCredits:projected.project}
}
