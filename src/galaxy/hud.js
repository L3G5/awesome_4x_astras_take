import { $, escape as e, icon, button, tool, price, statusIcon, signed, portrait, shipArt, planetArt, bar, label, pad, disabled, hint } from '../ui/common.js';
import { wordmark } from '../ui/icons.js';
import { ADMIRALS, FACTIONS, BIOMES, CATALOG, CHARTERS, SHIPS, TECH, FINAL_TURN, TIDE_TURNS, DISCOVERIES } from '../campaign/catalog.js';
import { pathsFrom, nextTide, tideOpen, isGate } from '../campaign/atlas.js';
import { fleetOf, at, navy, owned, isArmed, stats, forecast, output, availableRank, known, surveyed, maxOrders, garrison, flight, slots, relation, sensor, power, hostile, health, settleReason, repairAmount, dangerous } from '../campaign/state.js';

const resource = (iconId,name,amount,delta,action)=>`<button class="resource" data-act="${action}" title="${e(name)}${delta === null ? '' : ' · '+signed(delta)+' / turn'}">
    ${icon(iconId,23)}<span><b>${amount}</b>${delta === null ? '' : `<i class="${delta<0?'red':'green'}">${signed(delta)}</i>`}<small>${name}</small></span>
  </button>`;

export function header(s) {
  const f = s.factions[0], income = forecast(s);
  return `<button class="map-brand" data-act="menu" aria-label="Game menu">${icon('concord',37)}${wordmark}</button>
    <div class="resources">
      ${resource('credits','Credits',f.credits,income.net,'economy')}
      ${resource('ore','Alloy',f.ore,income.ore,'economy')}
      ${resource('science','Science',f.science,income.science,'research')}
      ${resource('orders','Orders',f.orders+'<em> / '+maxOrders(s,0)+'</em>',null,'economy')}
    </div>
    <div class="top-actions">${tool('guide','book','Field guide (?)')+tool('menu','menu','Campaign menu')}</div>`;
}

export function navigation(s) {
  const f = s.factions[0], a = s.admiral, rank = availableRank(s);
  const war = s.factions.some(o=>o.id && !o.eliminated && hostile(s,0,o.id));
  const unread = s.history.some(entry=>entry.turn===s.turn && ['battle','warning','diplomacy'].includes(entry.kind));
  const nav = (act,text,glyph,hot=false)=>`<button data-act="${act}" class="nav-item ${hot?'marked':''}" title="${text}">${icon(glyph,22)}<span>${text}</span></button>`;
  return `<button class="officer ${rank?'marked':''}" data-act="rank" aria-label="Admiral · ${e(ADMIRALS[a.id].name)}" title="${e(ADMIRALS[a.id].name)} · ${a.xp} XP${rank?' · Promotion ready':''}">
    ${portrait(a.id)}<span>${rank?'Promote':'Admiral'}</span></button>
    ${nav('colonies','Colonies','orbit')}
    ${nav('fleets','Fleets','fleet')}
    ${nav('research','Research','science',!f.research && f.tech.length < Object.keys(TECH).length)}
    ${nav('diplomacy','Diplomacy','diplomacy',war)}
    ${nav('log','Logbook','journal',unread)}
    ${nav('victory','Victory','crown',s.factions.some(o=>o.alignment>0))}
    <div class="nav-spacer"></div>
    ${nav('skirmish','Battle','battle')}`;
}

const hullType = group=>group.find(ship=>ship.type==='cruiser')?.type || group.find(ship=>ship.type==='carrier')?.type || group[0].type;
export function dock(s,v,undo) {
  const ships = navy(s), ready = ships.filter(f=>f.moves && s.factions[0].orders);
  return `<div class="fleet-dock">
      <button class="cycle-fleets" data-act="next-fleet" title="Next ready fleet (F)">${icon('fleet',22)}<span><b>${ready.length} ready</b>${hint('F')}</span></button>
      <div class="dock-items">${ships.map(f=>`<button class="fleet-card ${v.fleet===f.id?'active':''} ${!f.moves?'spent':''}" data-act="fleet/${f.id}" aria-pressed="${v.fleet===f.id}">
       ${shipArt(hullType(f.ships))}<div><b>${e(f.name)} <i>${f.ships.length}</i></b><small>${e(s.worlds[f.at].name)}</small></div>
       <span class="card-moves ${f.moves && s.factions[0].orders?'cyan':''}">${f.destination!==null ? icon('move',16) : f.moves ? icon('jump',16):icon('check',15)}${f.moves || ''}</span>
       ${f.ships.some(u=>health(u)<.5)?'<i class="damage-dot"></i>':''}
       </button>`).join('') || `<span class="muted">Build a ship at a shipyard</span>`}</div>
    </div>
    <div class="turn-actions">
      ${tool('undo','undo','Undo last order (Ctrl + Z)','',undo ? '' : 'disabled')}
      <button class="turn-button" data-act="end-turn">
        <span><small>Turn ${pad(s.turn)} / ${FINAL_TURN}</small><b>${s.turn===FINAL_TURN ? 'Finish' : 'End turn'}</b></span>${icon('next',24)}
      </button>
    </div>`;
}

export function objective(s,v) {
  const income=stats(s), f=s.factions[0], danger=s.factions.find(o=>o.id && o.alignment>0 && !o.eliminated);
  const task = (act,ico,heading,details,kind='')=>`<button class="directive ${kind}" data-act="${act}">
    ${icon(ico,21)}<span><b>${heading}</b><small>${details}</small></span>${icon('right',14)}</button>`;
  if (danger) return task('victory','alert',`${FACTIONS[danger.id].short} aligning · ${danger.alignment}/${TIDE_TURNS}`,'Locate their beacons','urgent');
  if (s.factions[0].alignment) return task('victory','beacon',`Alignment · ${s.factions[0].alignment}/${TIDE_TURNS}`,'Protect your beacons');
  if (!f.orders) return task('end-turn','clock','Orders spent','End turn to replenish');
  if (income.colonies===1 && s.turn<=5 && navy(s).some(team=>team.ships.some(u=>u.type==='colony')))
    return task('prospects','colony','Found a second home','Compare colony sites');
  if (availableRank(s)) return task('rank','orders','Promotion available','Choose a skill');
  if (!f.research && f.tech.length<Object.keys(TECH).length) return task('research','science','Choose research','Science carries over');
  const w = s.worlds[3];
  if (s.turn<=4 && w.vault) return task('goto/3','battle','Break the watch','Optional gate encounter');
  if (tideOpen(s)) return task('tide','gate','High tide',s.turn%6===0?'Last turn for gate jumps':'Two turns of gate travel');
  return task('tide','gate','The Broken Tide',`Gates open in ${nextTide(s)} turn${nextTide(s)!==1?'s':''}`);
}

export function fleetCandidate(s,w,preferred) {
  if (preferred) return preferred;
  const teams=navy(s);
  const danger=w.vault || hostile(s,0,w.owner) || (sensor(s,w.id) && dangerous(s,0,w));
  const desired = (f)=>{
    const here = f.at===w.id;
    const ark = f.ships.some(ship=>ship.type==='colony');
    if (danger) return isArmed(f) ? 10 : -20;
    if (w.owner===-1 && surveyed(s,w.id) && (!w.harsh || s.factions[0].tech.includes('bios')) && ark) return 14;
    if (!surveyed(s,w.id) && f.ships.every(u=>u.type==='scout')) return 10;
    return here ? 8 : isArmed(f) ? 4 : ark ? -1 : 6;
  };
  return teams.map(f=>{
    const preview = flight(s,f,w.id);
    const jumps = f.at===w.id ? 0 : (preview.course?.length ?? 100);
    return { f,score:desired(f)-jumps*2+(f.moves || !s.factions[0].orders || !jumps ? 0 : -8) };
  }).sort((a,b)=>b.score-a.score)[0]?.f;
}

function intel(s,w) {
  const nearby = at(s,w.id).filter(f=>f.owner!==0 && (w.vault || sensor(s,w.id)));
  let units = '';
  for (const f of nearby) units += `<div class="contact-line">
    <span style="color:${FACTIONS[f.owner].color}">${icon(FACTIONS[f.owner].crest,16)} ${FACTIONS[f.owner].short}</span>
    <span>${f.ships.length} ${f.ships.length===1?'ship':'ships'} · ${Math.round(power(f))} power</span></div>`;
  if (w.owner>0) units+=`<div class="contact-line"><span>Garrison</span><span>${garrison(w).length} ships · ${relation(s,0,w.owner).status}</span></div>`;
  return units ? `<div class="contact-lines">${units}</div>` : '';
}

export function actionFor(s,v) {
  const w = s.worlds[v.world], selected=fleetOf(s,v.fleet);
  if (w.owner===0 && (!selected || selected.at===w.id) && !selected?.destination && selected?.destination!==0 && !w.event) {
    if (w.project) return { id:'project/'+w.id,label:'Project',glyph:'industry' };
    if (selected) return { id:'manage/'+selected.id,label:'Manage',glyph:'fleet' };
    return { id:'build/'+w.id,label:'Build',glyph:'industry' };
  }
  const f=fleetCandidate(s,w,selected);
  if (f && f.at!==w.id) {
    const diff = flight(s,f,w.id);
    if (diff.reason==='Closed border') return {id:'diplomacy/'+s.worlds[diff.next].owner,label:'Diplomacy',glyph:'diplomacy'};
    return { id:`jump/${f.id}/${w.id}`,label:diff.threat?'Engage':'Jump',glyph:diff.threat?'battle':'jump',reason:diff.reason,preview:diff,fleet:f };
  }
  if (w.event && f?.at===w.id && w.owner<=0) return { id:'signal/'+w.id,label:'Investigate',glyph:'signal' };
  if (f?.at===w.id && f.ships.some(u=>u.type==='colony') && w.owner<0) {
    return { id:'settle/'+f.id,label:'Settle',glyph:'colony',reason:settleReason(s,w) };
  }
  if (f && f.at===w.id && f.destination!==null) {
    const preview = flight(s,f,f.destination);
    return { id:`jump/${f.id}/${f.destination}`,label:'Continue',glyph:'move',reason:preview.reason,preview,fleet:f };
  }
  return f ? {id:'manage/'+f.id,label:'Manage',glyph:'fleet'} : {id:'colonies',label:'Colonies',glyph:'orbit'};
}

function orderPanel(s,v,action) {
  const f = action.fleet, selected=fleetOf(s,v.fleet),w=s.worlds[v.world];
  const important = (cls='primary')=>button(action.id,action.label,action.glyph,cls+' wide-btn',disabled(action.reason));
  const why = action.reason ? `<p class="reason">${e(action.reason)}</p>` : '';
  if (action.preview) {
    const { preview }=action;
    const lines = preview.course?.map(id=>e(s.worlds[id].name)) || [];
    const course = lines.length > 1 ? `<p class="course-line">${lines.join(' → ')}</p>` : '';
    return `<div class="flight-card">
        <div class="row">${shipArt(hullType(f.ships))}<button class="grow order-ship" data-act="manage/${f.id}"><b>${e(f.name)}</b><small>${f.ships.length} ${f.ships.length===1?'ship':'ships'} · ${f.moves} jumps left</small></button>
        ${selected?tool('unselect','close','Deselect fleet','small'):tool('choose-fleet','fleet','Choose another fleet','small')}</div>
        ${course}
        ${preview.next!==undefined?`<p class="next-jump">Next · ${e(s.worlds[preview.next].name)} <span>${preview.cost?preview.cost+' credits · ':''}1 order</span></p>`:''}
        ${important(preview.threat?'primary conflict-button':'primary')}${why}
        ${preview.course?.length>1 ? '<small class="muted">Each jump moves one lane.</small>' : ''}
      </div>`;
  }
  if (action.id.startsWith('signal') || action.id.startsWith('settle') || action.id.startsWith('diplomacy')) {
    return `<div class="flight-card">${action.glyph==='signal'?`<h4>${DISCOVERIES[w.event].name}</h4>`:''}${important()}${why}</div>`;
  }
  if (selected && selected.at===w.id) {
    return `<div class="flight-card"><div class="row">${shipArt(hullType(selected.ships))}<div class="grow"><h4>${e(selected.name)}</h4><p>${selected.moves ? 'Choose a linked world' : 'No jumps left'}</p></div>${tool('unselect','close','Deselect fleet','small')}</div>
      <div class="row">${button('manage/'+selected.id,'Manage fleet','fleet','accent wide-btn')}</div></div>`;
  }
  return '';
}

function colony(s,w) {
  const built = w.buildings.map(k=>`<span title="${CATALOG[k].name}">${icon(CATALOG[k].icon,16)} ${CATALOG[k].name}</span>`).join('');
  const y = output(s,w), project = w.project;
  const job = project ? CATALOG[project.key] : null;
  const turns = project ? Math.ceil(project.remaining/y.work):0;
  return `<section class="detail-section">
    ${label('Production',statusIcon('industry',y.work+' / turn'))}
    ${project ? `<button data-act="project/${w.id}" class="job-card">
      <span class="spread"><b>${job.name}</b><small>${turns} turn${turns===1?'':'s'}</small></span>
      ${bar(job.work-project.remaining,job.work,'var(--gold)')}</button>` :
      button('build/'+w.id,'Build a project','plus','primary wide-btn')}
    <div class="built-items">${built}${w.charter ? `<span>${icon(CHARTERS[w.charter].icon,15)} ${CHARTERS[w.charter].name}</span>`:''}</div>
  </section>`;
}
export function inspector(s,v) {
  const w=s.worlds[v.world], current=fleetOf(s,v.fleet), here=at(s,w.id).filter(f=>!f.owner), biome=BIOMES[w.type];
  const own=w.owner===0, faction=FACTIONS[w.owner], explored=surveyed(s,w.id);
  const color=own?'var(--cyan)':w.vault?'var(--red)':faction?.color || 'var(--gold)';
  const action=actionFor(s,v);
  const body=orderPanel(s,v,action);
  const y=output(s,w);
  const name = w.vault?'Warden gate':faction ? faction.name : explored?'Independent':'Frontier';
  const desc=`${explored||faction||w.vault?biome.name:'Unsurveyed'}${w.home!==-1?' · Homeworld':isGate(w,0)?' · Tide gate':w.harsh && explored?' · Harsh':explored && w.owner===-1?' · Colony site':''}`;
  const stats = own ? [['pop',w.pop,'People'],['credits','+'+y.credits,'Credits'],['ore','+'+y.ore,'Alloy'],['science','+'+y.science,'Science']] :
    [['ore',w.ore,'Alloy'],['science',w.science,'Science'],[w.harsh?'lock':'sprout',w.harsh?'Harsh':'Yes','Habitable']];
  const lines = explored || own ? `<div class="resources-line">${stats.map(([glyph,value,title])=>`<div><span>${icon(glyph,16)}${value}</span><small>${title}</small></div>`).join('')}</div>` : '';
  const detail = w.vault ? `<div class="vault-note"><b>${icon('gate',17)} Guarded cache</b><p>Defeat the Wardens for ${w.id===28?60:30} credits, ${w.id===28?70:35} alloy and a chart of all gates.</p></div>` :
    !explored ? '<p class="brief">Survey by sending a fleet into orbit.</p>' :
    w.harsh && !own && !s.factions[0].tech.includes('bios') ? '<p class="brief">Research Living domes to settle this world.</p>' : '';
  const ordered = current && current.at!==w.id;
  const danger = intel(s,w);
  const cost = action.preview ? `1 order${action.preview.cost ? ' · '+action.preview.cost+' cr' : ''}` : action.id.startsWith('settle/') ? '1 order · 15 cr' : '';
  const brief = action.reason ? e(action.reason) : action.fleet
    ? `<span class="brief-fleet">${e(action.fleet.name)}</span> · ${cost}`
    : cost || desc;
  return `<div class="mobile-brief">
    <button class="sheet-title" data-act="expand" aria-expanded="${!!v.expanded}">
      ${planetArt(w.type)}<span><b>${e(w.name)}</b><small class="${action.reason?'blocked':''}">${brief}</small></span>${icon(v.expanded?'down':'up',17)}</button>
      ${button(action.id,action.label,action.glyph,'primary',disabled(action.reason))}
    </div>
    <div class="inspector-scroll scroller">
    <div class="world-banner" style="--planet:${biome.color}">
      <div class="world-image">${planetArt(w.type)}</div>
      <div class="banner-name"><span style="color:${color}">${icon(faction?.crest || (w.vault?'warden':'orbit'),16)} ${name}</span><h2>${e(w.name)}</h2><p>${desc}</p></div>
    </div>
    ${lines}
    ${ordered ? body : ''}
    ${detail}${danger}
    ${ordered ? '' : body}
    ${own?colony(s,w):''}
    ${here.length ? `<section class="detail-section">
      ${label('In orbit',here.length+' fleet'+(here.length===1?'':'s'))}
      <div class="orbit-list">${here.map(f=>`<button class="orbit-team ${current===f?'selected':''}" data-act="fleet/${f.id}">
        ${shipArt(hullType(f.ships))}<span class="grow"><b>${e(f.name)}</b><small>${f.ships.length} ${f.ships.length===1 ? SHIPS[f.ships[0].type].name.toLowerCase():'ships'} · ${f.moves ? f.moves+' jump'+(f.moves===1?'':'s'):'Spent'}</small></span>${icon('right',15)}</button>`).join('')}</div>
    </section>`:''}
    ${faction && !own ? `<section class="detail-section">${button('diplomacy/'+w.owner,'Open diplomacy','diplomacy','wide-btn')}</section>`:''}
    <section class="detail-section routes">${label('Connected systems')}
      <div class="row wrap">${pathsFrom(s,w.id).filter(id=>known(s,id)).map(id=>button('inspect/'+id,e(s.worlds[id].name),'jump','small')).join('') || '<p>Survey to chart nearby lanes.</p>'}</div>
    </section>
    </div>`;
}
