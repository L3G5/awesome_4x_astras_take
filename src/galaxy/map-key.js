import { button, icon, escape as e, label, panel } from '../ui/common.js';
import { FACTIONS } from '../campaign/catalog.js';
import { known, relation, fleetOf, sensor, at, hostile, surveyed } from '../campaign/state.js';
import { publicLane } from '../campaign/passage.js';
import { isGate } from '../campaign/atlas.js';

const powers=s=>s.factions.filter(f=>!f.eliminated && (!f.id || relation(s,0,f.id).met));
const flag=id=>`<span class="key-flag" style="color:${FACTIONS[id].color}">${icon(FACTIONS[id].crest,16)} ${FACTIONS[id].short}</span>`;

export function legend(s) {
  const present=powers(s).filter(f=>s.worlds.some(w=>w.owner===f.id && known(s,w.id)));
  return `<button data-act="map-key" aria-label="Map key and charted systems (M)">
    ${present.map(f=>flag(f.id)).join('')}<span class="open-key">${icon('map',15)} Key</span></button>`;
}

export function mapKey(s,v) {
  const chart=s.worlds.filter(w=>known(s,w.id)), f=fleetOf(s,v.fleet);
  const pair=publicLane(s);
  const n=chart.filter(w=>w.buildings.includes('beacon')).length;
  const groups=powers(s).map(f=>({id:f.id,heading:flag(f.id)}));
  groups.push({id:-1,heading:'Independent systems'});
  const registry=groups.map(({id,heading})=>{
    const sites=chart.filter(w=>w.owner===id);
    if(!sites.length) return '';
    const buttons=sites.map(w=>{
      const visible=at(s,w.id).filter(f=>!f.owner || w.vault || sensor(s,w.id));
      const badges=[w.home>=0?'crown':'',w.buildings.includes('beacon')?'beacon':'',isGate(w,0)?'gate':'',
        surveyed(s,w.id)&&w.event?'signal':'',visible.some(f=>!f.owner)?'fleet':'',
        w.vault || visible.some(f=>f.owner && hostile(s,0,f.owner))?'battle':''].filter(Boolean);
      return button((f?'inspect/':'goto/')+w.id,e(w.name)+badges.map(g=>icon(g,14)).join(''),null,'small');
    }).join('');
    return `<article class="map-group"><h4>${heading}</h4><div class="row wrap">${buttons}</div></article>`;
  }).join('');
  panel({title:'Map key',eyebrow:'The Reach · '+chart.length+' charted systems',size:'medium',
    body:`<div class="stack">
      <div class="map-symbols">
        <span>${icon('crown',17)} Capital</span><span><i class="key-gem"></i> ${icon('beacon',16)} Beacon · ${n}</span>
        <span>${icon('gate',17)} Dashed gate</span><span>${icon('signal',16)} Signal</span>
        <span><i class="key-ship"></i> Your fleet</span><span><i class="key-ship foe"></i> Hostile</span>
        <span><i class="key-bar"></i> Visitor</span>
      </div>
      <p>Shaded regions group colonies by flag. Control applies to the worlds. Travel follows the lanes. A trade pact lets ships visit, and only war lets you capture a rival colony.</p>
      <div class="row wrap">${button('tide','Tide routes','gate','small')}${pair?`<span class="cyan">Twin line · ${e(s.worlds[pair.to].name)} ↔ ${e(s.worlds[pair.from].name)}</span>`:''}</div>
      ${label('Locate a system',f?'Routing '+e(f.name):'Select to inspect')}
      ${registry}
      </div>`,foot:button('victory','View races','crown','ghost push')+button('close-panel','Return to map','back')});
}
