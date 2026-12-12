import { icon, button, escape as e, label } from '../ui/common.js';
import { FACTIONS } from '../campaign/catalog.js';
import { relation } from '../campaign/state.js';
import { capitalAlerts, intervention } from '../campaign/networks.js';

export function watchBoard(s) {
  const threats=capitalAlerts(s);
  if(!threats.length) return '';
  return `<section class="network-board dominion">${label('Dominion watch','Three capitals win')}
    ${threats.map(({id,count,sites})=>{
      const r=relation(s,0,id);
      const terms=intervention(s,id);
      const shaded=count-sites.length;
      const clue=shaded?shaded===1?' One capital is uncharted.':' Both capitals are uncharted.':'';
      return `<article class="network" style="--tint:var(--red)" data-dominion="${id}">
        <div class="spread"><h4>${icon('crown',18)} ${FACTIONS[id].short} · ${count} capitals</h4><b class="tiny">${count} / 3</b></div>
        <p>One more wins Dominion. Guard your capital or retake one of theirs.${clue}${terms?' '+terms.terms:''}</p>
        <div class="row wrap">${sites.map(w=>button('goto/'+w.id,e(w.name),'crown','small')).join('')}
        ${button('diplomacy/'+id,r.status==='war'?'At war':r.status==='trade'?'Trade pact':'Diplomacy','diplomacy','small ghost')}</div></article>`;
    }).join('')}</section>`;
}
