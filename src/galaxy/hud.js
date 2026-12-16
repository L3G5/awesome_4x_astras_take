import { escape as e, icon, button, tool, statusIcon, signed, portrait, shipArt, planetArt, bar, label, pad, disabled, hint } from '../ui/common.js';
import { population } from '../campaign/workforce.js';
import { jobLink } from './jobs.js';
import { bestIncomeColony } from '../campaign/employment.js';
import { offers, publicLane } from '../campaign/passage.js';
import { voyageStatus, postName } from '../campaign/voyages.js';
import { debrief, completions } from '../campaign/dispatches.js';
import { itinerary } from '../campaign/planning.js';
import { priorityNetwork, captureGoal, capitalAlerts, siteAccess } from '../campaign/networks.js';
import { wordmark } from '../ui/icons.js';
import { ADMIRALS, FACTIONS, BIOMES, CATALOG, CHARTERS, SHIPS, FINAL_TURN, TIDE_TURNS, DISCOVERIES } from '../campaign/catalog.js';
import { pathsFrom, nextTide, tideOpen, isGate } from '../campaign/atlas.js';
import { fleetOf, at, navy, owned, has, isArmed, stats, forecast, output, availableRank, known, surveyed, maxOrders, researchOptions, colonyForecast, garrison, flight, relation, sensor, power, hostile, health, landingFee, settleReason, dangerous, blueprint } from '../campaign/state.js';

const resource = (iconId,name,amount,delta,action)=>`<button class="resource${Number(amount)>=1000?' four-digits':''}" data-act="${action}" title="${e(name)}${delta === null ? '' : ' · '+signed(delta)+' / turn'}">
    ${icon(iconId,23)}<span><b>${amount}</b>${delta === null ? '' : `<i class="${delta<0?'red':'green'}">${signed(delta)}</i>`}<small>${name}</small></span>
  </button>`;

export function header(s) {
  const f = s.factions[0], income = forecast(s);
  return `<button class="map-brand" data-act="menu" aria-label="Game menu">${icon('concord',37)}${wordmark}</button>
    <div class="resources">
      ${resource('credits','Credits',f.credits,income.net,'economy')}
      ${resource('ore','Alloy',f.ore,income.ore,'economy')}
      ${resource('science','Science',f.science,income.science,'research')}
      ${resource('orders','Orders',f.orders+'<em> / '+(f.issued??maxOrders(s,0))+'</em>',null,'economy')}
    </div>
    <div class="top-actions">${tool('guide','book','Field guide (?)')+tool('menu','menu','Campaign menu')}</div>`;
}

export function navigation(s,scenario=null) {
  const f = s.factions[0], a = s.admiral, rank = availableRank(s);
  const voyage=voyageStatus(s);
  const posted=voyage.ready || (!voyage.v && s.turn>=2);
  const war = s.factions.some(o=>o.id && !o.eliminated && hostile(s,0,o.id));
  const unread = debrief(s)?.unread || s.history.some(entry=>entry.turn===s.turn && ['battle','warning','diplomacy'].includes(entry.kind));
  const builds=completions(s).length;
  const nav = (act,text,glyph,hot=false,count=0)=>`<button data-act="${act}" class="nav-item ${hot?'marked':''}" title="${text}${count?' · '+count+' finished this turn':''}">${icon(glyph,22)}<span>${text}</span>${count?'<b class="nav-count" aria-label="'+count+' finished this turn">'+count+'</b>':''}</button>`;
  return `<button class="officer ${rank||posted?'marked':''}" data-act="rank" aria-label="Admiral · ${e(ADMIRALS[a.id].name)}" title="${e(ADMIRALS[a.id].name)} · ${a.xp} XP${rank?' · Promotion ready':''}">
    ${portrait(a.id)}<span>${rank?'Promote':posted?'Voyage':'Admiral'}</span></button>
    ${nav('colonies','Colonies','orbit',false,builds)}
    ${nav('fleets','Fleets','fleet')}
    ${nav('research','Research','science',!f.research && researchOptions(s).some(t=>t.available))}
    ${nav('diplomacy','Diplomacy','diplomacy',war)}
    ${nav('log','Logbook','journal',unread)}
    ${nav('victory','Victory','crown',s.factions.some(o=>o.alignment>0) || capitalAlerts(s).length)}
    <div class="nav-spacer"></div>
    ${scenario?nav('scenario-info','Goals','star'):nav('skirmish','Battle','battle')}`;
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
  const income=stats(s), f=s.factions[0], race=priorityNetwork(s);
  const rivals=capitalAlerts(s);
  const watch=rivals.length===1?FACTIONS[rivals[0].id].short+' · 2/3 capitals':rivals.length?'Two rivals · 2/3 capitals':'';
  const task = (act,ico,heading,details,kind='')=>{
    const alert=watch && act==='victory' && heading!==watch;
    return `<button class="directive ${kind} ${alert?'two-alerts':''}" data-act="${act}">
      ${icon(ico,21)}<span><b>${heading}</b><small>${details}</small>
      ${alert?`<small class="capital-alert">${icon('crown',14)} ${watch}</small>`:''}</span>${icon('right',14)}</button>`;
  };
  const dispatch=debrief(s);
  if(dispatch?.unread) return task('log/battles','journal',e(dispatch.brief),'Review delegated defenses',dispatch.lost.length?'urgent':'');
  if (race) {
    const {id,ours,progress,missing,shortfall,captures}=race;
    if(race.tied) return task('victory','alert',`Tied at ${progress}/${TIDE_TURNS} alignment`,'Check the Legacy tiebreak','urgent');
    if(!ours) return task('victory','alert',`${FACTIONS[id].short} · ${progress}/${TIDE_TURNS} aligned`,captureGoal(captures),'urgent');
    if(missing && income.colonies<3) return task('victory','alert','Need three colonies','Restore the beacon network','urgent');
    if(missing) return task('victory','alert','Restore '+missing+(missing===1?' beacon':' beacons'),'Alignment will recede','urgent');
    if(shortfall) return task('victory','alert','Short '+shortfall+' credits','Beacon funding at risk','urgent');
    if(race.ready) return task('victory','beacon',`Alignment · ${progress}/${TIDE_TURNS}`,'Protect your beacons');
  }
  if (watch) return task('victory','crown',watch,'One more wins Dominion','urgent');
  if (s.turn===FINAL_TURN) return task('victory','crown','Final turn','Check the Legacy standings');
  if (!income.colonies && f.orders) {
    const ark=navy(s).find(t=>t.ships.some(u=>u.type==='colony'));
    if (ark) return task('target/'+ark.at+'/'+ark.id,'colony','Find a new home','Landing fee waived','urgent');
  }
  if(income.credits+f.credits<0) {
    const y=forecast(s);
    if(y.atRisk) {
      const best=bestIncomeColony(s);
      return task(best?.gain?'jobs/'+best.w.id:'economy','alert','Crew at risk · '+e(y.atRisk.name),y.shortfall+' credits short'+(best?.gain?' · Review jobs':''),'urgent');
    }
  }
  if (!f.orders) return task('end-turn','clock','Orders spent','End turn to replenish');
  if (income.colonies===1 && s.turn<=5 && navy(s).some(team=>team.ships.some(u=>u.type==='colony')))
    return task('prospects','colony','Found a second home','Compare colony sites');
  if (s.turn+TIDE_TURNS<=FINAL_TURN && income.beacons===2 && has(s,0,'beacon') && owned(s).some(site=>!site.project && !site.buildings.includes('beacon')) &&
     !owned(s).some(site=>site.project?.key==='beacon')) return task('colonies/beacon','beacon','One beacon to go','Compare construction sites');
  if (availableRank(s)) return task('rank','orders','Promotion available','Choose a skill');
  if (!f.research && researchOptions(s).some(t=>t.available)) return task('research','science','Choose research','Science carries over');
  const w = s.worlds[3];
  const mission=voyageStatus(s);
  if (mission.ready) return task('voyage','star','Voyage complete','Choose a '+(mission.route.kind==='ship'?'ship':'colony'));
  if (!mission.v && s.turn>=2 && s.turn<=4) return task('voyage','book',mission.story.title,'Your personal voyage');
  if(s.turn<=4) {
    const ready=w.vault && navy(s).find(team=>{
      if(!isArmed(team) || !team.moves) return false;
      const preview=flight(s,team,w.id);
      return !preview.reason && preview.next===w.id;
    });
    if(ready) return task('target/3/'+ready.id,'battle','Optional gate battle',e(ready.name)+' → '+e(w.name));
    const idle=owned(s).find(site=>!site.project && Object.keys(CATALOG).some(key=>!blueprint(s,site,key).reason));
    if(idle) return task('build/'+idle.id,'industry','Build at '+e(idle.name),'An idle colony can start work');
  }
  if (s.turn>=5 && s.turn<=7 && !f.ministers?.length && !f.policy)
    return task('council','concord','Concord council','Consider a policy or minister');
  if (offers(s).length) return task('tide','gate','High tide · New lane','Preview a public shortcut');
  if (tideOpen(s)) return task('tide','gate','High tide',s.turn%6===0?'Last turn for gate jumps':'Two turns of gate travel');
  return task('tide','gate','The Broken Tide',`Gates open in ${nextTide(s)} turn${nextTide(s)!==1?'s':''}`);
}

function linkNote(s,w) {
  const p=publicLane(s);
  const other=p && (p.to===w.id?p.from:p.from===w.id?p.to:null);
  const choices=p?[]:offers(s).filter(pair=>pair.from===w.id||pair.to===w.id);
  if (other==null && !choices.length) return '';
  const action=choices.length===1?'preview-lane/'+choices[0].from+'/'+choices[0].to:'tide';
  return `<button data-act="${action}" class="world-memory">
      <b>${icon('jump',17)} ${p?'Public lane to '+e(s.worlds[other].name):'Open a public lane'}</b>
      <small>${p?'Permanent · Both directions':'Preview · High tide only'} ${icon('right',14)}</small>
    </button>`;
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
  const access=siteAccess(s,w);
  if(!selected && access) return {id:'diplomacy/'+w.owner, label:'Diplomacy',glyph:'diplomacy',access};
  const f=fleetCandidate(s,w,selected);
  if (f && f.at!==w.id) {
    const diff = flight(s,f,w.id);
    if (diff.reason==='Closed border') return {id:'diplomacy/'+s.worlds[diff.next].owner,label:'Diplomacy',glyph:'diplomacy',preview:diff,fleet:f,border:true};
    return { id:`jump/${f.id}/${w.id}`,label:diff.threat?'Engage':'Jump',glyph:diff.threat?'battle':'jump',reason:diff.reason,preview:diff,fleet:f,access };
  }
  if (w.event && f?.at===w.id && w.owner<=0) return { id:'signal/'+w.id,label:'Investigate',glyph:'signal' };
  if (f?.at===w.id && f.destination===null && f.ships.some(u=>u.type==='colony') && w.owner<0) {
    return { id:'settle/'+f.id,label:'Settle',glyph:'colony',reason:settleReason(s,w) };
  }
  if (f && f.at===w.id && f.destination!==null) {
    const {preview,border,dest}=itinerary(s,f.id);
    if(border!=null) return {id:'diplomacy/'+border,label:'Diplomacy',glyph:'diplomacy',preview,fleet:f,border:true,dest};
    return { id:`jump/${f.id}/${f.destination}`,label:preview.threat?'Engage':'Continue',glyph:preview.threat?'battle':'move',reason:preview.reason,preview,fleet:f,dest };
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
        ${action.border?`<p class="reason">${FACTIONS[s.worlds[preview.next].owner].short} border closed. Trade opens passage.</p>`:''}
        ${important(preview.threat?'primary conflict-button':'primary')}${why}
        ${action.dest ? button('clear-course/'+f.id,'Clear course to '+e(action.dest.name),'close','small ghost'):''}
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
  const outlook=colonyForecast(s,w),y=outlook.rates,project=w.project;
  const job = project ? CATALOG[project.key] : null;
  const turns=outlook.project;
  return `<section class="detail-section">
    ${label('Production',statusIcon('industry',y.work+' / turn'))}
    ${project ? `<button data-act="project/${w.id}" class="job-card">
      <span class="spread"><b>${job.name}</b><small>${turns} turn${turns===1?'':'s'}</small></span>
      ${bar(job.work-project.remaining,job.work,'var(--gold)')}</button>` :
      button('build/'+w.id,'Build a project','plus','primary wide-btn')}
    <div class="built-items">${built}${w.charter ? `<span>${icon(CHARTERS[w.charter].icon,15)} ${CHARTERS[w.charter].name}</span>`:''}</div>
    ${jobLink(w,outlook)}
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
  const stats = own ? [['pop',population(w),'Population'],['credits','+'+y.credits,'Credits'],['ore','+'+y.ore,'Alloy'],['science','+'+y.science,'Science']] :
    [['ore',w.ore,'Alloy'],['science',w.science,'Science'],[w.harsh?'lock':'sprout',w.harsh?'Harsh':'Yes','Habitable']];
  const lines = explored || own ? `<div class="resources-line">${stats.map(([glyph,value,title])=>`<div><span>${icon(glyph,16)}${value}</span><small>${title}</small></div>`).join('')}</div>` : '';
  const detail = w.vault ? `<div class="vault-note"><b>${icon('gate',17)} Guarded cache</b><p>Defeat the Wardens for ${w.id===28?60:30} credits, ${w.id===28?70:35} alloy and a chart of all gates.</p></div>` :
    !explored ? '<p class="brief">Survey by sending a fleet into orbit.</p>' :
    w.harsh && !own && !s.factions[0].tech.includes('bios') ? '<p class="brief">Research Living domes to settle this world.</p>' : '';
  const ordered = current && current.at!==w.id;
  const danger = intel(s,w);
  const cost = action.preview ? `1 order${action.preview.cost ? ' · '+action.preview.cost+' cr' : ''}` : action.id.startsWith('settle/') ? (landingFee(s) ? '1 order · 15 cr' : '1 order · No fee') : '';
  const nextStop=action.preview?.next!=null?s.worlds[action.preview.next]:null;
  const routeName=action.dest && nextStop && nextStop!==action.dest ? 'Next '+e(nextStop.name)+' · ' : '';
  const access=siteAccess(s,w);
  const entry=access?.trade ? 'Trade visits only' : 'Closed border';
  const issue=access ? `<button class="access-note" data-act="diplomacy/${w.owner}">
    <b>${icon('diplomacy',15)} ${entry} · ${faction.short}</b>
    <span>${access.trade?'A visit cannot take this system. ':''}${access.terms}</span>
    ${access.late?'<span class="gold">A funded network could finish before then.</span>':''}
  </button>` : '';
  const brief = action.access && !current ? entry+' · '+(access.late?'Race at risk':faction.short) :
    action.access?.trade && !action.reason && !action.preview?.threat ? 'Visit only · '+(nextStop && nextStop!==w ? 'Via '+e(nextStop.name) : cost) :
    action.border ? 'Closed border · '+FACTIONS[nextStop.owner].short : action.dest ? routeName+(action.reason||cost) :
    action.reason ? e(action.reason) : action.fleet
    ? `<span class="brief-fleet">${e(action.fleet.name)}</span> · ${cost}`
    : cost || desc;
  return `<div class="mobile-brief">
    <button class="sheet-title" data-act="expand" aria-expanded="${!!v.expanded}">
      ${planetArt(w.type)}<span><b>${e(w.name)}${action.dest?' → '+e(action.dest.name):''}</b><small class="${action.reason||action.border?'blocked':''}">${brief}</small></span>${icon(v.expanded?'down':'up',17)}</button>
      ${button(action.id,action.label,action.glyph,'primary',disabled(action.reason))}
    </div>
    <div class="inspector-scroll scroller">
    <div class="world-banner" style="--planet:${biome.color}">
      <div class="world-image">${planetArt(w.type)}</div>
      <div class="banner-name"><span style="color:${color}">${icon(faction?.crest || (w.vault?'warden':'orbit'),16)} ${name}</span><h2>${e(w.name)}</h2><p>${desc}</p></div>
    </div>
    ${issue}
    ${lines}
    ${ordered ? body : ''}
    ${detail}${danger}${linkNote(s,w)}
    ${w.post?`<div class="world-memory"><b>${icon('star',17)} ${postName(w.post)}</b></div>`:''}
    ${explored && w.heritage?.id===0 ? `<button data-act="memory/${w.id}" class="world-memory">
        <b>${icon('journal',17)} ${DISCOVERIES[w.heritage.key].name}</b>
        <small>${DISCOVERIES[w.heritage.key].choices[w.heritage.choice][0]} ${icon('right',14)}</small>
      </button>`:''}
    ${ordered || (action.access && !current) ? '' : body}
    ${access?.trade && !current ? `<div class="visit-choose">${button('choose-fleet','Choose a fleet to visit','fleet','small')}</div>` : ''}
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
