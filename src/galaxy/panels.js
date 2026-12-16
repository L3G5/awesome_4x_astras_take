import { shareCampaign } from '../ui/share.js';
import { $, $$, button, icon, tool, panel, escape as e, label, bar, price, shipArt, planetArt, portrait, pad, statusIcon, signed, disabled, vignette } from '../ui/common.js';
import { ADMIRALS, SPECIES, BIOMES, FACTIONS, PROJECTS, CATALOG, TECH, SHIPS, RANKS, CHARTERS, DISCOVERIES, FLEET_CAP, FINAL_TURN, TIDE_TURNS, NAVY_CAP } from '../campaign/catalog.js';
import { fleetOf, at, navy, owned, stats, pactYield, forecast, workTurns, slots, blueprint, has, known, surveyed, relation, researchOptions, landingFee, settleReason, flight, health, stars, repairAmount, availableRank, capacityUsed, power } from '../campaign/state.js';
import { DESIGNS, MINISTERS, POLICIES, councilReason, policyOf, seats, TERM, HIRE_COST } from '../campaign/council.js';
import { changeInOutput } from './jobs.js';
import { voyageStatus, candidates, postName, MILESTONES, closingLine } from '../campaign/voyages.js';
import { tradeReason, discoveryReason } from '../campaign/actions.js';
import { debrief, findCrew } from '../campaign/dispatches.js';
import { previewTravel } from '../../work/routes/travel.js';
import { itinerary } from '../campaign/planning.js';
import { watchBoard } from './watch.js';
import { decidingMoment, sharedFinish } from '../campaign/finale.js';
import { pathsFrom } from '../campaign/atlas.js';
import { networks, captureGoal, intervention } from '../campaign/networks.js';
import { standings } from '../campaign/turns.js';
import { TYPES } from '../../work/helm/helm.js';
import { arenaPreview, lineUp } from '../battle/lobby.js';
import { ordersText } from '../battle/scenarios.js';
import { encounter, refuge, supportOptions, sendSupport, canWithdraw, captureText, commandLabel } from '../campaign/conflict.js';
import './panels.css';

const back = (title='Back')=>button('close-panel',title,'back','ghost');
const badges = (ore,sci)=>`<span class="price">${icon('ore',15)}${ore} ${icon('science',15)}${sci}</span>`;
const qty = (n,unit)=>`${n} ${unit}${n===1?'':'s'}`;

export function prospects(s) {
  const ark = navy(s).find(f=>f.ships.some(u=>u.type==='colony'));
  const choices = [1,2].map(n=>s.worlds[n]).filter(w=>w.owner===-1);
  panel({ title:'Found a second home',eyebrow:'Expedition · Starting worlds',size:'medium site-choices',
    body:`<p class="lead">Send your ark to either world. Landing costs one more order and 15 credits.</p>
      <div class="twocol prospects">${choices.map(w=>{
        const plan=ark && flight(s,ark,w.id);
        const exits=pathsFrom(s,w.id).filter(n=>n!==0 && n!==3).length;
        return `<section class="box stack">
          ${planetArt(w.type)}<h3>${e(w.name)}</h3><p>${BIOMES[w.type].name} · ${w.ore>w.science?'Rich in alloy':'Rich in science'}</p>
          ${badges(w.ore,w.science)}
          <small class="leg-count" title="Lanes besides the links to home and the gate">${qty(exits,'outward lane')}</small>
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
    body:`<p class="lead">${landingFee(s)?'Your ark becomes a permanent settlement.':'Your last colony fell. Landing fee waived.'} Choose the colony’s specialty.</p>
      <div class="stack choices">${Object.entries(CHARTERS).map(([key,c])=>
        `<button class="option-row" data-act="settle-as/${id}/${key}" ${disabled(reason)}>
          ${icon(c.icon,24)}<div class="grow"><h4>${c.name}</h4><p>${c.effect}</p></div>${icon('right')}</button>`).join('')}</div>
      ${reason ? `<p class="gold">${reason}</p>`:''}`,
    foot:`<span class="push row">${statusIcon('credits',landingFee(s))}${statusIcon('orders','1 order')}</span>${back('Cancel')}` });
}

const signalImage=key=>vignette(Object.keys(DISCOVERIES).indexOf(key),'signals');

export function memory(s,id) {
  const w=s.worlds[id];
  if(w.heritage?.id!==0)return;
  const {key,choice}=w.heritage;
  const event=DISCOVERIES[key], path=event.choices[choice];
  panel({title:event.name,eyebrow:'Expedition log · '+e(w.name),
    body:`<div class="stack">${signalImage(key)}<p class="lead">${event.story}</p>
      <div class="box"><h4 class="gold">${path[0]}</h4><p>${path[1]}</p></div></div>`,
    foot:back('Close')});
}

export function discovery(s,id) {
  const w=s.worlds[id], event=DISCOVERIES[w.event];
  if (!event) return;
  panel({title:event.name,eyebrow:`Signal · ${e(w.name)}`,
    body:`<div class="signal-picture">${signalImage(w.event)}</div>
    <p class="lead">${event.story}</p>
    <div class="stack choices">${event.choices.map(([name,effect],i)=>{
      const reason = discoveryReason(s,w,i);
      return `<button class="option-row" data-act="resolve/${id}/${i}" ${disabled(reason)}>
        <div class="grow"><h4>${name}</h4><p>${effect}</p>${reason?`<small class="gold">${reason}</small>`:''}</div>${icon('right')}</button>`;
    }).join('')}</div>`,
    foot:`<span class="tiny muted push">+2 XP · No orders required</span>${back('Decide later')}` });
}

const constructionLimit=(s,n)=>s.turn+n>FINAL_TURN?
  '<small class="project-reason">Too late at this pace · campaign ends on turn '+FINAL_TURN+'</small>':'';

export function building(s,id,tab='projects',replace=null,origin=null) {
  const w=s.worlds[id], ships=tab==='ships', full=w.buildings.length>=slots(s,w);
  if (w.project) return project(s,id,origin);
  const list=ships ? SHIPS : PROJECTS;
  const designs=ships && has(s,0,'modular');
  const options=Object.keys(list).map(key=>blueprint(s,w,key,0,ships?null:replace));
  const head=`<div class="spread wrap">
    <div class="group">${button('build/'+id+'/projects','Infrastructure','industry','small '+(!ships?'chosen':''))}
      ${button('build/'+id+'/ships','Ships','ship','small '+(ships?'chosen':''))}</div>
    <span class="tiny muted">${ships?capacityUsed(s,0)+' / '+NAVY_CAP+' ships':w.buildings.length+' / '+slots(s,w)+' slots'}</span></div>`;
  const el=panel({title:`Build at ${e(w.name)}`,eyebrow:'Construction · 1 order',size:'medium construction',onBack:origin?.returnToList,
    body:`${head}
      ${designs?`<div class="design-picker">
        <label>Ship design <select id="design">${Object.entries(DESIGNS).map(([key,d])=>`<option value="${key}">${d.name}</option>`).join('')}</select></label>
        <span id="design-effect" aria-live="polite">${DESIGNS.standard.effect}</span></div>`:''}
      ${ships && !w.buildings.includes('yard') ? '<p class="gold reason">Build a shipyard here first.</p>':''}
      ${full&&!ships ? `<label class="row replace">If full, replace
        <select id="replace"><option value="">Choose a building</option>
        ${w.buildings.map(k=>`<option value="${k}" ${replace===k?'selected':''}>${CATALOG[k].name}</option>`).join('')}</select>
        </label><small>A slot at 6, 10 or 14 workers, or Orbital works, can save the selected building. Forecasts assume your current jobs and research.</small>` : ''}
      <div class="projects">${options.map(plan=>`<button data-act="commission/${id}/${plan.key}" class="project-option ${plan.key===origin?.key?'recommended':''}" data-replace="${replace||''}" ${disabled(plan.reason)}>
        <span class="project-title">${ships ? shipArt(plan.key) : icon(plan.icon,21)}<b>${plan.name}</b></span>
        <p>${plan.effect}</p>${changeInOutput(s,w,plan,replace)}
        <span class="spread">${price(plan.credits,plan.ore)}<span class="tiny">${qty(plan.turns,'turn')}</span></span>
        ${plan.reason ? `<small class="project-reason">${plan.reason}</small>`:constructionLimit(s,plan.turns)}</button>`).join('')}</div>`,
    foot:`<div class="row push">${price(s.factions[0].credits,s.factions[0].ore)}${statusIcon('orders',s.factions[0].orders+' left')}</div>${back(origin?'Colonies':'Close')}` });
  if(designs) $('#design',el).onchange=event=>{
    $('#design-effect',el).textContent=DESIGNS[event.target.value].effect;
  };
  if ($('#replace',el)) $('#replace',el).onchange=event=>building(s,id,tab,event.target.value || null,origin);
  if(origin) {
    el.returnToList=origin.returnToList;
    for(const b of $$('[data-act^="build/"]',el)) b.onclick=event=>{
      event.stopPropagation();building(s,id,b.dataset.act.split('/')[2],null,origin);
    };
  }
}
export function project(s,id,origin=null) {
  const w=s.worlds[id], q=w.project, item=blueprint(s,w,q.key,0,q.replace);
  const remaining=workTurns(s,w,q.remaining);
  const el=panel({title:item.name,eyebrow:`In progress · ${e(w.name)}`,size:'compact',onBack:origin?.returnToList,
    body:`<div class="stack"><p class="lead">${item.effect}</p>${q.design?`<p class="cyan">${DESIGNS[q.design].name} · ${DESIGNS[q.design].effect}</p>`:''}${changeInOutput(s,w,item,q.replace)}
      ${constructionLimit(s,remaining)}
      ${label(qty(remaining,'turn')+' left', (item.work-q.remaining)+' / '+item.work+' work')}
      ${bar(item.work-q.remaining,item.work)}
      ${q.replace ? `<p>This projection depends on your current jobs and research. ${CATALOG[q.replace].name} stays if a slot opens by completion.</p>`:''}
      <p>Cancel to recover ${Math.floor(q.credits*.8)} credits and ${Math.floor(q.ore*.8)} alloy. Work and orders are spent.</p></div>`,
    foot:button('scrap/'+id,'Cancel project','close','danger push')+button('close-panel',origin?'Colonies':'Keep building') });
  if(origin) el.returnToList=origin.returnToList;
}

export function research(s) {
  const f=s.factions[0], income=stats(s).science, options=researchOptions(s);
  const active=TECH[f.research];
  const available=options.some(t=>t.available);
  const el=panel({title:'Research',eyebrow:'Concord academy',size:'large tech',
    body:`<div class="research-summary">
      <span>${statusIcon('science',f.science+' stored')} <span class="tiny green">+${income} / turn</span></span>
      <span class="muted">${!available?'All research complete':active?'Studying '+active.name+' · Switch freely.':'Switch freely. Stored science carries over.'}</span>
      ${available?button('research-view','Full tree',null,'small ghost pick-view','aria-controls="technology-list"'):''}</div>
      <div class="tech-tree ${available?'quick':''}" id="technology-list">${['Travel','Defense','Industry','Discovery'].map((name,i)=>`<section>${label(name)}
        ${options.filter(t=>t.branch===i).sort((a,b)=>a.cost-b.cost).map(t=>{
          const rival=t.excludes && TECH[t.excludes].name;
          const missing=t.blocked?'Chose '+rival:t.missing.map(k=>TECH[k].name).join(' + ');
          const need=Math.max(t.cost-f.science,0);
          return `<button data-act="study/${t.key}" class="tech-item ${t.active?'current':t.done?'done':''}" ${disabled(t.done?'Researched':t.active?'Researching':missing)}>
            <span class="spread">${icon(t.icon,21)}<span class="tiny">${t.done?'Completed':statusIcon('science',t.cost)}</span></span>
            <b>${t.name}</b><p>${t.effect}${rival && !t.blocked && !t.done?`<small class="fork">Completing this rules out ${rival}.</small>`:''}</p>
            <span class="tech-status">
              ${t.done?icon('check',16):missing?icon('lock',14)+missing:`${t.active?'Active · ':''}${income?qty(Math.max(1,Math.ceil(need/income)),'turn'):'No income'}`}
            </span>
            ${t.active?bar(f.science,t.cost,'var(--violet)'):''}
          </button>`;
        }).join('')}</section>`).join('')}</div>`,
    foot:`<p class="push">${f.tech.length} completed · One discovery per turn</p>${back('Close')}` });
  const toggle=$('.pick-view',el);
  if(toggle) toggle.onclick=event=>{
    event.stopPropagation();
    const quick=$('.tech-tree',el).classList.toggle('quick');
    toggle.textContent=quick?'Full tree':'Available';
    $('.panel-content',el).scrollTop=0;
  };
}

function voyageLinks(s,key) {
  if(key==='keeper') {
    const site=s.worlds.find(w=>known(s,w.id) && w.vault);
    return site?button('goto/'+site.id,'Find '+e(site.name),'gate','accent') : button('fleets','Explore the Reach','fleet','accent');
  }
  if(key==='echo') {
    const signal=s.worlds.find(w=>w.event && surveyed(s,w.id) && w.owner<=0);
    return signal?button('goto/'+signal.id,'Signal at '+e(signal.name),'signal','accent') : button('fleets','Survey with a scout','fleet','accent');
  }
  if(key==='watch' && !has(s,0,'shield')) return button('research','Research Deflector fields','science','accent');
  if(key==='reply' && !has(s,0,'physics')) return button('research','Study Resonance theory','science','accent');
  if((key==='harbor'||key==='tender') && !owned(s).some(w=>w.home!==0)) return button('fleets','Send an ark','colony','accent');
  const project={watch:'bastion',tender:'yard',reply:'lab'}[key];
  return project ? button('colonies/'+project,'Compare sites · '+PROJECTS[project].name,'industry','accent') : button('colonies','Visit colonies','orbit','accent');
}

function career(s,short=false) {
  const events=s.admiral.voyage?.events;
  if(!events?.length) return '';
  return `<div class="service-events">${(short?events.slice(-1):events).map(evt=>
    `<p><span class="tiny">T${pad(evt.turn)}</span> ${MILESTONES[evt.kind]} · ${e(s.worlds[evt.world].name)}</p>`).join('')}</div>`;
}

function voyageCard(s) {
  const {story,route,complete,ready,name,lost,progress,total}=voyageStatus(s);
  const detail=complete?route.post+' · '+e(name)+(lost?' · Lost':''):ready?'Objective met · Choose a recipient':route ? progress+' / '+total+' · '+route.task : 'Choose a promise for this campaign';
  return `<button class="voyage-card" data-act="voyage">${icon(complete?'star':'book',23)}
      <span class="grow"><span class="tiny gold">Personal voyage</span><b>${story.title}</b><small>${detail}</small></span>${icon('right',18)}</button>`;
}

export function voyage(s) {
  const {story,v,route,progress,total,caption,ready,complete,lost,name}=voyageStatus(s);
  const targets=candidates(s);
  const goal=path=>`<b>${path.name}</b><p>${path.task}</p><span class="tiny gold">${path.post}</span><p>${path.reward}</p>`;
  const intro=`<div class="voyage-voice">${portrait(s.admiral.id)}<p>${story.opening}</p></div>`;
  const finished=complete?`<div class="box stack">
    <h3 class="gold">${e(name)} · ${route.post}</h3><p>${route.reward}</p>
    ${lost?`<p class="red">${route.kind==='ship'?'The ship has left the fleet. Its crew’s service is recorded here.':'The colony is no longer part of the Concord.'}</p>`:''}
    <p class="quote">${route.coda}</p>${career(s)}</div>`:'';
  const targetRows=targets.map(item=>`<button class="option-row" data-act="appoint/${item.id}">
      ${route.kind==='ship'?shipArt(item.type):planetArt(item.type)}
      <div class="grow"><h4>${e(item.name)} ${item.stars?'<span class="gold">'+'★'.repeat(item.stars)+'</span>':''}</h4>
      <p>${e(item.detail)}</p>
      ${route.kind==='ship'?`<div class="candidate-record">
        <b class="${item.hp/item.maxHp<.4?'red':'cyan'}">${item.hp}/${item.maxHp} hull</b>
        <span>${qty(item.kills,'kill')}</span>
      </div>`:item.workers!=null?`<small class="cyan">+${qty(item.workers,'worker')} · +3 construction</small>`:''}</div>${icon('right',16)}</button>`).join('');
  const assignment=ready?`<p class="lead">${route.story}</p><div class="box">
      <h4 class="gold">${route.post}</h4><p>${route.reward}</p></div>
      ${label('Choose a '+(route.kind==='ship'?'ship':'colony'),'Permanent')}
      <div class="voyage-targets">${targetRows || `<p>${route.kind==='ship'?'Build a scout or warship to take the post.':'Claim an eligible colony first.'}</p>`}</div>`:'';
  const active=v && !complete && !ready ? `<div class="box stack">
      ${goal(route)}${bar(progress,total,'var(--gold)')}${label(caption,progress+' / '+total)}
      ${voyageLinks(s,route.key)}
    </div><p>Return here after you meet the objective. Past accomplishments count.</p>`:'';
  const choices=!v?`<p>Your choice sets one optional objective for this campaign.</p>
    <div class="twocol">${story.paths.map((path,i)=>`<button class="story-choice" data-act="promise/${i}">
      ${goal(path)}
      <span class="row cyan">Choose this path ${icon('arrow',16)}</span></button>`).join('')}</div>`:'';
  const note=complete?'Fulfilled on turn '+v.completed:v?'Promised on turn '+v.started:'No orders required';
  panel({title:story.title,eyebrow:'Personal voyage · '+story.voice,size:'medium voyage',
    body:`<div class="stack">${vignette(s.admiral.id,'voyages',route?.name || '')}
      ${!ready && !complete ? intro : ''}${choices}${active}${assignment}${finished}</div>`,
    foot:`<span class="tiny muted push">${note}</span>${button('rank','Admiral','command','ghost')}${back('Close')}`});
}

export function admiral(s) {
  const a=s.admiral, spec=ADMIRALS[a.id],rank=RANKS[a.perks.length], eligible=availableRank(s);
  const picked = RANKS.flatMap(r=>r.choices).filter(c=>a.perks.includes(c.id));
  panel({title:spec.name,eyebrow:'Admiral · '+spec.title,size:'medium',
    body:`<div class="stack"><div class="admiral-profile">${portrait(a.id)}
      <div class="stack"><h3 class="gold">${spec.tag}</h3><p>${spec.description}</p><p class="quote">“${spec.quote}”</p></div></div>
      ${label('Rank '+a.perks.length+'/'+RANKS.length+' · '+(rank ? rank.title:'Full honors'),a.xp+(rank?' / '+rank.xp:'')+' XP')}
      ${bar(a.xp,rank?.xp||a.xp,'var(--gold)')}
      ${rank ? `<p>${eligible?'Choose one skill to keep for the rest of the campaign.':'Earn XP through research, exploration, settlements, growth milestones and victories.'}</p>
        <div class="twocol">${rank.choices.map(c=>`<button class="option-row" data-act="promote/${c.id}" ${eligible?'':'disabled'}>
          <div class="grow"><h4>${c.name}</h4><p>${c.description}</p></div>${icon(eligible?'right':'lock',16)}</button>`).join('')}</div>`:''}
      ${picked.map(c=>`<p><b class="cyan">${c.name}</b> · ${c.description}</p>`).join('')}
      ${button('council','Council · '+POLICIES[policyOf(s.factions[0])].name,'concord','accent')}
      ${voyageCard(s)}
      ${label('Service record')}<div class="deeds">
      ${a.deeds.slice(0,14).map(d=>`<p class="row"><span class="tiny">${pad(d.turn)}</span><span class="grow">${e(d.deed)}</span><span class="tiny gold">+${d.amount} XP</span></p>`).join('')||'<p>Your first voyage awaits.</p>'}
      </div></div>`,
    foot:back('Return') });
}
export function roster(s,arriving=null) {
  const dest = arriving===null ? null:s.worlds[arriving];
  const plans=new Map();
  const el=panel({title:dest ? 'Send a fleet' : 'Fleet registry',eyebrow:dest?e(dest.name):`Concord navy · ${capacityUsed(s,0)} / ${NAVY_CAP} hulls`,size:'medium',
    body:`<div class="registry">${navy(s).map(f=>{
      const forecast=dest ? flight(s,f,dest.id) : null;
      const course=!dest && itinerary(s,f.id);
      const plan=course && previewTravel(s,f.id);
      const steps=plan?.via?.length || 0;
      if(steps) plans.set(f.id,plan);
      const stops=steps ? plan.via.map(n=>e(s.worlds[n].name)).join(' → ') : '';
      const travel=steps ? `<div class="registry-trip">
          <div class="grow"><b>${stops}</b><p>${qty(steps,'order')} at most · ${plan.left}+ left</p></div>
          ${button('travel/'+f.id,steps===1?'Travel 1 jump':'Travel up to '+steps,'route','small gold')}
        </div>`:'';
      const route=course ? `<p class="cyan">To ${e(course.dest.name)}${course.next && course.next!==course.dest ? ' · Next '+e(course.next.name):''}</p>
          ${course.border!=null ? button('diplomacy/'+course.border,'Closed border · '+FACTIONS[course.border].short,'diplomacy','small ghost route-alert') :
            course.preview.reason?`<p class="gold">${course.preview.reason}</p>`:''}`:'';
      return `<div class="registry-row registry-fleet">
        ${shipArt(f.ships[0].type)}
        <div class="grow"><h4>${e(f.name)}</h4><p>${e(s.worlds[f.at].name)} · ${qty(f.ships.length,'ship')} · ${qty(f.moves,'jump')}</p>
        ${forecast ? `<p class="gold">${forecast.reason || qty(forecast.course.length,'jump')+' away'}</p>`:route}</div>
        ${dest?'':button('manage/'+f.id,'Manage',null,'small')}
        ${button(dest?'target/'+arriving+'/'+f.id:'fleet/'+f.id,dest?'Select':'Locate','move','small accent')}
        ${travel}
      </div>`;
    }).join('') || '<p>No ships are in service. Commission one at a shipyard.</p>'}</div>`,
    foot:back('Close') });
  if(plans.size) {
    el.travelPlans=plans;
    $('.panel-content',el).insertAdjacentHTML('afterbegin',`<div class="registry-help">${icon('route',18)}<p>Travel follows a plotted course, one order per jump. It stops for new contacts, unsurveyed systems and fees. It leaves at least one order free.</p></div>`);
  }
}

export function manage(s,id) {
  const f=fleetOf(s,id), w=s.worlds[f.at], orders=s.factions[0].orders;
  const others=at(s,f.at).filter(o=>o.id!==id && !o.owner);
  const repaired = f.ships.every(u=>health(u)>=1);
  const amount = repairAmount(s,0,w,f);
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
          <p>${SHIPS[u.type].name}${u.design?' · '+DESIGNS[u.design].name:''} · ${qty(u.veterancy,'service point')} · ${qty(u.kills,'kill')}</p>${u.post?`<small class="gold">${icon('star',13)} ${postName(u.post)}</small>`:''}</div>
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

export function council(s) {
  const f=s.factions[0],count=f.ministers?.length??0;
  const species=SPECIES[f.species??'terran'];
  const term=f.reformTurn>s.turn?'Next vote · Turn '+f.reformTurn:'Change every '+TERM+' turns';
  const options=(type,items)=>Object.entries(items).map(([key,item])=>{
    const reason=councilReason(s,type,key);
    const active=type==='hire'?f.ministers?.includes(key):policyOf(f)===key;
    const name=type==='hire'?item.role+' · '+item.name:item.name;
    const status=reason || (type==='hire'?'Hire · '+HIRE_COST+' credits':'Adopt policy');
    return `<button class="council-card ${active?'serving':''}" data-act="${type}/${key}" ${disabled(reason)}>
      <span>${icon(item.icon,19)}${name}</span><p>${item.effect}</p>
      <small>${status}${active?icon('check',15):''}</small></button>`;
  }).join('');
  panel({title:'Council',eyebrow:'The Concord · Turn '+s.turn,size:'medium',
    body:`<div class="stack cabinet">
      <p><b class="cyan">${species.name}</b> · ${species.effect}</p>
      ${label('Empire policy',term)}
      <div class="twocol">${options('policy',POLICIES)}</div>
      ${label('Ministers',count+' / '+seats(s)+' seats filled')}
      <p>Each appointment lasts for the campaign. No upkeep. ${seats(s)===1?'A second seat opens at rank 4.':''}</p>
      <div class="twocol">${options('hire',MINISTERS)}</div>
    </div>`,
    foot:statusIcon('credits',f.credits,'push')+button('rank','Admiral','star','ghost')+back('Close')});
}

export function economy(s) {
  const y=forecast(s),f=s.factions[0];
  const o=y.orders;
  const orderHelp=`4 base · +${o.people} population · +${o.colonies} colonies · +${o.marks} cache marks · +${o.research} research · +${o.admiral} command`;
  const alignment = y.payment ? ' · Beacon alignment −25.' : y.aligning ? '. Network unfunded. Reserve 25 credits to advance alignment.' : '. At zero credits, a deficit forces a ship to retire.';
  const rows=[
    ['credits','Credits',f.credits, signed(y.net)+' / turn',`Colonies +${y.credits+y.upkeep-y.partners} · Trade +${y.partners} · Upkeep −${y.upkeep}${alignment}`],
    ['ore','Alloy',f.ore,signed(y.ore)+' / turn','Industrial worlds and extractors supply your shipyards.'],
    ['science','Science',f.science,signed(y.science)+' / turn','Stored until you finish a technology. Changing research is free.'],
    ['orders','Orders',f.orders,s.turn===FINAL_TURN?'Final turn':o.total+' next turn',s.turn===FINAL_TURN?'No further orders will be issued.':orderHelp],
  ];
  panel({title:'Economy',eyebrow:'Turn '+pad(s.turn)+' · The Concord',
    body:`<div class="stack">${y.atRisk && s.turn<FINAL_TURN?`<p class="red">${e(y.atRisk.name)} will leave if the treasury stays ${y.shortfall} credits short. Assign clerks or brokers in Colonies → Jobs.</p>`:''}
    ${rows.map(([glyph,name,value,income,desc])=>`<div class="option-row">
      ${icon(glyph,24)}<div class="grow"><div class="spread"><h4>${name} · ${value}</h4><span class="tiny">${income}</span></div><p>${desc}</p></div>
    </div>`).join('')}
    ${s.turn===FINAL_TURN?'':`<div class="order-progress">
      ${label('Next population order',o.population+(o.staff?' + '+o.staff+' staff':'')+' / '+o.next)}
      ${bar(o.population+o.staff,o.next)}
      <p>Orders increase at 12, 27, 48, 75 population and beyond. Each dispatcher counts as 6. Every 4 colonies and every 2 cache marks also add an order. Unused orders expire.</p>
    </div>`}</div>`,
    foot:button('council','Council','concord','accent push')+button('colonies','Colonies','orbit','ghost')+back('Return') });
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
    const id=target.id,r=relation(s,0,id), spec=FACTIONS[id], y=stats(s,id);
    const network=networks(s).find(a=>a.id===id);
    const finish=network?.ready ? s.turn+network.turns-1 : Infinity;
    const peaceRisk=finish<Math.min(s.turn+6,FINAL_TURN) ?
      `<small class="gold pact-warning">If funded, ${spec.short} could win as turn ${finish+1} begins. Peace would prevent an attack until turn ${s.turn+6}.</small>`:'';
    const rate=pactYield(s), gain=Math.min(25,100-r.trust), warTurn=Math.max(r.truce,s.turn+1);
    const income=rate.credits+' credits'+(rate.science?' and '+rate.science+' science':'')+' per turn';
    const enemy=contacts.find(f=>f.id!==id && !f.eliminated && relation(s,id,f.id).status==='war');
    const trustTip=enemy && s.level!=='calm' ?
      '<small class="gold pact-warning">At war with '+FACTIONS[enemy.id].short+'. At 60+ trust, '+spec.short+' avoids a second front.</small>':'';
    const timing=finish<FINAL_TURN && finish<=s.turn+1 ?
      '<small class="gold pact-warning">'+(finish<warTurn?'They could align before you can attack.':'Cancel now to keep one turn to contest their alignment.')+'</small>':'';
    const deals = {
      aid:['Send aid',`Transfer 25 credits to ${spec.short}. ${gain?'+'+gain+' trust.':'Trust is full.'} Available every other turn.${trustTip}`,'credits'],
      trade:['Open trade',`Pay 15 credits. Both profit and open borders. You earn ${income} while active. Either side can cancel during a truce.`,'trade'],
      endTrade:['Cancel pact',`Trust −20. Lose ${income}. Both recall visitors. War from turn ${warTurn} · Trade from turn ${s.turn+3}.${timing}`,'exit'],
      war:['Declare war','Enter their territory and contest their colonies. Shared fleets separate.','battle'],
      peace:['Make peace',`Six protected turns. ${stats(s).military < y.military ? 'Your fleet is weaker. Pay 40 credits.' : 'No payment needed.'}`,'diplomacy'],
    };
    const acts= r.status==='war'?['peace']:r.status==='trade'?['aid','endTrade']:['aid','trade','war'];
    body=`<div class="admiral-profile">
      ${portrait(id+2)}
      <div class="stack"><h3 style="color:${spec.color}">${spec.name}</h3><h4>${spec.leader}</h4><p>${spec.style}</p></div></div>
      <div class="row wrap"><span class="tag">Trust ${r.trust}</span> · <span class="tag">${y.colonies} colonies</span> · <span class="tag">${y.military} power</span>
      ${r.truce>s.turn?`<span class="tag gold">Truce until ${r.truce}</span>`:''}
      ${network?`<button class="tag gold" data-act="victory">${icon('beacon',15)} ${network.progress}/${TIDE_TURNS} aligned ${icon('right',13)}</button>`:''}</div>
      <div class="stack offers">${target.eliminated?'<p>This government has fallen.</p>' : acts.map(act=>{
        const reason=tradeReason(s,0,id,act), [title,text,ico]=deals[act];
        return `<button data-act="deal/${id}/${act}" class="option-row" ${disabled(reason)}>${icon(ico,20)}
        <div class="grow"><h4 class="${act==='war'?'red':''}">${title}</h4><p>${text}</p>${act==='peace'?peaceRisk:''}${reason ? `<small class="gold">${reason}</small>`:''}</div>${icon('right',16)}</button>`;
      }).join('')}</div>`;
  }
  panel({title:'Diplomacy',eyebrow:'Foreign affairs · 1 order per action',size:'medium diplomacy',body:`<div class="stack channels">${nav}${body}</div>`,
    foot:`<span class="row push">${statusIcon('credits',s.factions[0].credits)}${statusIcon('orders',qty(s.factions[0].orders,'order'))}</span>${back('Close')}` });
}
const symbols = {
  story:'book',voyage:'star',news:'journal',diplomacy:'diplomacy',event:'signal',survey:'new',
  build:'industry',colony:'colony',research:'science',rank:'orders',warning:'alert',
  battle:'battle',gate:'gate',victory:'crown',
};
export function logbook(s,tab='history') {
  const report = tab==='battles', notice=debrief(s);
  const rows = report ? s.battles.map((entry,i)=>
    `<button class="dispatch" data-act="record/${i}"><span class="tiny">${pad(entry.turn)}</span>${icon('battle',16)}
      <span class="grow"><b class="${entry.winner===-1?'muted':entry.ourVictory?'cyan':'red'}">${entry.winner===-1?'Draw':entry.ourVictory?'Victory':'Defeat'} · ${e(entry.name)}</b>
      <p>${FACTIONS[entry.enemy].name} · ${commandLabel(entry)}${entry.captured?' · '+captureText(entry):''}</p></span>${icon('right',16)}</button>`) :
    s.history.map(entry=>{
      const to=entry.world, crew=findCrew(s,entry);
      const act=s.victory?'':crew?'fleet/'+crew.team.id:Number.isInteger(to) && known(s,to)?'goto/'+to : entry.kind==='voyage'?'voyage':entry.kind==='research'?'research':entry.kind==='rank'?'rank':entry.kind==='diplomacy'?'diplomacy':'';
      return `<button class="dispatch" ${crew && !s.victory?'title="Locate '+e(crew.team.name)+'"':''} ${act?'data-act="'+act+'"':'disabled'}><span class="tiny">${pad(entry.turn)}</span>
        ${icon(symbols[entry.kind]||'journal',16)}<span class="grow">${e(entry.text)}</span>${act?icon('right',16):''}</button>`;
    });
  panel({title:'Logbook',eyebrow:'Concord archives',size:'medium',onBack:s.victory?()=>victory(s):null,
    body:`<div class="stack"><div class="group">
      ${button('log/history','Dispatches','journal','small grow '+(!report?'chosen':''))}
      ${button('log/battles','Battle reports','battle','small grow '+(report?'chosen':''))}
    </div>${report && notice?`<p class="lead">${e(notice.brief)} · Turn ${notice.turn}</p>`:''}<div class="dispatch-list">${rows.join('') || '<p>No reports yet.</p>'}</div></div>`,
    foot:back(s.victory?'Campaign results':'Return') });
}

function raceBoard(s,ranking) {
  const active=networks(s);
  if (!active.length) return '';
  const tie=sharedFinish(s,active,ranking);
  const warning=tie?`<aside class="shared-finish">
    <h4>${icon('star',18)} Possible tie on turn ${tie.turn}</h4>
    <p>If funding holds, the final standings will decide the race. ${e(tie.detail)}</p></aside>`:'';
  const rows=active.map(net=>{
    const {id,ours,sites,progress,ready,turns,missing,captures,shortfall,pact,projection}=net;
    const timing=turns===1?'Could finish this turn.':qty(turns,'funded turn')+' to go.';
    let text;
    if(!net.inTime) text='Too late to align. The last payment is made as turn '+FINAL_TURN+' begins. Each beacon still adds 22 Legacy.';
    else if(ours) {
      text=projection.colonies<3?'Settle or retake '+(3-projection.colonies)+(projection.colonies===2?' more colony':' more colonies')+' to support three beacons.':
        missing?'Rebuild '+qty(missing,'beacon')+' to stop losing progress.':
        shortfall?'Find '+shortfall+' more credits by turn end for the 25-credit payment.':
        ready?'25 credits reserved in the forecast. '+timing:'Research the Asterion protocol to start alignment.';
      if(projection.nextBeacons!==sites.length) text+=' Forecast · '+qty(projection.nextBeacons,'site')+' at turn end.';
    } else if(!ready) text='Network interrupted. They need '+qty(missing,'more beacon')+' to resume.';
    else {
      text=timing+' '+captureGoal(captures)+'.';
      const terms=intervention(s,id);
      if(terms) text+=' '+(terms.late?'A funded network could finish before you can attack. ':'' )+terms.terms;
    }
    const tint=!net.inTime?'var(--muted)':ours?'var(--cyan)':ready?'var(--red)':'var(--muted)';
    return `<article class="network" style="--tint:${tint}" data-network="${id}">
      <div class="spread"><h4>${FACTIONS[id].short} · ${qty(sites.length,'beacon')}</h4><b class="tiny">${progress} / ${TIDE_TURNS}</b></div>
      <div class="network-steps" aria-hidden="true">${Array.from({length:TIDE_TURNS},(_,i)=>'<i class="'+(i<progress?'lit':'')+'"></i>').join('')}</div>
      <p>${text}</p>
      <div class="row wrap">${sites.map(w=>button('goto/'+w.id,e(w.name),'beacon','small')).join('')}
        ${ours ? missing?projection.colonies<3 ? button('fleets','Fleets','fleet','small') : button('colonies/beacon','Compare colonies','orbit','small'):shortfall?button('economy','Economy','credits','small'):!ready?button('research','Research','science','small'):'' :
          pact.met ? button('diplomacy/'+id,pact.status==='war'?'At war':pact.status==='trade'?'Trade pact':'Diplomacy','diplomacy','small ghost'):''}
      </div></article>`;
  }).join('');
  return `<section class="network-board">${label('Beacon race','Public sites')}${warning}${rows}</section>`;
}

export function victory(s) {
  const ranking = standings(s), ended = s.victory;
  const y=stats(s);
  const title = !ended?'Paths to victory': ended.winner===0?'The Concord prevails':ended.winner===-1?'The Reach falls silent':'The Concord falls';
  const finalAction=s.battles[0], notice=debrief(s);
  const memoir=voyageStatus(s);
  const epilogue=ended && memoir.complete ? `<article class="box"><h4 class="gold">${memoir.story.title} · ${e(memoir.name)}</h4>
    <p class="epilogue">${e(closingLine(s))}</p>${career(s,true)}</article>` : '';
  const endingArt=ended ? vignette(ended.reason==='Dominion'?3:ended.reason==='Alignment'?4:5,'voyages',
    ended.winner===-1?'Turn '+ended.turn:FACTIONS[ended.winner].name+' · Turn '+ended.turn):'';
  const subtitle = ended ? (ended.winner===-1?'No empire remained.':ended.reason==='Concord defeated'?`On turn ${s.turn}, the Concord lost its last foothold in the Reach.`:`${FACTIONS[ended.winner].name} achieved ${ended.reason} on turn ${s.turn}.`) : '';
  const list=ranking.map(r=>{
    const named = ended || !r.id || relation(s,0,r.id).met;
    const sites = named && !ended ? owned(s,r.id).filter(w=>w.home>=0 && (!r.id || r.capitals<2) && known(s,w.id) || (!r.alignment && r.beacons<3 && w.buildings.includes('beacon'))) : [];
    return `<div class="ranking-row">
      <div class="row">${icon(named?FACTIONS[r.id].crest:'signal',21)}
      <div class="grow">
        <h4 style="color:${named?FACTIONS[r.id].color:'var(--muted)'}">${named?FACTIONS[r.id].name:'Unknown power'}</h4>
        ${named?`<p>${r.eliminated?'Eliminated':`${qty(r.capitals,'capital')} · ${qty(r.beacons,'beacon')} · ${r.alignment}/${TIDE_TURNS} aligned`} </p>`:''}</div>
      <b>${named?r.score:'—'}</b></div>${sites.length ? `<div class="row wrap sites">${sites.map(w=>button('goto/'+w.id,e(w.name),w.buildings.includes('beacon')?'beacon':'crown','small')).join('')}</div>` : ''}</div>`;
  }).join('');
  panel({title,eyebrow:ended ? 'Campaign concluded · '+e(ended.reason) : 'Reach council · Turn '+s.turn+' / '+FINAL_TURN,size:'medium',onBack:ended ? false:null,
    body:`<div class="stack">
      ${ended ? `${endingArt}<div class="deciding-moment"><p class="lead">${e(subtitle)}</p><p>${e(decidingMoment(s,ranking))}</p></div>${notice?button('log/battles',e(notice.brief)+' · Battle reports','journal','accent'):''}${epilogue}
        ${finalAction ? `<button class="dispatch" data-act="record/0">${icon('battle',20)}
          <span class="grow"><b>Last engagement · ${e(finalAction.name)}</b>
          <p>Turn ${finalAction.turn} · ${finalAction.winner===-1?'Draw against ':finalAction.ourVictory?'Victory over ':'Defeat by '}${FACTIONS[finalAction.enemy].name}${finalAction.captured ? ' · '+captureText(finalAction):''}</p></span>${icon('right',16)}</button>`:''}`:''}
      ${ended?'':watchBoard(s)+raceBoard(s,ranking)}
      <div class="win-paths">
        <article>${icon('crown',23)}<h4>Dominion · ${y.capitals}/3</h4><p>Hold three of the four original homeworlds.</p></article>
        <article>${icon('beacon',23)}<h4>Alignment · ${s.factions[0].alignment}/5</h4><p>Run three beacons for five turns at 25 credits per turn.</p>${!ended && y.beacons<3 ? has(s,0,'beacon') ? button('colonies/beacon','Compare sites','industry','small ghost') : button('research','Research','science','small ghost'):''}</article>
        <article>${icon('star',23)}<h4>Legacy · ${y.score}</h4><p>Lead the standings when turn ${FINAL_TURN} ends.</p></article>
      </div>
      ${label('Standings','Legacy')}
      <div>${list}</div>
      ${ended ? `<p>${s.factions[0].surveyed.length} systems surveyed · ${s.factions[0].tech.length} technologies · ${s.admiral.xp} admiral XP</p>` :
        '<p>All beacons are public. A network with fewer than three sites or too little funding loses one step per turn. If several empires finish together, the higher Legacy score wins. Ties go to the empire with more capitals, then to the first in the founding order.</p>'}
      </div>`,
    foot:ended ? button('log','Logbook','journal','ghost push')+button('export','Export','download','ghost')+button('title','Title','exit','primary'):back('Return') });
}

function selectSupport(s,staged) {
  const pool=supportOptions(s);
  if(!pool?.capacity) return confrontation(s);
  const p=s.pending,f=s.factions[0];
  const destination=e(s.worlds[p.world].name);
  const el=panel({title:'Support from '+e(s.worlds[p.from].name),eyebrow:'Reinforce '+e(fleetOf(s,p.lead).name),
    size:'support-picker',onBack:()=>confrontation(s,staged),
    body:`<div class="stack"><p>Jump with ${e(fleetOf(s,p.lead).name)} to ${destination}. Each supporting fleet spends one order and one jump${pool.fee?' plus '+pool.fee+' credits':''}. This replaces its course. Any ship you send can be lost.</p>
      ${label('Ready fleets',qty(f.orders,'order')+' left')}
      ${pool.teams.map(team=>{
        const ark=team.ships.some(u=>u.type==='colony');
        const course=s.worlds[team.destination];
        return `<label class="ship-check support-check">
          <input type="checkbox" value="${team.id}" ${staged.includes(team.id)?'checked':''}>
          ${shipArt(team.ships[0].type)}
          <span class="grow"><b>${e(team.name)} · ${qty(team.ships.length,'ship')}</b>
          <small>${qty(team.moves,'jump')} left${course?' · Bound for '+e(course.name):''}</small>
          ${ark?'<small class="gold">Carries a colony ark</small>':''}</span>
        </label>`;
      }).join('')}
      <p class="tiny muted">Support costs apply when you take command or delegate.</p>
    </div>`,
    foot:`<span class="tiny push" id="support-total" role="status"></span>${button('support-preview','Review fleets','fleet','primary')}`});
  const boxes=$$('input',el);
  const ids=()=>boxes.filter(b=>b.checked).map(b=>+b.value);
  const update=()=>{
    const n=ids().length;
    $('#support-total',el).textContent=n?qty(n,'extra order')+(pool.fee?' · '+pool.fee*n+' credits':''):'Lead fleet only';
    for(const box of boxes) box.disabled=!box.checked && n>=pool.capacity;
  };
  el.oninput=update;
  $('[data-act="support-preview"]',el).onclick=event=>{
    event.stopPropagation();confrontation(s,ids());
  };
  update();
}

export function confrontation(s,staged=[]) {
  const p=s.pending, pool=supportOptions(s);
  const draft=staged.length?structuredClone(s):s;
  if(staged.length && !sendSupport(draft,staged)) return confrontation(s);
  const config=encounter(draft);
  const w=s.worlds[p.world], team=p.attacker===0;
  const safe=refuge(s,0,team?p.from:undefined);
  const deployed = config.ships.some(u=>!u.owner && u.fleet);
  const isLone = config.ships.filter(u=>u.fleet===null).length===1 && !p.defend.length;
  const fallback = !deployed ? 'Local guards defend for this battle only.' : safe===null ? 'No safe fallback. Ships that retreat will be lost.' : 'Fallback · '+e(s.worlds[safe].name);
  const posture = w.vault ? 'Gate encounter' : p.invasion ? (team?'Invasion':'Colony under attack') : team?'Fleet encounter':'Fleet intercepted';
  const retreat=canWithdraw(s);
  const support=staged.length?qty(staged.length,'extra order')+(pool.fee?' · '+pool.fee*staged.length+' credits':''):'';
  const teams=p.attack.concat(staged).map(id=>e(fleetOf(s,id).name)).join(' + ');
  const el=panel({title:`Battle of ${e(w.name)}`,eyebrow:posture+' · Turn '+pad(s.turn),size:'medium encounter',onBack:false,focus:'#panel-title',
    body:`<div class="encounter-grid">${arenaPreview(config)}
      <div class="stack">${lineUp(config,0)}${lineUp(config,1)}</div>
      </div>
      <div class="stack battle-intel">
        <p class="lead">${config.desc}</p><p>${ordersText(config)}</p>
        <div class="row tiny">${icon('retreat',16)} ${fallback}</div>
        ${retreat?`<small class="muted">${p.support?'Withdraw all fleets. Orders and jumps stay spent.':'Withdrawing won’t refund the jump or order.'}</small>`:''}
        ${isLone?'<small class="muted">A lone scout defends this colony. You can delegate these encounters in Settings.</small>':''}
      ${pool?.capacity?`<div class="support-line">
        <div><b>${teams}</b><span>${support?support+' to join':'Ready at '+e(s.worlds[p.from].name)}</span></div>
        ${button('support',support?'Change fleets':'Add support','fleet','small accent')}</div>`:
        p.support?`<p class="support-line">${teams} · Deployed</p>`:''}
      </div>`,
    foot:`${retreat?button('withdraw','Withdraw','retreat','ghost push'):''}
     ${button('simulate','Delegate','auto')+button('command-battle','Take command','battle','primary')}` });
  el.support=staged;
  const option=$('[data-act="support"]',el);
  if(option) option.onclick=event=>{
    event.stopPropagation();selectSupport(s,staged);
  };
}

export function gameMenu(s) {
  panel({title:'Campaign menu',eyebrow:'Turn '+s.turn+' · '+e(s.seed),size:'compact campaign-menu',
    share:{open:()=>shareCampaign({seed:s.seed,leader:s.admiral.id,level:s.level,species:s.factions[0].species},()=>gameMenu(s))},
    body:`<div class="stack">
      <p class="save-alert">Autosave paused. Save in a slot or export before reloading.</p>
      <div class="twocol">${button('scenarios','Scenarios','campaign')+button('skirmish','Fleet battle','battle')}</div>
      <div class="twocol">${button('guide','Field guide','book')+button('map-key','Map key','map')}</div>
      <div class="twocol">${button('tide','Tide routes','gate')+button('settings','Settings','settings')}</div>
      ${button('slots','Saved campaigns','folder','accent','title="Save and load slots (Ctrl or Cmd + S)"')}
      <div class="twocol">${button('export','Export save','download')+button('import','Load file','upload')}</div>
      ${button('title','Return to title','exit','ghost')}
    </div>`,foot:back('Resume') });
}
