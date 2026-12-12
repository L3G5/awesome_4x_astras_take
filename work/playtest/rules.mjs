// Experimental rule edits. All replacements operate on the in-memory snapshot.
// The runner writes the resulting modules only into its own disposable directory.
import assert from 'node:assert/strict'

export function modify(tree,name) {
  const selected=new Set(name.split('+'))
  const has=key=>selected.has(key)
  const used=new Set()
  const pick=key=>{if(has(key))used.add(key);return has(key)}
  function edit(file, needle, replacement) {
    const key='src/campaign/'+file+'.js'
    assert.equal(tree[key].split(needle).length,2,'Expected one occurrence in '+file+' of '+needle)
    tree[key]=tree[key].replace(needle,()=>replacement)
  }
  const ai=(from,to)=>edit('rivals',from,to)
  const state=(from,to)=>edit('state',from,to)
  if (pick('blanket')) {
    ai('const wantsWar = !fighting.length && s.turn >= threshold',
      'const wantsWar = (!fighting.length || other.alignment > 0) && s.turn >= threshold')
  }
  if (pick('window')) {
    ai('import { SHIPS, WARDENS, FLEET_CAP }', 'import { SHIPS, WARDENS, FLEET_CAP, TIDE_TURNS }')
    ai('function negotiations(s,id,score) {', interception+'function negotiations(s,id,score) {')
    ai('const wantsWar = !fighting.length && s.turn >= threshold',
      'const challenge = fighting.length === 1 && timely(s,id,other,r);\n    const wantsWar = (!fighting.length || challenge) && s.turn >= threshold')
  }
  if (pick('line')) {
    state("const units = w.home !== -1 ? ['frigate','frigate'] : ['scout'];",`const units = w.home !== -1 ? ['frigate','frigate','scout'] : ['scout'];
  if (w.home === -1 && (w.pop >= 6 || w.buildings.includes('beacon'))) units.push('frigate');`)
  }
  if (pick('strong')) {
    state("const units = w.home !== -1 ? ['frigate','frigate'] : ['scout'];",`const units = w.home !== -1 ? ['frigate','frigate','frigate'] : ['scout'];
  if (w.home === -1 && (w.pop >= 6 || w.buildings.includes('beacon'))) units.push('frigate','frigate');`)
  }
  if (pick('patrol')) {
    ai('  const f = s.factions[id];\n  for (const team of teams.filter(t=>t.moves && isArmed(t))',
      `  const f = s.factions[id];
  const border = w=>pathsFrom(s,w.id).some(j=>at(s,j).some(o=>o.owner !== WARDENS && hostile(s,id,o.owner) && isArmed(o)));
  for (const team of teams.filter(t=>t.moves && isArmed(t))`)
    ai('    const goals = [];',`    const holding = here.owner === id && border(here);
    const goals = [];`)
    ai('const threat = defended && pathsFrom(s,n).some(j=>at(s,j).some(o=>o.owner !== WARDENS && hostile(s,id,o.owner) && isArmed(o)));',
        'const threat = defended && border(w);')
    ai('if (visible && enough < cost*(id === 2 ? .79 : 1.02)) continue;',
        `if (visible && enough < cost*(id === 2 ? .79 : 1.02)) continue;
      if (rival && enough < 21 && !w.buildings.includes('beacon')) continue;
      if (holding && !w.buildings.includes('beacon') && !opposition.some(isArmed) && !threat) continue;`)
    ai('weak && defended ? 94 : guard && threat ? 88 : ally ? 45 : 16;',
       'guard && threat ? (w.home >= 0 || w.buildings.includes(\'beacon\') ? 149 : 129) : weak && defended ? 94 : ally ? 45 : 16;')
  }
  if (pick('rest')) {
    edit('conflict','w.owner = winner; w.pop = Math.max(1,w.pop-1); w.project = null;',`w.owner = winner; w.pop = Math.max(1,w.pop-1); w.project = null;
    for (const f of at(s,w.id)) if (f.owner === winner) f.resting = true;`)
    edit('turns','team.moves = maxMoves(s,id,team.ships);',`team.moves = team.resting ? 0 : maxMoves(s,id,team.ships);
    delete team.resting;`)
  }
  if (pick('guardAI')) {
    ai('  if (has(s,id,\'beacon\') && score.beacons',`  if (wars && !underway('bastion') && score.military > 38) {
    const b = queue('bastion',w=>w.home >= 0 || w.buildings.includes('beacon'));
    if (b) return b;
  }
  if (has(s,id,'beacon') && score.beacons`)
  }
  if (pick('anchor')) {
    state("const units = w.home !== -1 ? ['frigate','frigate'] : ['scout'];",`const units = w.home !== -1 ? ['frigate','frigate','frigate'] : ['scout'];
  if (w.home === -1 && w.buildings.includes('beacon')) units.push('frigate');`)
  }
  if (pick('stand')) {
    state("const units = w.home !== -1 ? ['frigate','frigate'] : ['scout'];",`const units = w.home !== -1 ? ['frigate','frigate'] : ['scout'];
  if (w.buildings.includes('beacon')) units.push('frigate','frigate');`)
  }
  if (pick('tower')) state("if (w.buildings.includes('bastion')) units.push('frigate','frigate');",
    `if (w.buildings.includes('beacon')) units.push('frigate');
  if (w.buildings.includes('bastion')) units.push('frigate','cruiser');`)
  if (pick('carrier')) state("if (w.buildings.includes('bastion'))",
    `if (w.buildings.includes('beacon')) units.push('carrier');
  if (w.buildings.includes('bastion'))`)
  if (pick('single')) state("if (w.buildings.includes('bastion'))",
    `if (w.buildings.includes('beacon')) units.push('frigate');
  if (w.buildings.includes('bastion'))`)
  if (pick('trio')) state("? ['frigate','frigate'] : ['scout'];","? ['frigate','frigate','frigate'] : ['scout'];")
  if (pick('capital')) state("? ['frigate','frigate'] : ['scout'];","? ['frigate','cruiser'] : ['scout'];")
  if (pick('trust')) {
    ai('id === 2 ? 85 : id === 1 ? 65 : 75','id === 2 ? 58 : id === 1 ? 42 : 54')
  }
  if (pick('late')) ai('if (!other.alignment ||','if (other.alignment < 2 ||')
  if (pick('reserve')) ai('power(team) < 21','power(team) < 34')
  if (pick('caution')) {
    ai('const turns = TIDE_TURNS',`if (s.factions.some(f=>f.id !== id && f.id !== other.id && !f.eliminated &&
    relation(s,id,f.id).met && hostile(s,f.id,other.id))) return false;
  const turns = TIDE_TURNS`)
  }
  if (pick('equal')) ai('id === 2 ? 85 : id === 1 ? 65 : 75','60')
  if (pick('counter')) {
    ai('      const move = flight(s,team,n);',`      if (rival && !w.buildings.includes('beacon')) {
        const strength = enough*.85 + garrison(w).reduce((n,type)=>n+SHIPS[type].power,0);
        if (pathsFrom(s,n).some(j=>sensor(s,j,id) && at(s,j).some(o=>o.owner === w.owner && isArmed(o) && power(o)>strength))) continue;
      }
      const move = flight(s,team,n);`)
  }
  if (pick('wary')) {
    ai('      const move = flight(s,team,n);',`      if (rival && !w.buildings.includes('beacon') &&
          pathsFrom(s,n).some(j=>sensor(s,j,id) && at(s,j).some(o=>o.owner === w.owner && isArmed(o) && power(o)>enough*.75))) continue;
      const move = flight(s,team,n);`)
  }
  if (pick('picket')) {
    ai('if (holding && !w.buildings.includes(\'beacon\') && !opposition.some(isArmed) && !threat) continue;',
      `if (holding && !w.buildings.includes('beacon') && !opposition.some(isArmed)) continue;`)
  }
  if (pick('shore')) {
    ai('      const move = flight(s,team,n);',`      const exposed = rival && w.home < 0 && !w.buildings.includes('beacon') &&
        pathsFrom(s,n).some(j=>sensor(s,j,id) && at(s,j).some(o=>o.owner === w.owner && isArmed(o)));
      if (exposed) continue;
      const move = flight(s,team,n);`)
  }
  if (pick('sturdy')) {
    ai("rival && enough < 21", "rival && enough < 30")
  }
  if (pick('reserveGuard')) {
    ai("const guard = defended && (threat || w.buildings.includes('beacon') || w.home === id) && !ships.some(o=>o.owner === id && isArmed(o));",
       `const guard = defended && (threat || w.buildings.includes('beacon') || w.home === id) &&
        (threat ? ships.filter(o=>o.owner === id).reduce((n,o)=>n+power(o),0) < 34 : !ships.some(o=>o.owner === id && isArmed(o)));`)
  }
  if (pick('watch')) {
    ai("const holding = here.owner === id && border(here);",
       `const holding = here.owner === id && border(here);
    const post = holding && (here.home >= 0 || here.buildings.includes('beacon'));`)
    ai("if (holding && !w.buildings.includes('beacon') && !opposition.some(isArmed) && !threat) continue;",
       `if (holding && !opposition.some(isArmed) && (post || (!threat && !w.buildings.includes('beacon')))) continue;`)
  }
  if (pick('harbor')) {
    ai("    const holding = here.owner === id && border(here);",
       `    const holding = here.owner === id && border(here);
    if (holding && (here.home >= 0 || here.buildings.includes('beacon'))) continue;`)
  }
  if (pick('rotate')) {
    ai("    const goals = [];",`    if (here.owner === id && team.ships.some(u=>health(u)<.84)) continue;
    const goals = [];`)
  }
  if (pick('repair')) {
    edit('conflict','w.owner = winner; w.pop = Math.max(1,w.pop-1); w.project = null;',`w.owner = winner; w.pop = Math.max(1,w.pop-1); w.project = null;
    for (const f of at(s,w.id)) if (f.owner === winner)
      for (const u of f.ships) u.hp = Math.min(TYPES[u.type].maxHp,u.hp+40);`)
  }
  if (pick('scale')) {
    ai("const border = w=>pathsFrom(s,w.id).some(j=>at(s,j).some(o=>o.owner !== WARDENS && hostile(s,id,o.owner) && isArmed(o)));",
      `const border = w=>Math.max(0,...pathsFrom(s,w.id).flatMap(j=>at(s,j))
    .filter(o=>o.owner !== WARDENS && hostile(s,id,o.owner) && isArmed(o)).map(power));`)
    ai("const guard = defended && (threat || w.buildings.includes('beacon') || w.home === id) && !ships.some(o=>o.owner === id && isArmed(o));",
       `const local = defended && ships.filter(o=>o.owner === id && isArmed(o)).reduce((n,o)=>n+power(o),0);
      const guard = defended && (threat > local || !local && (w.buildings.includes('beacon') || w.home === id));`)
  }
  if (pick('viable')) {
    ai('if (!other.alignment ||', 'if (stats(s,other.id).beacons < 3 || !other.alignment ||')
    ai('if (!isArmed(team) || power(team) < 21',
      'if (s.worlds[team.at].owner === other.id || !isArmed(team) || power(team) < 21')
  }
  if (pick('warm')) ai('if (r.trust >= (60))','if (r.trust >= 50)')
  for(const key of selected) assert(used.has(key),'Unknown variant '+key)
}

const interception=`// A public alignment can open a second front only when a healthy force can
// still reach a target. Account for a trade cancellation or a binding truce.
function timely(s,id,other,r) {
  if (!other.alignment || other.alignment <= s.factions[id].alignment || s.level === 'calm') return false;
  if (r.trust >= (id === 2 ? 85 : id === 1 ? 65 : 75)) return false;
  const turns = TIDE_TURNS - other.alignment - Math.max(0,r.truce-s.turn,Number(r.status === 'trade'));
  if (turns <= 0) return false;
  const span = turns * (has(s,id,'drive') ? 2 : 1);
  const targets = owned(s,other.id).filter(w=>w.buildings.includes('beacon'));
  return navy(s,id).some(team=>{
    if (!isArmed(team) || power(team) < 21 || team.ships.some(u=>health(u)<.45)) return false;
    return targets.some(w=>{
      const lane = route(s,team,w.id);
      if (!lane?.length || lane.length > span) return false;
      if (lane.slice(0,-1).some(n=>s.worlds[n].owner === other.id)) return false;
      const g = garrison(w).reduce((n,type)=>n+SHIPS[type].power,0);
      const covering = sensor(s,w.id,id) ? at(s,w.id).filter(f=>f.owner === other.id).reduce((n,f)=>n+power(f),0) : 0;
      return power(team) >= (g+covering) * (id === 2 ? .79 : 1.02);
    });
  });
}

`
