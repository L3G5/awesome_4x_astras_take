export const precaution=`  // On Admiral, prioritize an escort before launching another ark.
  // Keep enough credits for both projects. Use the same orders and yards.
  if (id && s.level === 'fierce' && s.turn <= 3 && worlds.length === 2 &&
      score.military < 52 && !underway('frigate') && f.credits >= SHIPS.frigate.credits + SHIPS.colony.credits) {
    const escort = queue('frigate');
    if (escort) return escort;
  }
`
export const propose=(s,turn=3)=>s.replace('  if (needsArk && canGrow && worlds.length < 4)',precaution.replace('s.turn <= 3','s.turn <= '+turn)+'  if (needsArk && canGrow && worlds.length < 4)')
