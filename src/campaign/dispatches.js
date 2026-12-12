// Store the auto-delegation flag on each archived outcome so that a second
// interrupt, full-screen battle or reload cannot discard a skipped result.
export function debrief(s) {
  const phaseTurn = s.phase==='rivals'||s.victory ? s.turn : s.turn-1;
  const reports=s.battles.filter(r=>r.turn===phaseTurn && r.defense);
  const minor=reports.filter(r=>r.unattended);
  if (!minor.length) return null;
  const lost=reports.filter(r=>r.captured && r.winner===1 &&
    r.ships.some(u=>u.owner===0 && u.fleet===null)).map(r=>r.name);
  const brief=lost.length>2 ? lost.length+' colonies lost' :
    lost.length?lost.join(' and ')+' lost':minor.length+(minor.length===1?' defense':' defenses')+' delegated';
  return {turn:phaseTurn,minor,lost,brief,unread:minor.some(r=>!r.read)};
}
