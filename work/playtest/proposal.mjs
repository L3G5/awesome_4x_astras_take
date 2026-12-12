// Only modifies the in-memory source strings supplied by the isolated runner.
// This is the readable form of the window, stand, patrol, equal, viable and
// scale combination, plus player-facing text for the two new rules.
import assert from 'node:assert/strict'

const response = `// An empire already at war may contest a public beacon race. It has to
// see a viable expedition, account for its treaties and still have time.
function canChallenge(s,id,other,relationToTarget,beacons) {
  if (s.level === 'calm' || relationToTarget.trust >= 60 || beacons < 3 ||
      other.alignment <= s.factions[id].alignment) return false;
  const delay = Math.max(0,relationToTarget.truce-s.turn,Number(relationToTarget.status === 'trade'));
  const turns = TIDE_TURNS - other.alignment - delay;
  if (turns <= 0) return false;
  const jumps = turns * (has(s,id,'drive') ? 2 : 1);
  const sites = owned(s,other.id).filter(w=>w.buildings.includes('beacon'));
  return navy(s,id).some(team=>{
    // A border closure recalls visiting fleets. Do not plan through that territory.
    if (s.worlds[team.at].owner === other.id || !isArmed(team) || power(team) < 21 ||
        team.ships.some(u=>health(u)<.45)) return false;
    return sites.some(w=>{
      const lane = route(s,team,w.id);
      if (!lane?.length || lane.length > jumps || lane.slice(0,-1).some(n=>s.worlds[n].owner === other.id)) return false;
      const guards = garrison(w).reduce((n,type)=>n+SHIPS[type].power,0);
      const ships = sensor(s,w.id,id) ? at(s,w.id).filter(f=>f.owner === other.id).reduce((n,f)=>n+power(f),0) : 0;
      return power(team) >= (guards+ships) * (id === 2 ? .79 : 1.02);
    });
  });
}

`

export function proposal(tree,reverse=false) {
  function edit(file,before,after) {
    if(reverse)[before,after]=[after,before]
    const path='src/campaign/'+file+'.js'
    assert.equal(tree[path].split(before).length,2,'Unexpected version of '+path+' near '+before)
    tree[path]=tree[path].replace(before,()=>after)
  }
  const ai=(a,b)=>edit('rivals',a,b)
  edit('state',"  if (w.buildings.includes('bastion')) units.push",
    "  if (w.buildings.includes('beacon')) units.push('frigate','frigate');\n  if (w.buildings.includes('bastion')) units.push")
  edit('catalog','A public victory site. Run three for five turns to win.',
    'A public site with two extra frigate guards. Run three for five turns to win.')
  edit('actions','  if (!id || !other || (relation(s,0,id)?.met',
    `  if (id && !other && (option === 'war' || option === 'endTrade') &&
      partner.alignment && stats(s,other).beacons >= 3) msg += ' ' + FACTIONS[id].short + ' contests your alignment.';
  if (!id || !other || (relation(s,0,id)?.met`)
  ai('import { SHIPS, WARDENS, FLEET_CAP }','import { SHIPS, WARDENS, FLEET_CAP, TIDE_TURNS }')
  ai('function negotiations(s,id,score) {',response+'function negotiations(s,id,score) {')
  ai('const wantsWar = !fighting.length && s.turn >= threshold',
    `const challenge = fighting.length === 1 && canChallenge(s,id,other,r,status.beacons);
    const wantsWar = (!fighting.length || challenge) && s.turn >= threshold`)
  ai('  const f = s.factions[id];\n  for (const team of teams.filter(t=>t.moves && isArmed(t))',
    `  const f = s.factions[id];
  // Used only at owned colonies, which can see one jump in every direction.
  const border = w=>Math.max(0,...pathsFrom(s,w.id).flatMap(j=>at(s,j))
    .filter(o=>o.owner !== WARDENS && hostile(s,id,o.owner) && isArmed(o)).map(power));
  for (const team of teams.filter(t=>t.moves && isArmed(t))`)
  ai('    const goals = [];','    const holding = here.owner === id && border(here);\n    const goals = [];')
  ai(`      const threat = defended && pathsFrom(s,n).some(j=>at(s,j).some(o=>o.owner !== WARDENS && hostile(s,id,o.owner) && isArmed(o)));
      const guard = defended && (threat || w.buildings.includes('beacon') || w.home === id) && !ships.some(o=>o.owner === id && isArmed(o));`,
    `      const threat = defended && border(w);
      const local = defended && ships.filter(o=>o.owner === id && isArmed(o)).reduce((n,o)=>n+power(o),0);
      const guard = defended && (threat > local || !local && (w.buildings.includes('beacon') || w.home === id));`)
  ai('      const move = flight(s,team,n);',
    `      if (rival && enough < 21 && !w.buildings.includes('beacon')) continue;
      if (holding && !w.buildings.includes('beacon') && !opposition.some(isArmed) && !threat) continue;
      const move = flight(s,team,n);`)
  ai('weak && defended ? 94 : guard && threat ? 88 : ally ? 45 : 16;',
    `guard && threat ? (w.home >= 0 || w.buildings.includes('beacon') ? 149 : 129)
        : weak && defended ? 94 : ally ? 45 : 16;`)
}
