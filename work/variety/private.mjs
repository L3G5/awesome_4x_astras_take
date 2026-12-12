import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {file,cache,sandbox} from './lab.mjs'

export async function privateBuild(name='trial',rule='passage') {
  const g=await sandbox(name,(path,original)=>{
    if(path!=='src/campaign/actions.js') return original
    assert(['passage','wide','frontier'].includes(rule))
    const source=rule==='frontier'?'frontier':'passage'
    let helper=readFileSync(file(source+'.js'),'utf8').replaceAll('../../src/campaign/','./')
    if(rule==='wide') helper=helper.replace('course.length<3','course.length<2')
    writeFileSync(cache(name+'/src/campaign/study-lane.js'),helper)
    // Replace the shipped rule when rerunning the alternatives on later builds.
    original=original.replace(/^    case 'passage':.*$/m,'')
    const marker='switch (action.type) {'
    const move='const { next,cost } = preview;'
    assert(original.includes(marker) && original.includes(move))
    return `import {passage as openStudyLane} from './study-lane.js';
let report = () => {};
export function observe(fn) { report = fn; }
`+original.replace(marker,marker+`
    case 'passage': return id===PLAYER ? openStudyLane(s,action.from,action.to) : fail('Unavailable');
    // Lab control only. Separate the effects of the order from the new lane.
    case 'spend': if(id!==PLAYER || !c.orders) return fail('Unavailable'); c.orders--; return success('Spent');
    `).replace(move,move+' report(s,fleet,next);')
  })
  const {offers}=await import(cache(name+'/src/campaign/study-lane.js'))
  return {...g,offers}
}
