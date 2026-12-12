export function outcomes(edit) {
  const conflict=(a,b)=>edit('campaign/conflict',a,b)
  const panels=(a,b)=>edit('galaxy/panels',a,b)
  const report=(a,b)=>edit('battle/report',a,b)
  const view=(a,b)=>edit('battle/view',a,b)
  const galaxy=(a,b)=>edit('galaxy/view',a,b)
  const lobby=(a,b)=>edit('battle/lobby',a,b)
  const scenario=(a,b)=>edit('battle/scenarios',a,b)
  const watch=(a,b)=>edit('battle/watch',a,b)
  conflict("      p.invasion ? (reverse ? 'Hold orbit to keep your colony.'",
    "      p.invasion && reverse && p.defender !== PLAYER ? 'Defend the ' + FACTIONS[p.defender].short + ' colony. You command the joint defense.' :\n      p.invasion ? (reverse ? 'Hold orbit to keep your colony.'")
  conflict('const ourVictory = p.manual && (attackWins === (p.attacker === PLAYER));',
    '// A draw leaves the defender in place. Only a blue win earns campaign XP.\n  const ourVictory = p.manual && result.winner === 0;')
  conflict('const n = result.ships.filter(u=>!u.side && !u.hp && u.fleet).length;',
    'const n = result.ships.filter(u=>u.owner === PLAYER && !u.hp && u.fleet).length;')
  conflict('  if (attackWins && w.vault && p.defender === WARDENS) {',
    `  if (result.winner === -1 && w.vault && p.defender === WARDENS && !at(s,w.id).some(f=>f.owner === WARDENS)) {
    w.vault = false;
    if (p.manual || known(s,w.id)) log(s,'The gate cache at '+w.name+' was lost with the Warden watch.','battle',w.id);
  }
  if (attackWins && w.vault && p.defender === WARDENS) {`)
  conflict("ourVictory ? 'Victory' : 'Defeat'","result.winner === -1 ? 'Draw' : ourVictory ? 'Victory' : 'Defeat'")
  conflict("export function describeBattle(config,simulation) {",
    `// The defenders' temporary guards identify the former owner even in old reports.
export function captureText(result) {
  if (!result.captured) return '';
  if (result.winner === 0) return 'Colony captured';
  const owner = result.ships.find(u=>u.fleet === null)?.owner;
  return owner ? FACTIONS[owner].short + ' lost the colony' : 'Colony lost';
}

export function describeBattle(config,simulation) {`)
  scenario('import { SHIP_NAMES, SHIPS }', 'import { SHIP_NAMES, SHIPS, FACTIONS }')
  scenario('export function ordersText(config) {',
    `export function sideName(battle,side) {
  const owner = side ? battle.enemy : 0;
  return battle.ships.some(u=>u.side === side && u.owner !== owner) ? 'Coalition' : FACTIONS[owner].short;
}

export function ordersText(config) {`)
  lobby('import { ARENAS, SKIRMISHES, skirmish }','import { ARENAS, SKIRMISHES, skirmish, sideName }')
  lobby("side ? FACTIONS[config.enemy].short : 'Concord'",'sideName(config,side)')
  watch("import { SHIPS, FACTIONS }", "import { sideName } from './scenarios.js';\nimport { SHIPS }")
  watch("(side?FACTIONS[result.enemy].short:'Concord')","sideName(result,side)")
  watch('>Concord <b id="left-total">','>${sideName(result,0)} <b id="left-total">')
  watch('e(FACTIONS[result.enemy].short)','sideName(result,1)')
  report("import { playableTape }", "import { sideName } from './scenarios.js';\nimport { captureText } from '../campaign/conflict.js';\nimport { playableTape }")
  report("const win = result.ourVictory ?? (result.winner === 0);","const win = result.winner === 0;")
  report("const ours = result.ships.filter(u=>!u.side);","const ours = result.ships.filter(u=>!u.side && (!campaign || (!u.owner && u.fleet)));")
  report("`${ours.filter(u=>u.hp>0).length} of ${ours.length} survived`","ours.length ? `${ours.filter(u=>u.hp>0).length} of ${ours.length} ${campaign?'Concord ':''}ships survived` : 'Local defense'")
  report("side ? e(FACTIONS[result.enemy].short) : 'Concord'",'sideName(result,side)')
  report('<small>${SHIPS[u.type].name}',"<small>${u.owner !== (side ? result.enemy : 0) ? FACTIONS[u.owner].short+' · ' : ''}${SHIPS[u.type].name}")
  report("result.captured ? (win ? 'Colony captured.' : 'Colony lost.') : '',","result.captured ? captureText(result)+'.' : '',")
  panels('import { encounter, refuge }','import { encounter, refuge, captureText }')
  panels("const count = config.ships.filter(u=>!u.side).length;","const deployed = config.ships.some(u=>!u.owner && u.fleet);")
  panels("const fallback = safe===null ?", "const fallback = !deployed ? 'Local guards defend for this battle only.' : safe===null ?")
  panels("entry.ourVictory?'cyan':'red'","entry.winner===-1?'muted':entry.ourVictory?'cyan':'red'")
  panels("entry.ourVictory?'Victory':'Defeat'","entry.winner===-1?'Draw':entry.ourVictory?'Victory':'Defeat'")
  panels("finalAction.ourVictory?'Victory over ':'Defeat by '","finalAction.winner===-1?'Draw against ':finalAction.ourVictory?'Victory over ':'Defeat by '")
  panels("(finalAction.ourVictory?' · Colony captured':' · Colony lost')","' · '+captureText(finalAction)")
  view('import { ARENAS, ordersText }','import { ARENAS, ordersText, sideName }')
  view('<span>Concord</span>',"<span>${sideName(config,0)}</span>")
  view('<span>${FACTIONS[config.enemy].short}</span>',"<span>${sideName(config,1)}</span>")
  view('title="${e(u.name)} · ${SHIPS[u.type].name}"', 'title="${FACTIONS[u.owner].short} · ${e(u.name)} · ${SHIPS[u.type].name}"')
  view('ship ? `${SHIPS[ship.type].name} · ${Math.ceil(ship.hp)} hull`', "ship ? `${ship.owner ? FACTIONS[ship.owner].short+' · ' : ''}${SHIPS[ship.type].name} · ${Math.ceil(ship.hp)} hull`")
  view("sound.play(won ? 'win' : 'lose');","if (sim.winner !== -1) sound.play(won ? 'win' : 'lose');")
  view("sound.scene(won ? 'victory':'defeat');","sound.scene(sim.winner === -1 ? 'map' : won ? 'victory':'defeat');")
  galaxy("sound.scene(won?'victory':'defeat');","sound.scene(s.report.winner===-1?'map':won?'victory':'defeat');")
  galaxy("sound.play(s.report.ourVictory?'win':'lose');phase(); break;","if (s.report.winner!==-1) sound.play(s.report.ourVictory?'win':'lose');\n        phase(); break;")
}
