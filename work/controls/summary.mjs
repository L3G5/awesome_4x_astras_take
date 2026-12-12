import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {build,cache,save} from './browser.mjs'
const read=name=>{
  const raw=JSON.parse(readFileSync(cache(name+'.json')))
  assert.deepEqual(raw.build,build)
  return raw
}
const keys=read('keyboard')
const keyboard=Object.fromEntries(keys.entries.map(x=>[x.step,x.values]))
const engagements=read('encounter').cases
const repeated=read('repeats').results
const phones=read('phone').cases
const campaigns=read('replace').rows
const count=(cases,fn)=>cases.filter(fn).length
const found=(cases,name)=>cases.find(c=>c.label===name).info
const summary={
  build,chromium:keys.version,
  tabsToProspects:keyboard['campaign prospects'][0].tabs,
  tabsToSettle:keyboard['campaign settle/2'][0].tabs,
  tabsToDaybreak:keyboard['school unit/1'][0].tabs,
  spaceWithHoldFocused:keyboard['after Space'][0].order,
  repeatEnterFocus:found(engagements,'Enter repeated').focus.key,
  motionFollowsOS:keyboard['OS changed'][0].css&&keyboard['next visit'][0].css,
  engageRepeats:repeated.length,
  unexpectedResolutions:count(repeated,r=>r.battles),
  choiceStillOpen:count(repeated,r=>r.screen==='map'&&r.pending===3&&r.dialog[0]==='Battle of Seraph'),
  unintendedRetreats:count(engagements,c=>c.label.endsWith('double command')&&c.info[3].includes('retreat')),
  overlappingNav:count(engagements,c=>c.label.endsWith('label overlap')&&c.info.length),
  touchMistakes:count(phones,c=>c.label.endsWith('-drag')&&c.info.orders.includes('move')),
  colonies:count(phones,c=>c.label.endsWith('-colony')&&c.info[1]===0),
  schoolReady:count(phones,c=>c.label.endsWith('-ready')&&c.info.guide?.startsWith('Begin.')),
  savesPreserved:count(campaigns,c=>c.preserved),
  errors:[...engagements,...repeated,...phones,...campaigns].filter(c=>c.error||c.label?.endsWith('obstacle')),
}
save('summary',summary)
console.log(summary)
assert(!summary.errors.length)
