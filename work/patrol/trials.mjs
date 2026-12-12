import {initHelm} from '../helm/helm.js'
import {newPatrol,afterFight,choose,patrolBattle,DEFAULT_SEED} from './patrol.js'
import {fly} from './plans.mjs'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
await initHelm()
const argv=Object.fromEntries(process.argv.slice(2).map(s=>s.split('=')))
const plans=(argv.plans||'delegate,line,wedge,flank,screen,wings,tack,focus').split(',')
const seeds=argv.n?Array.from({length:+argv.n},(_,i)=>(argv.prefix||'Bell')+'-'+(i+1)):[argv.seed||DEFAULT_SEED]
const fs=['./patrol.js','../helm/helm.wasm','../helm/helm.js','../../src/battle/scenarios.js','../../src/battle/recording.js','./plans.mjs']
const source=Object.fromEntries(fs.map(p=>[p,createHash('sha256').update(readFileSync(new URL(p,import.meta.url))).digest('hex').slice(0,16)]))
const mean=(rows,fn)=>+(rows.reduce((v,r)=>v+fn(r),0)/rows.length).toFixed(2)
const victories=rows=>rows.filter(r=>r?.outcome==='victory')
const survivors=r=>r.ships.filter(u=>u.hp>0)
const damage=r=>survivors(r).reduce((v,u)=>v+u.maxHp-u.hp,0)
function fight(s,plan) {
  if(!s)return null
  const action=plan.includes('/')?plan.split('/')[s.leg-1]:plan
  return afterFight(s,fly(patrolBattle(s),action))
}
function option(s,id,plan){ return s?.phase==='choice'?fight(choose(s,id),plan):null }
function trials(seed,plan){
  const start=fight(newPatrol(seed),plan)
  const yard=option(start,'yard',plan),escort=option(start,'escort',plan)
  const yr=option(yard,'refit',plan),yp=option(yard,'pilots',plan)
  const er=option(escort,'refit',plan),ep=option(escort,'pilots',plan)
  return {start,yard,yr,yp,escort,er,ep}
}
function compact(row){return Object.values(row).map(r=>!r?'·':r.outcome==='victory'?String(survivors(r).length):r.outcome==='draw'?'=':'-').join('')}
const totals={},records={}
for(const plan of plans) {
  const rows=seeds.map(seed=>{
    const t=trials(seed,plan)
    const r=records[seed]??={}
    r[plan]=compact(t)
    return t
  })
  const summary=totals[plan]={}
  for(const key of Object.keys(rows[0])) {
    const played=rows.map(x=>x[key]).filter(Boolean),wins=victories(played)
    summary[key]={n:played.length,w:wins.length,draw:played.filter(r=>r.outcome==='draw').length,
      alive:mean(wins,r=>survivors(r).length),damage:mean(wins,damage),
      home:mean(wins,r=>survivors(r).filter(u=>u.uid<=6).length),
      time:mean(played,r=>r.reports.at(-1).seconds)}
  }
  console.error(plan,Object.values(summary).map(s=>s.w).join(' '))
}
console.log(JSON.stringify({source,seeds,plans,totals,records},null,2))
