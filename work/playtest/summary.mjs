// Emit a compact cross-strategy table from any saved comparison.
import {readFileSync} from 'node:fs'
const file=process.argv[2]||'holdout.json'
const report=JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8'))
const groups=[
  ['peaceful',['invest','guard','voyage']],
  ['military',['auto','push','march']],
  ['trade only',['quiet']],
]
const rows=[]
for(const [name,variants] of Object.entries(report.variants)) {
  for(const level of report.levels) for(const [group,profiles] of groups) {
    const data=profiles.map(style=>variants[level+'/'+style]?.summary).filter(Boolean)
    if(!data.length)continue
    const total=key=>data.reduce((n,r)=>n+r[key],0)
    const mean=key=>+(total(key)/data.length).toFixed(2)
    const row={name,level,group,n:total('n'),wins:total('wins'),attacked:total('attacked'),held:total('held'),
      invasions:total('invasions'),rapid:total('repeated'),instant:total('instant'),
      battles:mean('battle'),offers:mean('prompt'),close:mean('near'),turn:mean('turn'),overlap:total('overlap')}
    if('chains' in data[0]) Object.assign(row,{chains:total('chains'),loop:total('loop'),max:Math.max(...data.map(r=>r.longest)),burst:total('burst')})
    rows.push(row)
  }
}
if(process.argv.includes('--json'))console.log(JSON.stringify(rows))
else console.table(rows)
