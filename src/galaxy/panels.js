import { $, $$, button, icon, tool, panel, hint, escape as e, label, bar, price, shipArt, planetArt, portrait, pad, closePanel, statusIcon, signed, disabled } from '../ui/common.js';
import { ADMIRALS, BIOMES, FACTIONS, PROJECTS, CATALOG, TECH, SHIPS, RANKS, CHARTERS, DISCOVERIES, FLEET_CAP, FINAL_TURN, TIDE_TURNS, NAVY_CAP } from '../campaign/catalog.js';
import { pathsFrom, tideOpen, isGate, nextTide } from '../campaign/atlas.js';
import { fleetOf, at, navy, owned, stats, forecast, output, maxOrders, slots, blueprint, has, known, surveyed, relation, researchOptions, settleReason, flight, health, garrison, stars, repairAmount, availableRank, capacityUsed, power } from '../campaign/state.js';
import { tradeReason, discoveryReason } from '../campaign/actions.js';
import { standings } from '../campaign/turns.js';
import { TYPES } from '../../work/helm/helm.js';
import { arenaPreview,lineUp } from '../battle/lobby.js';
import { ordersText } from '../battle/scenarios.js';
import { encounter, refuge } from '../campaign/conflict.js';
import './panels.css';

const back = (title='Back')=>button('close-panel',title,'back','ghost');
const jumpTo = (w,label = null)=>button('goto/'+w.id,label || e(w.name),'move','small');
const badges = (ore,sci)=>`<span class="price">${icon('ore',15)}${ore} ${icon('science',15)}${sci}</span>`;
const qty = (n,unit)=>`${n} ${unit}${n===1?'':'s'}`;

export function prospects(s) {
  const ark = navy(s).find(f=>f.ships.some(u=>u.type==='colony'));
  const choices = [1,2].map(n=>s.worlds[n]).filter(w=>w.owner===-1);
  panel({ title:'Found a second home',eyebrow:'Expedition · Starting worlds',size:'medium site-choices',
    body:`<p class="lead">Both worlds can support your people. Send your ark, then settle for one more order and 15 credits.</p>
      <div class="twocol prospects">${choices.map(w=>{
        const plan=ark && flight(s,ark,w.id);
        return `<section class="box stack">
          ${planetArt(w.type)}<h3>${e(w.name)}</h3><p>${BIOMES[w.type].name} · ${w.ore>w.science?'Rich in alloy':'Rich in science'}</p>
          ${badges(w.ore,w.science)}
          ${plan?.course?.length>1 ? `<small class="leg-count">${plan.course.length} jumps · First stop ${e(s.worlds[plan.next].name)}</small>` : ''}
          ${button('target/'+w.id+'/'+ark?.id,'Inspect site','move','wide-btn')}
          ${ark && ark.at!==w.id ? button('jump/'+ark.id+'/'+w.id,plan.course?.length>1?'First jump · 1 order':'Send ark · 1 order','jump','primary wide-btn',disabled(plan.reason)) : ark ? button('settle/'+ark.id,'Settle','colony','primary') : ''}
          ${plan?.reason && ark.at!==w.id ? `<small class="gold">${plan.reason}</small>` : ''}
        </section>`;
      }).join('')}</div>`,
    foot:back('Return to map') });
}
export function settlement(s,id) {
  const f=fleetOf(s,id), w=s.worlds[f.at], reason=settleReason(s,w);
  panel({title:`Settle ${e(w.name)}?`,eyebrow:'Colony charter',
    body:`<p class="lead">Your ark becomes a permanent settlement. Choose the colony’s specialty.</p>
      <div class="stack choices">${Object.entries(CHARTERS).map(([key,c])=>
        `<button class="option-row" data-act="settle-as/${id}/${key}" ${disabled(reason)}>
          ${icon(c.icon,24)}<div class="grow"><h4>${c.name}</h4><p>${c.effect}</p></div>${icon('right')}</button>`).join('')}</div>
      ${reason ? `<p class="gold">${reason}</p>`:''}`,
    foot:`<span class="push row">${statusIcon('credits','15')}${statusIcon('orders','1 order')}</span>${back('Cancel')}` });
}

export function discovery(s,id) {
  const w=s.worlds[id], event=DISCOVERIES[w.event];
  if (!event) return;
  panel({title:event.name,eyebrow:`Signal · ${e(w.name)}`,
    body:`<div class="event-image">${planetArt(w.type)}${icon('signal',45)}</div>
    <p class="lead">${event.story}</p>
    <div class="stack choices">${event.choices.map(([name,effect],i)=>{
      const reason = discoveryReason(s,w,i);
      return `<button class="option-row" data-act="resolve/${id}/${i}" ${disabled(reason)}>
        <div class="grow"><h4>${name}</h4><p>${effect}</p>${reason?`<small class="gold">${reason}</small>`:''}</div>${icon('right')}</button>`;
    }).join('')}</div>`,
    foot:`<span class="tiny muted push">+2 XP · No orders required</span>${back('Decide later')}` });
}

export function building(s,id,tab='projects',replace=null) {
  const w=s.worlds[id], ships=tab==='ships', full=w.buildings.length>=slots(s,w);
  if (w.project) return project(s,id);
  const list=ships ? SHIPS : PROJECTS;
  const options=Object.keys(list).map(key=>blueprint(s,w,key,0,ships?null:replace));
  const head=`<div class="spread wrap">
    <div class="group">${button('build/'+id+'/projects','Infrastructure','industry','small '+(!ships?'chosen':''))}
      ${button('build/'+id+'/ships','Ships','ship','small '+(ships?'chosen':''))}</div>
    <span class="tiny muted">${ships?capacityUsed(s,0)+' / '+NAVY_CAP+' ships':w.buildings.length+' / '+slots(s,w)+' slots'}</span></div>`;
  const el=panel({title:`Build at ${e(w.name)}`,eyebrow:'Construction · 1 order',size:'medium construction',
    body:`${head}
      ${ships && !w.buildings.includes('yard') ? '<p class="gold reason">Build a shipyard here first.</p>':''}
      ${full&&!ships ? `<label class="row replace">Replace
        <select id="replace"><option value="">Choose a building</option>
        ${w.buildings.map(k=>`<option value="${k}" ${replace===k?'selected':''}>${CATALOG[k].name}</option>`).join('')}</select>
        </label>` : ''}
      <div class="projects">${options.map(plan=>`<button data-act="commission/${id}/${plan.key}" class="project-option" data-replace="${replace||''}" ${disabled(plan.reason)}>
        <span class="project-title">${ships ? shipArt(plan.key) : icon(plan.icon,21)}<b>${plan.name}</b></span>
        <p>${plan.effect}</p>
        <span class="spread">${price(plan.credits,plan.ore)}<span class="tiny">${qty(plan.turns,'turn')}</span></span>
        ${plan.reason ? `<small class="project-reason">${plan.reason}</small>`:''}</button>`).join('')}</div>`,
    foot:`<div class="row push">${price(s.factions[0].credits,s.factions[0].ore)}${statusIcon('orders',s.factions[0].orders+' left')}</div>${back('Close')}` });
  if ($('#replace',el)) $('#replace',el).onchange=event=>building(s,id,tab,event.target.value || null);
}
export function project(s,id) {
  const w=s.worlds[id], q=w.project, item=CATALOG[q.key], y=output(s,w);
  panel({title:item.name,eyebrow:`In progress · ${e(w.name)}`,size:'compact',
    body:`<div class="stack"><p class="lead">${item.effect}</p>
      ${label(qty(Math.ceil(q.remaining/y.work),'turn')+' left', (item.work-q.remaining)+' / '+item.work+' work')}
      ${bar(item.work-q.remaining,item.work)}
      ${q.replace ? `<p>Will replace ${CATALOG[q.replace].name}.</p>`:''}
      <p>Cancel to recover ${Math.floor(q.credits*.8)} credits and ${Math.floor(q.ore*.8)} alloy. Work and orders are spent.</p></div>`,
    foot:button('scrap/'+id,'Cancel project','close','danger push')+button('close-panel','Keep building') });
}

export function research(s) {
  const f=s.factions[0], income=stats(s).science, options=researchOptions(s);
  const active=TECH[f.research];
  panel({title:'Research',eyebrow:'Concord academy',size:'large tech',
    body:`<div class="research-summary">
      <span>${statusIcon('science',f.science+' stored')} <span class="tiny green">+${income} / turn</span></span>
      <span class="muted">${active?'Studying '+active.name:f.tech.length===options.length?'All research complete':'Choose a project. Stored science carries over.'}</span></div>
      <div class="tech-tree">${['Travel','Defense','Industry','Discovery'].map((name,i)=>`<section>${label(name)}
        ${options.filter(t=>t.branch===i).map(t=>{
          const missing=t.missing.map(k=>TECH[k].name).join(' + ');
          const need=Math.max(t.cost-f.science,0);
          return `<button data-act="study/${t.key}" class="tech-item ${t.active?'current':t.done?'done':''}" ${disabled(t.done?'Researched':t.active?'Researching':missing)}>
            <span class="spread">${icon(t.icon,21)}<span class="tiny">${t.done?'Completed':statusIcon('science',t.cost)}</span></span>
            <b>${t.name}</b><p>${t.effect}</p>
            <span class="tech-status">
              ${t.done?icon('check',16):missing?icon('lock',14)+missing:`${t.active?'Active · ':''}${income?qty(Math.max(1,Math.ceil(need/income)),'turn'):'No income'}`}
            </span>
            ${t.active?bar(f.science,t.cost,'var(--violet)'):''}
          </button>`;
        }).join('')}</section>`).join('')}</div>`,
    foot:`<p class="push">Switching is free. Each project completes at the start of a turn.</p>${back('Close')}` });
}

export function admiral(s) {
  const a=s.admiral, spec=ADMIRALS[a.id],rank=RANKS[a.perks.length], eligible=availableRank(s);
  const picked = RANKS.flatMap(r=>r.choices).filter(c=>a.perks.includes(c.id));
  panel({title:spec.name,eyebrow:'Admiral · '+spec.title,size:'medium',
    body:`<div class="stack"><div class="admiral-profile">${portrait(a.id)}
      <div class="stack"><h3 class="gold">${spec.tag}</h3><p>${spec.description}</p><p class="quote">“${spec.quote}”</p></div></div>
      ${label(rank ? rank.title:'Full honors',a.xp+(rank?' / '+rank.xp:'')+' XP')}
      ${bar(a.xp,rank?.xp||a.xp,'var(--gold)')}
      ${rank ? `<p>${eligible?'Choose one skill to keep for the rest of the campaign.':'Gain XP from surveys, research, colonies, discoveries and victories.'}</p>
        <div class="twocol">${rank.choices.map(c=>`<button class="option-row" data-act="promote/${c.id}" ${eligible?'':'disabled'}>
          <div class="grow"><h4>${c.name}</h4><p>${c.description}</p></div>${icon(eligible?'right':'lock',16)}</button>`).join('')}</div>`:''}
      ${picked.map(c=>`<p><b class="cyan">${c.name}</b> · ${c.description}</p>`).join('')}
      ${label('Service record')}<div class="deeds">
      ${a.deeds.slice(0,14).map(d=>`<p class="row"><span class="tiny">${pad(d.turn)}</span><span class="grow">${e(d.deed)}</span><span class="tiny gold">+${d.amount} XP</span></p>`).join('')||'<p>Your first voyage awaits.</p>'}
      </div></div>`,
    foot:back('Return') });
}
export function roster(s,arriving=null) {
  const dest = arriving===null ? null:s.worlds[arriving];
  panel({title:dest ? 'Send a fleet' : 'Fleet registry',eyebrow:dest?e(dest.name):`Concord navy · ${capacityUsed(s,0)} / ${NAVY_CAP} hulls`,size:'medium',
    body:`<div class="registry">${navy(s).map(f=>{
      const forecast=dest ? flight(s,f,dest.id) : null;
      return `<div class="registry-row">
        ${shipArt(f.ships[0].type)}
        <div class="grow"><h4>${e(f.name)}</h4><p>${e(s.worlds[f.at].name)} · ${qty(f.ships.length,'ship')} · ${qty(f.moves,'jump')}</p>
        ${forecast ? `<p class="gold">${forecast.reason || qty(forecast.course.length,'jump')+' away'}</p>`:''}</div>
        ${dest?'':button('manage/'+f.id,'Manage',null,'small')}
        ${button(dest?'target/'+arriving+'/'+f.id:'fleet/'+f.id,dest?'Select':'Locate','move','small accent')}
      </div>`;
    }).join('') || '<p>No ships are in service. Commission one at a shipyard.</p>'}</div>`,
    foot:back('Close') });
}

export function manage(s,id) {
  const f=fleetOf(s,id), w=s.worlds[f.at], orders=s.factions[0].orders;
  const others=at(s,f.at).filter(o=>o.id!==id && !o.owner);
  const repaired = f.ships.every(u=>health(u)>=1);
  const amount = repairAmount(s,0,w);
  const repair = w.owner!==0?'Return to a friendly port':repaired?'Fully repaired':!orders?'No orders left':s.factions[0].ore<15?'Requires 15 alloy':'';
  const el=panel({title:`${e(f.name)} ${tool('rename/'+id,'edit','Rename fleet','small')}`,
    eyebrow:`${e(w.name)} · ${qty(f.moves,'jump')} · ${Math.round(power(f))} power`,size:'medium fleet-manager',
    body:`<div class="stack">
      <div class="spread wrap"><p>${amount ? 'Repairs here · '+amount+' hull per ship each turn':'Dock at a colony to repair.'}</p>
        ${button('repair/'+id,'Refit · 15 alloy','repair','small',disabled(repair))}</div>
      ${label('Select ships to detach',f.ships.length+' / '+FLEET_CAP)}
      <div class="registry">${f.ships.map(u=>`<div class="registry-row">
        <input type="checkbox" value="${u.uid}" aria-label="Detach ${e(u.name)}" ${f.ships.length===1?'disabled':''}>
        ${shipArt(u.type)}
        <div class="grow"><h4>${e(u.name)} <span class="gold">${'★'.repeat(stars(u))}</span> ${tool('rename/'+id+'/'+u.uid,'edit','Rename '+u.name,'small')}</h4>
          <p>${SHIPS[u.type].name} · ${qty(u.veterancy,'battle')} · ${qty(u.kills,'kill')}</p></div>
        <div class="health"><span>${u.hp} / ${TYPES[u.type].maxHp}</span>${bar(u.hp,TYPES[u.type].maxHp,health(u)<.4?'var(--red)':'var(--cyan)')}</div>
      </div>`).join('')}</div>
      ${others.length ? label('Combine fleets')+others.map(o=>`<div class="spread"><p>${e(o.name)} · ${qty(o.ships.length,'ship')}</p>
        ${button('merge/'+id+'/'+o.id,'Merge · 1 order','merge','small',disabled(!orders?'No orders left':f.ships.length+o.ships.length>FLEET_CAP?'Fleet full':''))}</div>`).join(''):''}
      ${f.destination!==null ? button('clear-course/'+id,'Clear course to '+e(s.worlds[f.destination].name),'close','ghost'):''}
      </div>`,
    foot:back('Close')+button('detach/'+id,'Detach · 1 order','split','accent','disabled')+button('fleet/'+id,'Locate','move','primary') });
  el.onchange = ()=>{
    const count = $$('input:checked',el).length;
    $('[data-act^="detach/"]',el).disabled=!count||count===f.ships.length||!orders;
  };
}
export function rename(s,id,uid) {
  const team=fleetOf(s,id), ship = uid ? team.ships.find(u=>u.uid===uid) : null;
  const el = panel({ title:ship?'Rename ship':'Rename fleet',eyebrow:'Fleet registry',size:'compact',
    body:`<input autocomplete="off" class="wide-btn" aria-label="Name" type="text" id="new-name" maxlength="24" value="${e((ship || team).name)}">`,
    focus:'#new-name',onBack:()=>manage(s,id),
    foot:back('Cancel')+button('name/'+id+'/'+(uid||0),'Save name','check','primary') });
  const input=$('#new-name',el);input.select();
  input.onkeydown = event=>{ if(event.key==='Enter') $('[data-act^="name/"]',el).click(); };
}

export function colonies(s) {
  panel({title:'Colonies',eyebrow:'Concord holdings',size:'medium',
    body:`<div class="registry">${owned(s).map(w=>{
      const y=output(s,w);
      return `<div class="registry-row">
        ${planetArt(w.type)}
        <button class="grow" data-act="goto/${w.id}"><h4>${e(w.name)} ${w.home!==-1?icon('crown',15):''}</h4>
        <span class="row tiny wrap">${price(y.credits,y.ore)}${statusIcon('science',y.science)}${statusIcon('industry',y.work)}</span></button>
        ${w.project?button('project/'+w.id,CATALOG[w.project.key].name+' · '+Math.ceil(w.project.remaining/y.work),'clock','small'):button('build/'+w.id,'Build','plus','small accent')}
        ${tool('goto/'+w.id,'move','Go to '+w.name,'small')}
      </div>`;
    }).join('')||'<p>Find a safe world and settle your ark.</p>'}</div>`,
    foot:button('economy','Economy','credits','ghost push')+back('Return') });
}
export function economy(s) {
  const y=forecast(s),f=s.factions[0];
  const alignment = y.payment ? ' · Beacon alignment −25.' : y.aligning ? '. Network unfunded. Reserve 25 credits to advance alignment.' : '. At zero credits, a deficit forces a ship to retire.';
  const rows=[
    ['credits','Credits',f.credits, signed(y.net)+' / turn',`Colonies +${y.credits+y.upkeep-y.partners} · Trade +${y.partners} · Upkeep −${y.upkeep}${alignment}`],
    ['ore','Alloy',f.ore,signed(y.ore)+' / turn','Industrial worlds and extractors supply your shipyards.'],
    ['science','Science',f.science,signed(y.science)+' / turn','Stored until you finish a technology. Changing research is free.'],
    ['orders','Orders',f.orders,maxOrders(s,0)+' / turn','Jumps, colonies, projects, ship transfers and diplomacy cost one each. Unused orders expire.'],
  ];
  panel({title:'Economy',eyebrow:'Turn '+pad(s.turn)+' · The Concord',
    body:`<div class="stack">${rows.map(([glyph,name,value,income,desc])=>`<div class="option-row">
      ${icon(glyph,24)}<div class="grow"><div class="spread"><h4>${name} · ${value}</h4><span class="tiny">${income}</span></div><p>${desc}</p></div>
    </div>`).join('')}</div>`,
    foot:button('colonies','View colonies','orbit','ghost push')+back('Return') });
}

export function diplomacy(s,other = null) {
  const contacts = s.factions.filter(f=>f.id && relation(s,0,f.id).met);
  const target = contacts.find(f=>f.id===other) || contacts.find(f=>!f.eliminated) || contacts[0];
  const nav=`<div class="diplomatic-list">${s.factions.slice(1).map(f=>`<button class="empire-card ${f===target?'chosen':''}" data-act="diplomacy/${f.id}" ${relation(s,0,f.id).met?'':'disabled'}>
    ${relation(s,0,f.id).met?portrait(f.id+2):icon('signal',28)}
    <div><b>${relation(s,0,f.id).met ? FACTIONS[f.id].short:'Unknown'}</b>
      <small>${!relation(s,0,f.id).met?'No signal':f.eliminated?'Fallen':relation(s,0,f.id).status}</small></div>
    </button>`).join('')}</div>`;
  let body = '<p class="lead">No contact yet. Chart an inhabited world or approach a foreign ship to open a channel.</p>';
  if (target) {
    const id=target.id,r=relation(s,0,id), spec=FACTIONS[id], y=stats(s,id), f=s.factions[0];
    const deals = {
      aid:['Send aid','25 credits to gain 25 trust. Available every other turn.','credits'],
      trade:['Open trade','15 credits now. Both gain at least 7 credits per turn and open their borders.','trade'],
      endTrade:['Cancel pact','Both lose income and recall visiting fleets. Trade can resume in three turns.','exit'],
      war:['Declare war','Enter their territory and contest their colonies. Shared fleets separate.','battle'],
      peace:['Make peace',`Six protected turns. ${stats(s).military < y.military ? 'Your fleet is weaker. Pay 40 credits.' : 'No payment needed.'}`,'diplomacy'],
    };
    const acts= r.status==='war'?['peace']:r.status==='trade'?['aid','endTrade']:['aid','trade','war'];
    body=`<div class="admiral-profile">
      ${portrait(id+2)}
      <div class="stack"><h3 style="color:${spec.color}">${spec.name}</h3><h4>${spec.leader}</h4><p>${spec.style}</p></div></div>
      <div class="row wrap"><span class="tag">Trust ${r.trust}</span> · <span class="tag">${y.colonies} colonies</span> · <span class="tag">${y.military} power</span>
      ${r.truce>s.turn?`<span class="tag gold">Truce until ${r.truce}</span>`:''}</div>
      ${target.eliminated?'<p>This government has fallen.</p>' : acts.map(act=>{
        const reason=tradeReason(s,0,id,act), [title,text,ico]=deals[act];
        return `<button data-act="deal/${id}/${act}" class="option-row" ${disabled(reason)}>${icon(ico,20)}
        <div class="grow"><h4 class="${act==='war'?'red':''}">${title}</h4><p>${text}</p>${reason ? `<small class="gold">${reason}</small>`:''}</div>${icon('right',16)}</button>`;
      }).join('')}`;
  }
  panel({title:'Diplomacy',eyebrow:'Foreign affairs · 1 order per action',size:'medium',body:`<div class="stack">${nav}${body}</div>`,
    foot:`<span class="row push">${statusIcon('credits',s.factions[0].credits)}${statusIcon('orders',qty(s.factions[0].orders,'order'))}</span>${back('Close')}` });
}
const symbols = {
  story:'book',news:'journal',diplomacy:'diplomacy',event:'signal',survey:'new',
  build:'industry',colony:'colony',research:'science',rank:'orders',warning:'alert',
  battle:'battle',gate:'gate',victory:'crown',
};
export function logbook(s,tab='history') {
  const report = tab==='battles';
  const rows = report ? s.battles.map((entry,i)=>
    `<button class="dispatch" data-act="record/${i}"><span class="tiny">${pad(entry.turn)}</span>${icon('battle',16)}
      <span class="grow"><b class="${entry.ourVictory?'cyan':'red'}">${entry.ourVictory?'Victory':'Defeat'} · ${e(entry.name)}</b>
      <p>${FACTIONS[entry.enemy].name} · ${entry.delegated?'Delegated':'Manual'}</p></span>${icon('right',16)}</button>`) :
    s.history.map(entry=>{
      const to=entry.world;
      const act=s.victory?'':Number.isInteger(to) && known(s,to)?'goto/'+to : entry.kind==='research'?'research':entry.kind==='rank'?'rank':entry.kind==='diplomacy'?'diplomacy':'';
      return `<button class="dispatch" ${act?'data-act="'+act+'"':'disabled'}><span class="tiny">${pad(entry.turn)}</span>
        ${icon(symbols[entry.kind]||'journal',16)}<span class="grow">${e(entry.text)}</span>${act?icon('right',16):''}</button>`;
    });
  panel({title:'Logbook',eyebrow:'Concord archives',size:'medium',onBack:s.victory?()=>victory(s):null,
    body:`<div class="stack"><div class="group">
      ${button('log/history','Dispatches','journal','small grow '+(!report?'chosen':''))}
      ${button('log/battles','Battle reports','battle','small grow '+(report?'chosen':''))}
    </div><div class="dispatch-list">${rows.join('') || '<p>No reports yet.</p>'}</div></div>`,
    foot:back(s.victory?'Campaign results':'Return') });
}

export function tide(s) {
  const gates=s.worlds.filter(w=>known(s,w.id)&&isGate(w,0));
  panel({title:tideOpen(s)?'High tide':'The Broken Tide',eyebrow:'Gate network · Turn '+s.turn,
    body:`<div class="stack">
      <p class="lead">${tideOpen(s)?'The tide gates are open through turn '+(s.turn+Number(s.turn%6===5))+'.':'High tide begins on turn '+(s.turn+nextTide(s))+'.'}</p>
      <p>Every six turns the gates connect distant worlds for two turns. Fly to any charted gate, then choose another as your destination. Each crossing costs one jump and one order.</p>
      <p>Survey a gate to chart the network. Research Foldspace to use it at low tide for 10 credits per crossing.</p>
      ${label('Known gates')}<div class="row wrap">${gates.map(w=>jumpTo(w)).join('')}</div></div>`,
    foot:back('Return') });
}

export function victory(s) {
  const ranking = standings(s), ended = s.victory;
  const y=stats(s);
  const title = !ended?'Paths to victory': ended.winner===0?'The Concord prevails':ended.winner===-1?'The Reach falls silent':'The Concord falls';
  const finalAction=s.battles[0];
  const subtitle = ended ? (ended.winner===-1?'No empire remained.':ended.reason==='Concord defeated'?`On turn ${s.turn}, the Concord lost its last foothold in the Reach.`:`${FACTIONS[ended.winner].name} achieved ${ended.reason} on turn ${s.turn}.`) : '';
  const list=ranking.map(r=>{
    const named = ended || !r.id || relation(s,0,r.id).met;
    const sites = named && !ended ? owned(s,r.id).filter(w=>w.buildings.includes('beacon') || (w.home>=0 && known(s,w.id))) : [];
    return `<div class="ranking-row">
      <div class="row">${icon(named?FACTIONS[r.id].crest:'signal',21)}
      <div class="grow">
        <h4 style="color:${named?FACTIONS[r.id].color:'var(--muted)'}">${named?FACTIONS[r.id].name:'Unknown power'}</h4>
        ${named?`<p>${r.eliminated?'Eliminated':`${qty(r.capitals,'capital')} · ${qty(r.beacons,'beacon')} · ${r.alignment}/${TIDE_TURNS} aligned`} </p>`:''}</div>
      <b>${named?r.score:'—'}</b></div>${sites.length ? `<div class="row wrap sites">${sites.map(w=>button('goto/'+w.id,e(w.name),w.buildings.includes('beacon')?'beacon':'crown','small')).join('')}</div>` : ''}</div>`;
  }).join('');
  panel({title,eyebrow:ended ? 'Campaign concluded · '+e(ended.reason) : 'Reach council · Turn '+s.turn+' / '+FINAL_TURN,size:'medium',onBack:ended ? false:null,
    body:`<div class="stack">
      ${ended ? `<p class="lead">${e(subtitle)}</p>
        ${finalAction ? `<button class="dispatch" data-act="record/0">${icon('battle',20)}
          <span class="grow"><b>Last engagement · ${e(finalAction.name)}</b>
          <p>Turn ${finalAction.turn} · ${finalAction.ourVictory?'Victory over ':'Defeat by '}${FACTIONS[finalAction.enemy].name}${finalAction.captured ? (finalAction.ourVictory?' · Colony captured':' · Colony lost'):''}</p></span>${icon('right',16)}</button>`:''}`:''}
      <div class="win-paths">
        <article>${icon('crown',23)}<h4>Dominion · ${y.capitals}/3</h4><p>Hold three of the four original homeworlds.</p></article>
        <article>${icon('beacon',23)}<h4>Alignment · ${s.factions[0].alignment}/5</h4><p>Run three beacons for five turns at 25 credits per turn.</p></article>
        <article>${icon('star',23)}<h4>Legacy · ${y.score}</h4><p>Lead the standings when turn ${FINAL_TURN} ends.</p></article>
      </div>
      ${label('Standings','Legacy')}
      <div>${list}</div>
      ${ended ? `<p>${s.factions[0].surveyed.length} systems surveyed · ${s.factions[0].tech.length} technologies · ${s.admiral.xp} admiral XP</p>` :
        '<p>All active beacons are public. Capture one to disrupt alignment. Unfunded or broken networks lose one step per turn.</p>'}
      </div>`,
    foot:ended ? button('log','Logbook','journal','ghost push')+button('export','Export','download','ghost')+button('title','Title','exit','primary'):back('Return') });
}

export function confrontation(s) {
  const p=s.pending, config=encounter(s);
  const w=s.worlds[p.world], team=p.attacker===0;
  const safe=refuge(s,0,team?p.from:undefined);
  const count = config.ships.filter(u=>!u.side).length;
  const isLone = config.ships.filter(u=>u.fleet===null).length===1 && !p.defend.length;
  const fallback = safe===null ? 'No safe fallback. Ships that retreat will be lost.' : 'Fallback · '+e(s.worlds[safe].name);
  const posture = w.vault ? 'Gate encounter' : p.invasion ? (team?'Invasion':'Colony under attack') : team?'Fleet encounter':'Fleet intercepted';
  const retreat = team && p.from!==p.world && p.attack.length===1 && safe===p.from;
  panel({title:`Battle of ${e(w.name)}`,eyebrow:posture+' · Turn '+pad(s.turn),size:'medium encounter',onBack:false,
    body:`<div class="encounter-grid">${arenaPreview(config)}
      <div class="stack">${lineUp(config,0)}${lineUp(config,1)}</div>
      </div>
      <div class="stack battle-intel">
        <p class="lead">${config.desc}</p><p>${ordersText(config)}</p>
        <div class="row tiny">${icon('retreat',16)} ${fallback}</div>
        ${retreat?'<small class="muted">Withdrawal returns the fleet. The order and jump are already spent.</small>':''}
        ${isLone?'<small class="muted">A lone scout defends this colony. You can delegate these encounters in Settings.</small>':''}
      </div>`,
    foot:`${retreat?button('withdraw','Withdraw','retreat','ghost push'):''}
     ${button('simulate','Delegate','auto')+button('command-battle','Take command','battle','primary')}` });
}

export function gameMenu(s) {
  panel({title:'Campaign menu',eyebrow:'Turn '+s.turn+' · '+e(s.seed),size:'compact',
    body:`<div class="stack">
      ${button('skirmish','Standalone fleet battle','battle')}
      ${button('guide','Field guide','book')}
      ${button('settings','Settings','settings')}
      <div class="twocol">${button('export','Export save','download')+button('import','Load save','folder')}</div>
      ${button('title','Return to title','exit','ghost')}
    </div>`,foot:back('Resume') });
}
