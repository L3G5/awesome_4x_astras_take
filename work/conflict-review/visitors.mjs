// Experiments in isolated copies. Flight already requires trade for visits.
export function visitors(rule) {
  return edit=>{
    if(rule==='control')return
    const change=(from,to)=>edit('campaign/conflict',from,to)
    const action=(from,to)=>edit('campaign/actions',from,to)
    const full=rule==='full'
    change('owned, hostile, known','owned, hostile, relation, known')
    change('!hostile(s,owner,s.worlds[id].owner) && !at(s,id).some(f=>hostile(s,owner,f.owner))',
      'canLand(s.worlds[id].owner) && !at(s,id).some(f=>hostile(s,owner,f.owner))')
    change('  const safe = id=>id !== p.world',
      "  const canLand = host=>host === -1 || host === owner || relation(s,owner,host)?.status === 'trade';\n  const safe = id=>id !== p.world")
    if(full)change('export function refuge(s,owner,from) {\n  const p = s.pending;', 'export function refuge(s,owner,from,p = s.pending) {')
    if(rule==='safe')return
    change('export function autoConflict(s) {',
      `// A change of flag can end a visitor's right of passage. Recall only
// peaceful bystanders. No navy loses ships for a change it did not make.
${full?'export ':''}function recallVisitors(s,w) {
  for (const team of at(s,w.id)) {
    if (relation(s,team.owner,w.owner)?.status !== 'peace') continue;
    const dest = refuge(s,team.owner${full?',undefined,{ world:w.id }':''});
    if (dest === null) continue;
    team.at = dest;
    team.destination = null;
    team.moves = 0;
    if (team.owner === PLAYER) log(s,team.name+' recalled to '+s.worlds[dest].name+' after a border change.','diplomacy',dest);
  }
}

export function autoConflict(s) {`)
    const notify='    for (const other of s.factions) if (known(s,w.id,other.id)) contact(s,winner,other.id);'
    change(notify,'    recallVisitors(s,w);\n'+notify)
    if(full){
      action('import { startConflict }','import { startConflict, recallVisitors }')
      action('      for (const other of s.factions) if (known(s,location.id,other.id))', '      recallVisitors(s,location);\n      for (const other of s.factions) if (known(s,location.id,other.id))')
    }
  }
}
