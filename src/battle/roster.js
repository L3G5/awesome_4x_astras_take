import { SQUAD_NAMES } from './scenarios.js';

const wingName = index=>SQUAD_NAMES[index] || 'Wing '+(index+1);

// Combat order, formation slots and AI squads are deliberately independent
// of how an admiral organizes the strategic navy. Only change the controls.
export function commandRoster(ships) {
  const fleets=new Map();
  for(const u of ships) {
    if(u.side) continue;
    const key=Number.isInteger(u.fleet)?u.fleet:u.fleet===null && u.uid<0?'guard':null;
    if(key===null) continue;
    if(!fleets.has(key)) {
      const name=u.fleetName || (key==='guard'?'Local guard':'Fleet '+key);
      fleets.set(key,{key,name,ids:[]});
    }
    fleets.get(key).ids.push(u.id);
  }
  const multi=fleets.size>1;
  const originals=new Map(),groups=new Map();
  if(multi) {
    const entries=[...fleets.values()];
    for(const [i,fleet] of entries.entries()) {
      const duplicate=entries.some(other=>other!==fleet && other.name===fleet.name);
      const name=duplicate && fleet.key!=='guard'?fleet.name+' #'+fleet.key:fleet.name;
      originals.set(i,{name,ids:fleet.ids});
      groups.set(i,[...fleet.ids]);
    }
  } else {
    for(const u of ships) {
      if(u.side) continue;
      if(!groups.has(u.squad)) groups.set(u.squad,[]);
      groups.get(u.squad).push(u.id);
    }
  }
  const intact=i=>{
    const ids=groups.get(i),fleet=originals.get(i);
    return !!fleet && ids?.length===fleet.ids.length && fleet.ids.every(id=>ids.includes(id));
  };
  const label=i=>intact(i)?originals.get(i).name:wingName(i);
  return {groups,label,originals,intact,multi};
}
