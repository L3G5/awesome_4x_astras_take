const governor=`  if(id && s.level!=='calm') for(const w of owned(s,id)) {
    const job=w.project, rush=job && SHIPS[job.key];
    if(!rush && w.staff?.focus==='work') return {type:'jobs',world:w.id,plan:{focus:'balanced'}};
    if(!rush || w.staff) continue;
    const now=output(s,w),fast=output(s,w,{focus:'work'});
    if(Math.ceil(job.remaining/fast.work)<Math.ceil(job.remaining/now.work) &&
        f.credits+stats(s,id).credits+fast.credits-now.credits>= (f.alignment ? 25 : 0))
      return {type:'jobs',world:w.id,plan:{focus:'work'}};
  }
`
const muster=`  if(id && s.level!=='calm' && worlds.length===2 && s.turn<=5 &&
     !underway('frigate') && score.military<52 && f.credits>=60){
    const defense=queue('frigate');
    if(defense)return defense;
  }
`
export function alt(mode,s) {
 if(['govern','both','guards','workGuard'].includes(mode)){
  const inject=mode==='guards'||mode==='workGuard'?governor.replace('SHIPS[job.key]',"SHIPS[job.key] && job.key!=='colony'"):governor
  s=s.replace('  if (!f.orders) return null;',inject+'  if (!f.orders) return null;')
 }
 if(['both','muster','workGuard'].includes(mode))s=s.replace('  if (needsArk && canGrow && worlds.length < 4)',muster+'  if (needsArk && canGrow && worlds.length < 4)')
 if(['recover','loss','once'].includes(mode))s=s.replace('  if (needsArk && canGrow && worlds.length < 4)',muster.replace("s.level!=='calm'","s.level==='fierce'").replace('score.military<52',mode==='recover'?'score.military<48':mode==='loss'?'score.military<42':'score.military<52 && s.turn<=3')+'  if (needsArk && canGrow && worlds.length < 4)')
 return s
}
