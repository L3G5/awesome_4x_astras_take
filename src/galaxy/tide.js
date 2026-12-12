import { button, icon, panel, escape as e, label, planetArt, disabled } from '../ui/common.js';
import { FACTIONS, DISCOVERIES } from '../campaign/catalog.js';
import { path, tideOpen, isGate, nextTide } from '../campaign/atlas.js';
import { at, known, sensor, hostile } from '../campaign/state.js';
import { offers, publicLane } from '../campaign/passage.js';
import './tide.css';

const windowEnd=s=>s.turn+Number(s.turn%6===5);
const linkName=(s,p)=>e(s.worlds[p.to].name)+' ↔ '+e(s.worlds[p.from].name);
const flag=w=>w.owner<0?'Independent':FACTIONS[w.owner].short;
const back=()=>button('close-panel','Return to map','back','ghost');
const locate=w=>button('goto/'+w.id,e(w.name),'move','small');

function cards(s,choices) {
  return choices.map(p=>{
    const a=s.worlds[p.from],b=s.worlds[p.to];
    return `<button class="lane-choice" data-act="preview-lane/${p.from}/${p.to}">
      <span class="lane-worlds">${planetArt(b.type)}${planetArt(a.type)}</span>
      <span><strong>${linkName(s,p)}</strong><small>${flag(b)} yard · ${flag(a)}</small></span>
      <span class="lane-distance">${p.distance} → 1<small>jumps</small></span>${icon('right',16)}
    </button>`;
  }).join('');
}

// Project only known worlds. The old path is geographic and may cross
// closed borders. The preview says so and makes no claims about safe travel.
function diagram(s,p) {
  const ids=s.factions[0].known;
  const route=[p.to,...path(s,p.to,p.from,0,id=>known(s,id))];
  const xs=ids.map(id=>s.worlds[id].x),ys=ids.map(id=>s.worlds[id].y);
  const bounds=(xs,width)=>{
    const min=Math.min(...xs),max=Math.max(...xs);
    return v=>Math.round(18+(v-min)*(width-36)/Math.max(1,max-min));
  };
  const x=bounds(xs,336),y=bounds(ys,194);
  const xy=id=>x(s.worlds[id].x)+','+y(s.worlds[id].y);
  const line=ids=>ids.map(xy).join(' ');
  const edges=s.lanes.filter(edge=>edge.every(id=>known(s,id)));
  return `<figure class="lane-diagram">
    <svg viewBox="0 0 336 194" aria-hidden="true">
      <path d="${edges.map(([a,b])=>'M'+xy(a)+'L'+xy(b)).join(' ')}" fill="none" stroke="#83a0c35c"/>
      <polyline points="${line(route)}" fill="none" stroke="#ffca89" stroke-width="2.6" stroke-dasharray="6 3" />
      <path d="M${xy(p.to)}L${xy(p.from)}" fill="none" stroke="#91afed" stroke-width="7" opacity=".23"/>
      <path d="M${xy(p.to)}L${xy(p.from)}" fill="none" stroke="#92e9ff" stroke-width="3"/>
      ${ids.map(id=>{
        const w=s.worlds[id],end=[p.to,p.from].includes(id);
        const radius=end?11:route.includes(id)?5:3;
        return `<g transform="translate(${xy(id)})">
          <circle r="${radius}" stroke="${end?'#6fe9ff':'#06101a'}" stroke-width="${end?2:1}" fill="${end?'#163351':FACTIONS[w.owner]?.color||'#b3c9de'}"/>
          ${end?`<text y="4" font-size="12" text-anchor="middle" font-weight="bold" fill="#fff">${id===p.to?'A':'B'}</text>`:''}
        </g>`;
      }).join('')}
    </svg>
    <figcaption><span class="gold">Old route · ${p.distance}</span><span class="cyan">New lane · 1</span></figcaption>
  </figure>`;
}

function report(s,w) {
  if(!sensor(s,w.id)) return 'Beyond sensor range';
  const fleets=at(s,w.id);
  const friendly=fleets.filter(f=>!f.owner),enemy=fleets.filter(f=>hostile(s,0,f.owner));
  const count=xs=>xs.reduce((n,f)=>n+f.ships.length,0);
  const stationed=friendly.length?(e(friendly[0].name)+(friendly.length>1?' + '+(friendly.length-1)+' more':'')+' · '+count(friendly)+(count(friendly)===1?' ship':' ships')):'';
  const threat=enemy.length?`<span class="red">${count(enemy)} hostile</span>`:'';
  const visitors=fleets.filter(f=>f.owner&&!hostile(s,0,f.owner));
  return [stationed,threat,visitors.length?count(visitors)+' visiting':''].filter(Boolean).join(' · ') || 'No fleets in orbit';
}

function port(s,w,mark) {
  return `<div class="lane-port">${planetArt(w.type)}
    <div><strong>${mark} · ${e(w.name)}</strong>
      <small>${flag(w)}${mark==='A'?' shipyard':''}${w.home>=0?' · Capital':''}</small>
      <small>${report(s,w)}</small></div></div>`;
}

function memory(s,p) {
  const w=s.worlds[p.from], h=w.heritage, event=DISCOVERIES[h.key];
  return `<div class="lane-origin">${icon('signal',19)}
    <div><strong>${event.name}</strong><small>${FACTIONS[h.id].short} · ${event.choices[h.choice][0]} · ${e(w.name)}</small></div></div>`;
}
export function previewLane(s,from,to) {
  const p=offers(s).find(p=>p.from===from && p.to===to);
  if(!p) return tide(s);
  const orders=s.factions[0].orders;
  panel({title:linkName(s,p),eyebrow:'One public lane per campaign',size:'medium lane-review',onBack:()=>tide(s),
    body:`<div class="stack">
      <p class="lane-risk">${icon('alert',19)}<span><b>Permanent in both directions.</b> Enemies at ${e(s.worlds[from].name)} can reach ${e(s.worlds[to].name)} in one jump, even after a pact ends.</span></p>
      <div class="lane-plan">${diagram(s,p)}
        <div class="stack">${port(s,s.worlds[to],'A')}${port(s,s.worlds[from],'B')}</div></div>
      <p class="lane-summary"><b class="cyan">${p.distance} charted jumps become 1.</b> Distance ignores borders. Normal entry rules still apply.</p>
      ${memory(s,p)}
      ${!orders?'<p class="gold">No orders left. Undo an order or check again at high tide.</p>':''}
    </div>`,
    foot:button('tide','Back','back','ghost push')+button('passage/'+from+'/'+to,'Open · 1 order','jump','primary',disabled(!orders?'No orders left':''))});
}

export function tide(s) {
  const gates=s.worlds.filter(w=>known(s,w.id)&&isGate(w,0));
  const active=tideOpen(s), p=publicLane(s), choices=offers(s);
  const date=active?'Gates open through turn '+windowEnd(s):'Gates open on turn '+(s.turn+nextTide(s));
  const detail=p?`<section class="lane-open">
      ${label('Public lane','Open permanently')}
      <div class="row wrap">${locate(s.worlds[p.to])} ↔ ${locate(s.worlds[p.from])}</div>
      <p>All fleets can use this lane at any tide. Borders still apply.</p>
      ${memory(s,p)}
    </section>`:choices.length?`<section class="lane-offers">
      ${label('Open a public lane','1 order')}
      <p>Connect a shipyard to a discovery once per campaign. Every fleet can use the shortcut at any tide. Choose a route to preview it.</p>
      ${cards(s,choices)}
    </section>`:'';
  panel({title:active?'High tide':'The Broken Tide',eyebrow:'Turn '+s.turn+' · '+date,size:'tide-panel',
    body:`<div class="stack">
      ${detail}
      ${label('Tide gates',active?'Open':'Low tide')}
      <p>Every six turns, the gates connect for two turns. Survey one to chart the network. Travel between gates takes one jump. Foldspace permits a low tide crossing for 10 credits.</p>
      ${gates.length?`<div class="row wrap">${gates.map(locate).join('')}</div>`:''}
      ${!detail?`${label('Public lane',s.turn<11?'From turn 11':'No route available')}
        <p>At high tide from turn 11, spend one order to open one permanent route for all fleets. A surveyed discovery by you or a current trading partner must be at least three charted jumps from your shipyard. The lane needs a clear line between the two worlds.</p>`:''}
      </div>`,foot:back()});
}
