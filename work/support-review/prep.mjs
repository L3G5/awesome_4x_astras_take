import {propose} from './proposed.mjs'
import {alt} from './alt.mjs'
const rule=`// Respond to a credible fleet on sensors near the capital. Count fleets
// sharing one departure point together. Respect trade and protected borders.
function emergency(s,id) {
  if (!id || s.level==='calm') return;
  const w=s.worlds[id*7],f=s.factions[id];
  if (w.owner!==id || !w.buildings.includes('yard')) return;
  const crew=focus=>({type:'jobs',world:w.id,plan:{focus}});
  if (w.staff?.focus==='work' && !w.project) return crew('balanced');
  if (w.project && !['frigate','cruiser','carrier','bastion'].includes(w.project.key)) return;
  const near=pathsFrom(s,w.id);
  const pressure=Math.max(0,...new Set([...near,...near.flatMap(n=>pathsFrom(s,n))].filter(n=>n!==w.id && sensor(s,n,id))
    .map(n=>at(s,n).reduce((sum,t)=>{
      if (t.owner===id || t.owner===WARDENS || !isArmed(t)) return sum;
      const r=relation(s,id,t.owner);
      return r.status!=='trade' && r.truce<=s.turn+1 ? sum+power(t):sum;
    },0))));
  const home=at(s,w.id).filter(t=>t.owner===id && isArmed(t)).reduce((n,t)=>n+power(t),0);
  if (pressure<30 || pressure<=home) return;
  const spare=f.credits+stats(s,id).credits-(f.alignment?25:0);
  if (!w.project && spare>=26 && !blueprint(s,w,'frigate',id).reason)
    return {type:'build',world:w.id,key:'frigate'};
  if (w.project && !w.staff) {
    const now=output(s,w), fast=output(s,w,{focus:'work'});
    if (Math.ceil(w.project.remaining/fast.work)<Math.ceil(w.project.remaining/now.work) &&
        spare+fast.credits-now.credits>=0) return crew('work');
  }
}

`
export function response(mode){
 if(mode==='stock')return {}
 if(mode==='proposal'||mode==='extended')return {rivals:s=>propose(s,mode==='proposal'?3:5)}
 if(['govern','muster','both','guards','workGuard','recover','loss','once'].includes(mode))return {rivals:s=>alt(mode,s)}
 return {rivals:s=>{
   let source=rule
   if(mode==='war')source=source.replace("r.status!=='trade' && r.truce<=s.turn+1","r.status==='war'")
   if(mode==='noJobs')source=source.slice(0,source.indexOf('  if (w.project && !w.staff)'))+'}\n\n'
   if(mode==='workOnly')source=source.replace('if (!w.project && spare>=26','if (false && !w.project && spare>=26')
   return s.replace('export function nextOrder(',source+'export function nextOrder(')
     .replace("  if (!f.orders) return null;","  const defense=emergency(s,id);\n  if(defense) return defense;\n  if (!f.orders) return null;")
 }}
}
