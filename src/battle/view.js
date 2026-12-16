import { $, $$, escape as e, button, tool, icon, panel, ask, hint, closePanel, inDialog, sound, shipArt, prefs, timeText } from '../ui/common.js';
import { FACTIONS, SHIPS } from '../campaign/catalog.js';
import { postName } from '../campaign/voyages.js';
import { createOrders } from '../../work/orders/waypoints.js';
import { tacticalOrders, tactics, INTERVAL } from './tactics.js';
import { recordBattle } from './recording.js';
import { FORMATIONS, DEPLOY_ZONE } from '../../work/helm/helm.js';
import { flightSchool } from './lesson.js';
import { briefing, missionBar, completeTrial } from './trials.js';
import { targetList } from './targets.js';
import { Board } from './board.js';
import { groupEditor } from './groups.js';
import { commandRoster } from './roster.js';
import { ARENAS, ordersText, sideName } from './scenarios.js';
import { battleReport } from './report.js';
import { describeBattle } from '../campaign/conflict.js';
import { confirmExit } from './patrol-view.js';
import { openSkirmish } from './lobby.js';
import './battle.css';

const commands = [
  ['move','Move','move','M','Set a destination. The fleet fires on the move.'],
  ['attackMove','Advance','battle','X','Stop to engage contacts along a route.'],
  ['focus','Focus','focus','T','Pursue one enemy ship.'],
  ['escort','Escort','escort','C','Protect a friendly ship.'],
  ['hold','Hold','hold','H','Defend current positions.'],
  ['regroup','Regroup','regroup','R','Reform at the center of the selection.'],
  ['auto','Auto','auto','G','Let the captains maneuver and use abilities.'],
  ['retreat','Retreat','retreat','','Escape from your edge of the battlefield.'],
];
const names = Object.fromEntries(commands.map(([key,label])=>[key,label]));
const prompts = {
  move:'Choose a destination', attackMove:'Set an advance destination', focus:'Choose an enemy to pursue',
  escort:'Pick the friendly ship to protect',deploy:'Place ships inside the blue zone',
};
function orderButton([key,label,glyph,shortcut,desc]) {
  return `<button data-act="command/${key}" class="battle-command" title="${desc}${shortcut ? ' ['+shortcut+']':''}" aria-label="${label}">
    ${icon(glyph,20)}<span>${label}</span>${shortcut ? hint(shortcut):''}</button>`;
}
let abilitiesExplained=false;
const speeds = [.5,1,2,4];
const speedButton = speed=>`<button class="speed" data-act="speed/${speed}" aria-pressed="${speed===1}">${speed}×</button>`;

export function mountBattle(game,{config,finish,exit,practice=null}) {
  const sim=practice?.sim ?? recordBattle(config);
  const drill=practice?.drill;
  let trialResult=null;
  const retry=()=>practice?practice.retry():game.battle(config,finish,exit);
  const orders=createOrders(sim);
  const tactical=tacticalOrders(sim,orders);
  const lesson=config.lesson?flightSchool(sim):null;
  let cueTarget=null, cueMark=null;
  let queueNext=false;
  const ours = sim.ships.filter(u=>u.side === 0);
  const roster=commandRoster(ours);
  const {groups,label:wingName,multi}=roster;
  const all = ()=>ours.filter(u=>u.alive).map(u=>u.id);
  let selected = new Set(all()), paused = true, speed = 1, started = !!practice?.tick, over = false, aim = '', formation = 'line', manual = false;
  let feedbackTime = 0, frame, lastFrame = 0, statusAt = 0, lastDraw = 0;
  const warnings = new Set();
  let distressed = null;
  const groupButton = (id,label,key)=>`<button data-act="wing/${id}" class="wing" title="${e(label)}" aria-pressed="${id==='all'}">${icon(id==='all'?'fleet':'ship',17)}<span>${e(label)}</span>${key>9?'':hint(key)}</button>`;
  const wingButtons = ()=>groupButton('all',multi?'All fleets':'Fleet','A') +
    [...groups.keys()].sort((a,b)=>a-b).map(i=>groupButton(i,wingName(i),i+1)).join('')+
    button('groups','Groups','split','wing-editor');
  $('#app').innerHTML = `<section class="combat${drill?' on-trial':practice?' practicing':''}">
      <header class="combat-header">
        <div class="combat-name">${icon('battle',27)}<div><span class="eyebrow">${drill?'Command trial':practice?'Practice':config.campaign?(game.exercise?game.exercise.title:'Campaign'):config.patrol?'The Bell Run · '+config.leg+'/3':lesson?'Flight school':'Skirmish'} · ${ARENAS[config.arena].name}</span><h3>${e(config.name)}</h3></div></div>
        <div class="scoreboard">
          <div class="b-team blue-team"><span>${sideName(config,0)}</span><b id="blue-score"></b></div>
          <div class="b-time"><strong id="clock"></strong><small>${sim.goal ? 'GOAL '+sim.goal : 'FLEET'}</small></div>
          <div class="b-team red-team"><b id="red-score"></b><span>${sideName(config,1)}</span></div>
        </div>
        <div class="combat-tools"><div class="speed-switch">${speeds.map(speedButton).join('')}</div>
        ${button('speed-menu','1× '+icon('down',12),null,'speed-menu','title="Playback speed"')}
        ${button('pause','Begin','play','primary','id="pause" title="Begin battle [Space]"')}${tool('battle-menu','menu','Battle options')}</div>
      </header>
      <div class="theatre">
        <canvas id="battle-board" tabindex="-1" aria-label="Fleet battlefield. Aim with arrows. Shift moves in smaller steps. Brackets rotate. Enter confirms. Escape cancels."></canvas>
        <button class="target-text" data-act="targets" aria-label="Choose targets [V]" title="Target list [V]">${icon('focus',17)}
          <span>Targets</span>${icon('down',13)}${hint('V')}
          <span class="goal-detail">${sim.goal ? (sim.points.length===1 ? 'Hold the relay' : 'Capture relays') + ' · '+sim.goal+' pts' : 'Defeat the fleet'}</span>
        </button>
        <div id="deploy-tools">
          ${button('queue','Queue','route','small','title="Add a waypoint [Q] or Shift-right-click" aria-pressed="false"')}
          ${button('tactics','Tactics','command','small','hidden title="Group tactics [F]"')}
          ${button('deploy','Arrange','move','small', 'title="Place selected ships before battle (D)" aria-pressed="false"')}
          ${tool('reset-placement','reset','Reset deployment and orders','small','hidden')}
          ${tool('clear-queue','close','Clear queued orders and keep the current order [Backspace]','small','hidden')}
        </div>
        <div class="instant-message" id="battle-notice" role="status"></div>
        <button hidden aria-live="polite" id="hull-alarm" data-act="distress"></button>
      </div>
      <section class="bridge" aria-label="Fleet orders">
        ${drill?missionBar(drill):''}
        <div id="coach" hidden><span id="lesson-count"></span><b id="lesson-guide" role="status"></b>${tool('lesson-end','close','Leave flight school and keep playing','small')}</div>
        <div class="battle-strip">
          <div id="compact-order" role="status"></div>
          <div class="battle-hint" id="b-hint" role="status"></div>
          <div class="b-camera">${tool('b-zoom-in','plus','Zoom in')+tool('b-home','full','Fit battlefield')+tool('b-zoom-out','minus','Zoom out')}</div>
        </div>
        <div class="b-roster">
          <div class="wings">${wingButtons()}</div>
          <div class="units" role="group" aria-label="Your ships">
            ${ours.map(u=>`<button data-act="unit/${u.id}" data-unit="${u.id}" class="unit-card" title="${FACTIONS[u.owner].short} · ${e(u.name)} · ${SHIPS[u.type].name}">
              ${u.post?'<i class="ship-post" aria-label="'+postName(u.post)+'">'+icon('star',13)+'</i>':config.patrol && u.rank?'<i class="ship-post" aria-label="Patrol rank '+u.rank+'">'+icon('star',12).repeat(u.rank)+'</i>':''}${shipArt(u.type)}<span class="unit-label">${e(u.name)}</span><span class="unit-health"><i></i><i></i></span>
              <small>Auto</small></button>`).join('')}
          </div>
        </div>
        <div class="b-command">
          <div id="selection"></div>
          <div class="order-list">${commands.map(orderButton).join('')}</div>
          <div class="specials">
            <button data-act="formation" id="formation" aria-label="Formation"></button>
            <button data-act="ability" id="ability" aria-label="Activate ability" title="Use ready abilities [E]"></button>
          </div>
        </div>
      </section>
    </section>`;
  const unitRows = $$('.unit-card');
  const orderRows = $$('.battle-command');
  const board = new Board($('#battle-board'),sim,config,{
    select,tap,ground,preview,aim:()=>aim,selected:id=>selected.has(id),
    queueing:()=>queueNext,route:orders.route,lesson:()=>cueMark,onRelease:()=>status(true),
  });
  if(drill?.id==='window') board.frameAction();
  const selection = ()=>Array.from(selected,id=>sim.ships[id]).filter(u=>u?.alive);
  const canSteer=()=>selected.size && (['deploy','move','attackMove'].includes(aim) || (queueNext && !aim));
  const setText = (sel,value)=>{
    const node = $(sel);
    if (node.textContent !== String(value)) node.textContent = value;
  };
  const orderState = (node,val)=>{ if (node.getAttribute('aria-pressed') !== String(val)) node.setAttribute('aria-pressed',val); };
  const toggle = ()=>{
    if (over) return;
    paused = !paused;
    if (!paused) {
      distressed=null;
      $('#hull-alarm').hidden=true;
    }
    if (!started && !paused) {
      if(aim==='deploy') aim='';
      sound.play('deploy');
    }
    started = true;
    status(true);
  };
  const announce = (message,kind='')=>{
    const box = $('#battle-notice'); box.textContent = message;box.className = 'instant-message show '+kind;
    feedbackTime = performance.now()+2600;
  };
  function dismissNotice() {
    $('#battle-notice').className='instant-message';
    feedbackTime=0;
  }
  function revealCard(id) {
    const item=unitRows.find(node=>+node.dataset.unit===id);
    if (item) item.scrollIntoView({block:'nearest',inline:selected.size>1?'start':'nearest'});
  }
  function select(ids,add = false) {
    if (over) return;
    const newSet = add ? new Set(selected) : new Set();
    for (const id of ids) {
      const u = sim.ships[id];
      if (!u || u.side || !u.alive) continue;
      if (add && newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
    }
    dismissNotice();
    selected = newSet;
    board.pin=null;
    queueNext=false;
    if (aim!=='deploy' || !selected.size) aim = '';
    if (selected.size) {
      sound.play('select');
      const first=ids.find(id=>selected.has(id)) ?? [...selected][0];
      revealCard(first);
    }
    status(true);
  }
  function issue(which,options={},shift=false) {
    if (!selected.size || over) return;
    const adding=queueNext || shift;
    const explaining=!abilitiesExplained && !lesson && !practice && !adding && ['move','attackMove','focus','escort','hold'].includes(which) &&
      selection().some(u=>u.order==='auto');
    const count=(adding?orders.append:orders.order)(selected,which,{...options,formation});
    if(!count) return announce(orders.error || 'Choose a different target','bad');
    dismissNotice();
    if(!adding) lesson?.onOrder(which,selected);
    manual=true;
    queueNext=false;
    aim='';
    sound.play('order');
    status(true);
    if(explaining) {
      announce('You trigger abilities on these ships. Auto lets captains decide.','instruction');
      feedbackTime=performance.now()+4900;
      abilitiesExplained=true;
    }
    if(adding) {
      const depth=Math.max(0,...selection().map(u=>orders.depth(u.id)));
      announce(depth?'Waypoint '+depth+' · '+names[which]:names[which]+' · First order','good');
    }
  }
  function queue() {
    if(over) return;
    if(!queueNext && !orders.canAppend(selected,aim || 'move')) {
      return announce(orders.queueHint(selected,aim || 'move'));
    }
    dismissNotice();
    queueNext=!queueNext;
    status(true);
  }
  function clearRoute() {
    if (over) return;
    queueNext=false;aim='';
    const cleared=orders.clear(selected);
    if(cleared) announce('Queue cleared · current order kept');
    status(true);
  }
  function tap(u,add,right,shift=false) {
    if (over) return;
    if (u.side) {
      if (aim==='escort') return announce('Escort a friendly ship');
      issue('focus',{target:u.id},shift);
    } else if (aim==='escort' || right) issue('escort',{target:u.id},shift);
    else if (aim==='focus') announce('Pick a red ship to focus');
    else select([u.id],add);
  }
  function destination(p,heading) {
    const relay=sim.points.find(point=>Math.hypot(point.x-p.x,point.y-p.y)*board.scale <= 10);
    return {x:relay?.x??p.x, y:relay?.y??p.y,heading,formation};
  }
  function preview(p,heading,recipients) {
    if (!recipients.size || (aim==='deploy' && p.x>DEPLOY_ZONE)) return [];
    return sim.preview(recipients,aim||'move',destination(p,heading));
  }
  function ground(p,heading,shift=false) {
    if (over) return;
    if (!selected.size) return announce('Select a ship or the whole fleet first');
    if (aim==='focus'||aim==='escort') return announce(prompts[aim]);
    const target=destination(p,heading);
    if(aim==='deploy' && !started) {
      if(p.x>DEPLOY_ZONE) return announce('Place ships inside the blue zone');
      if(!orders.deploy(selected,target)) return announce('Too crowded here. Shift the formation or select fewer ships.');
      manual=true;aim='';
      sound.play('order');status(true);
      announce('Formation placed · ships on Auto','good');
      return;
    }
    issue(aim==='attackMove' ? 'attackMove':'move',target,shift);
  }
  function orderMode(which) {
    if (!selected.size || (which==='deploy'&&started)) return;
    if(!['move','attackMove','focus'].includes(which)) queueNext=false;
    if (prompts[which]) {
      if(which==='deploy' || aim==='deploy') board.pin=null;
      aim = which === aim ? '' : which;
      status(true);
    } else issue(which);
  }
  function wing(id) {
    const ids = id==='all' ? all() : groups.get(+id) || [];
    select(ids);
    if (selection().length) board.reveal(selection()[0]);
  }
  function ability() {
    if (!selected.size) return;
    const count = sim.ability(selected);
    if (!count) { announce('Abilities recharging');return; }
    manual = true;
    announce(count === 1 ? 'Ability engaged' : count+' abilities engaged','good');
    status(true);
  }
  function changeSpeed(n) {
    speed = n;
    $('.speed-menu').innerHTML=n+'× '+icon('down',12);
    for (const el of $$('.speed')) orderState(el,+el.dataset.act.split('/')[1]===n);
  }
  function pickSpeed() {
    const wasPlaying=!paused;
    paused=true;status(true);
    const back=()=>{closePanel();if(wasPlaying) toggle();};
    const box=panel({title:'Battle speed',size:'compact',onBack:back,
      body:`<div class="twocol speed-choices">${speeds.map(n=>button('speed/'+n,n+'×',null,n===speed?'chosen':'')).join('')}</div>`});
    for(const node of $$('[data-act^="speed/"]',box)) node.onclick=event=>{
      event.stopPropagation();changeSpeed(+node.dataset.act.split('/')[1]);back();
    };
  }
  function pickTactic() {
    const {ready}=tactical.readiness(selected);
    if(!started || !ready.length || over) return;
    const wasPlaying=!paused;
    paused=true;status(true);
    const back=()=>{closePanel();if(wasPlaying) toggle();};
    const choices=tactics(sim,0);
    const el=panel({title:'Tactics',eyebrow:ready.length+' of '+selected.size+' ready · Paused',size:'compact',onBack:back,
      body:`<div class="stack">
        <p>Replace routes on ready ships. Each can take a tactic every ${INTERVAL} seconds. Normal orders remain available.</p>
        ${choices.map(o=>button('tactic/'+o.key,`<span class="grow">${o.name}<small>${e(o.detail)}</small></span>`,o.icon,'formation-choice',
          o.command==='escort' && ready.every(id=>id===o.options.target)?'disabled':'')).join('')}
        </div>`,foot:button('close-panel','Back to orders','back','ghost')});
    for(const node of $$('[data-act^="tactic/"]',el)) node.onclick=event=>{
      event.stopPropagation();
      const key=node.dataset.act.split('/')[1];
      const count=tactical.apply(selected,key);
      if(count) {
        manual=true;aim='';queueNext=false;
        sound.play('order');
      }
      back();status(true);
      announce(count?choices.find(o=>o.key===key).name+' · '+count+(count===1?' ship':' ships'):'No ships could take this tactic.');
    };
  }
  function targets() {
    if (over) return;
    const wasPlaying=!paused;
    paused=true;status(true);
    const back=()=>{closePanel();if(wasPlaying)toggle();};
    targetList({sim,aim,queued:queueNext,selected,suggestion:cueMark?.side?cueMark.id:null,onBack:back,onPick:(kind,id)=>{
      back();
      if(kind==='select') {
        aim='';select([id]);board.reveal(sim.ships[id]);
      } else if(kind==='relay') {
        const {x,y}=sim.points[id];
        issue(aim==='attackMove'?'attackMove':'move',{x,y});
      } else issue(kind,{target:id});
    }});
  }
  function assignGroup(index,ids) {
    groups.set(index,[...ids]);
    $('.wings').innerHTML=wingButtons();
    announce(wingName(index)+' assigned · '+ids.length+(ids.length===1?' ship':' ships'));
    status(true);
  }
  function editGroup() {
    const wasPlaying=!paused;
    paused=true;status(true);
    const back=()=>{closePanel();if(wasPlaying)toggle();};
    groupEditor({ships:sim.ships,roster,selected,onBack:back,onSelect:(ids,slot)=>{
      if (slot!==undefined) assignGroup(slot,ids);
      back();select(ids);board.reveal(sim.ships[ids[0]]);
    }});
  }
  function teach() {
    if(!lesson) return;
    const guide=lesson.guidance({started,paused,selected,aim,queued:queueNext,distressed});
    const target=guide?.act ? $('[data-act="'+guide.act+'"]',$('.combat')) : null;
    if(target!==cueTarget) {
      cueTarget?.classList.remove('coached');
      target?.classList.add('coached');
      if(target?.dataset.unit) revealCard(+target.dataset.unit);
      if(game.keyboard && !inDialog()) target?.focus({preventScroll:true});
      cueTarget=target;
    }
    cueMark=guide?.mark;
    $('#coach').hidden=!guide;
    $('.combat').classList.toggle('teaching',!!guide);
    if(guide) {
      setText('#lesson-count',guide.step?guide.step+' / 8':'Rescue');
      setText('#lesson-guide',guide.text);
    }
  }
  let previewShip=null;
  function status(force=false) {
    if (force) board.dirty=true;
    teach();
    const squad = selection(), ship = squad.length===1 ? squad[0] : null;
    const friendly = all().length;
    const enemy = sim.ships.filter(u=>u.side && u.alive).length;
    setText('#clock',timeText(Math.max(0,Math.ceil(sim.duration-sim.time))));
    setText('#blue-score',sim.goal ? Math.floor(sim.score[0]) : friendly);
    setText('#red-score',sim.goal ? Math.floor(sim.score[1]) : enemy);
    const scope = $('#selection');
    const depth=Math.max(0,...squad.map(u=>orders.depth(u.id)));
    const queued=depth?' +'+depth:'';
    const order = (squad.every(u=>u.order===squad[0].order) ? names[squad[0]?.order] : 'Mixed orders')+queued;
    const queueBtn=$('[data-act="queue"]');
    const canQueue=orders.canAppend(selected,aim||'move');
    if(!canQueue) queueNext=false;
    orderState(queueBtn,queueNext);
    queueBtn.disabled=!canQueue;
    $('[data-act="clear-queue"]').hidden=!depth;
    $('.combat').classList.toggle('queue-next',queueNext);
    if(!canSteer() || over) board.pin=null;
    const position=board.pin?`${Math.round(board.pin.x)}, ${Math.round(board.pin.y)}${board.pin.heading==null?'':' · '+Math.round((board.pin.heading*180/Math.PI+360)%360)+'°'}`:'';
    const wingIndex = [...groups].find(([i,ids])=>ids.filter(id=>sim.ships[id]?.alive).length === squad.length && squad.every(u=>ids.includes(u.id)))?.[0];
    const title = !squad.length ? 'Select ships' : ship ? ship.name : squad.length===friendly ? (multi?'All fleets':'Entire fleet') : wingIndex !== undefined ? wingName(wingIndex) : 'Selection';
    const detail = ship ? `${ship.owner ? FACTIONS[ship.owner].short+' · ' : ''}${SHIPS[ship.type].name} · ${Math.ceil(ship.hp)} hull` : squad.length+' ships';
    const desc = squad.length ? `<b>${e(title)}</b><span>${detail} · ${order}</span>` : '<b>Select ships</b><span>Choose a fleet or ship</span>';
    if (scope.innerHTML !== desc) scope.innerHTML=desc;
    const compact = $('#compact-order');
    const count = squad.length;
    previewShip=board.dragOverride();
    const brief = previewShip ? 'Move · '+previewShip.name+' only'
      : !count ? 'Choose a ship or wing'
      : position ? (queueNext?'Queue':aim==='deploy'?'Arrange':names[aim])+' · '+position+' · Enter confirms'
      : queueNext ? 'Queue · '+(prompts[aim] || 'Pick a waypoint or enemy')
      : aim ? `${count} · ${prompts[aim]}`
      : ship ? `${ship.name} · ${Math.ceil(ship.hp)} HP · ${order}${ship.post?' · '+postName(ship.post):''}`
      : `${wingIndex!==undefined && count<friendly?wingName(wingIndex)+' · ':''}${count} ships · ${order}`;
    const statusText=practice && !drill?'Practice · '+brief:brief;
    if (compact.textContent!==statusText) compact.textContent=statusText;
    compact.classList.toggle('targeting',!!aim || queueNext);
    for (const [i,row] of unitRows.entries()) {
      const u = ours[i];
      orderState(row,selected.has(u.id));
      row.disabled = !u.alive;
      row.classList.toggle('low',u.hp/u.maxHp<.3);
      const [shield,health] = $$('.unit-health i',row);
      shield.style.width = Math.round(100*u.shield/Math.max(1,u.maxShield))+'%';
      health.style.width = Math.round(100*u.hp/u.maxHp)+'%';
      const pending=orders.depth(u.id);
      const text = u.escaped ? 'Escaped' : u.alive ? names[u.order]+(pending?' +'+pending:'') : 'Lost';
      row.dataset.queued=String(pending);
      const small = $('small',row);
      if (small.textContent !== text) small.textContent = text;
      row.title = `${multi && u.fleetName?u.fleetName+' · ':''}${FACTIONS[u.owner].short} · ${u.name} · ${SHIPS[u.type].name} · ${Math.ceil(u.hp)}/${u.maxHp} hull · ${Math.ceil(u.shield)} shields · ${text}${u.post?' · '+postName(u.post):config.patrol && u.rank?' · +'+u.rank*6+'% damage':''}`;
      row.dataset.order = u.order;
    }
    for (const row of $$('.wing')) {
      const key = row.dataset.act.split('/')[1];
      orderState(row,!!squad.length && (key==='all' ? squad.length===friendly : squad.length< friendly && Number(key)===wingIndex));
      row.disabled = key==='all' ? !friendly : !groups.get(+key)?.some(id=>sim.ships[id]?.alive);
    }
    for (const row of orderRows) {
      row.disabled = !squad.length;
      const orderKey = row.dataset.act.split('/')[1];
      orderState(row,aim ? orderKey===aim : !!squad.length && squad.every(u=>u.order===orderKey));
    }
    const active = squad.filter(u=>u.abilityCooldown<=0).length;
    const name = ship ? ship.ability : 'Abilities';
    const cooldown = Math.ceil(Math.min(...squad.map(u=>u.abilityCooldown)));
    const abilityText = `${icon('skill',17)}<span>${name}</span><b>${active ? (ship ? 'E':active+'/'+squad.length) : squad.length?cooldown+'s':'–'}</b>`;
    const abilityButton = $('#ability');
    if (force || abilityButton.dataset.text !== abilityText) {
      abilityButton.innerHTML=abilityText;
      abilityButton.dataset.text=abilityText;
      abilityButton.title = ship ? ship.description+' [E]' : 'Trigger ready abilities on selected ships [E]';
    }
    abilityButton.disabled = !active;
    const tactic=$('[data-act="tactics"]');
    tactic.hidden=!started;
    if(started) {
      const {ready,wait}=tactical.readiness(selected);
      tactic.disabled=!ready.length;
      const text=wait?'Tactics · '+wait+'s':'Tactics';
      if(tactic.textContent!==text) tactic.textContent=text;
    }
    if (force) {
      const deploy = $('[data-act="deploy"]');
      deploy.hidden=started;
      deploy.disabled=!selected.size;
      orderState(deploy,aim==='deploy');
      $('[data-act="reset-placement"]').hidden=started || !manual;
      const pause = $('#pause');
      pause.innerHTML = icon(paused?'play':'pause',17)+'<span>'+(!started?'Begin':paused?'Resume':'Pause')+'</span>'+hint('Space');
      pause.title = (!started?'Begin':paused?'Resume':'Pause')+' battle [Space]';
      pause.classList.toggle('primary',paused);
      $('#formation').innerHTML = icon(formation,18)+`<span>${formation}</span>`+icon('up',14);
      $('#formation').disabled = selected.size<2;
      $('.combat').classList.toggle('paused',paused);
      const cue = $('#b-hint');
      const deployHint = !manual?'Select ships, then choose a destination or enemy. Auto controls the rest.':
        squad.some(u=>u.order!=='auto')?'Orders set. E uses abilities. G returns control to captains.':'Orders set. Begin when ready.';
      const body = position ? (queueNext?'Queue':aim==='deploy'?'Arrange':names[aim])+' · '+position+' · Shift for fine steps · [ ] to turn · Enter to confirm'
        : canSteer() ? (queueNext?'Queue · ':'')+(prompts[aim] || 'Choose a waypoint')+' · Click or use arrows and Enter'
        : queueNext ? 'Queue · '+(prompts[aim] || 'Select a waypoint or enemy')
        : aim ? prompts[aim]
        : paused && ship?.post ? postName(ship.post)+' · '+ship.ability+' · '+ship.description
        : drill && !manual ? 'Change the current orders, then resume or run your plan instantly.'
        : practice && !manual ? 'Give new orders here. The original result stays unchanged.'
        : !started ? deployHint : ship ? ship.ability+' · '+ship.description : '';
      cue.innerHTML = (paused ? `<strong>${drill?'Trial':practice?'Practice':started ? 'Paused':'Deployment'}</strong>`:'') + (body?`<span>${body}</span>`:'');
      cue.hidden = (!paused && !body) || (drill && !aim && !queueNext && !ship);
    }
  }
  function finishBattle() {
    if (over) return;
    over = true;paused = true;
    status(true);
    const result=drill?describeBattle(config,sim):null;
    if(drill) trialResult=completeTrial(practice,result);
    const won = drill ? trialResult.passed : sim.winner === 0;
    if (drill || sim.winner !== -1) sound.play(won ? 'win' : 'lose');
    board.render(performance.now(),new Set(),null);
    if (config.campaign) { finish(sim); return; }
    sound.scene(sim.winner === -1 ? 'map' : won ? 'victory':'defeat');
    if(drill) {
      battleReport(result,{trial:trialResult,onPractice:game.practice});
      return;
    }
    if (config.patrol) { finish(describeBattle(config,sim));return; }
    battleReport(describeBattle(config,sim),practice?{practice}:{onPractice:game.practice});
  }
  function fastFinish(keepOrders) {
    if(over) return;
    closePanel();
    if(keepOrders) orders.step(sim.duration);
    else orders.resolve();
    finishBattle();
  }
  function options() {
    if (over) return;
    paused = true; status(true);
    panel({ title:drill?'Trial paused':practice?'Practice paused':'Battle paused',eyebrow:e(config.name),size:'compact',
      body:`<div class="stack">${drill?'<p class="gold">'+drill.goal+'</p>':practice?'<p class="gold">Practice keeps your original result. Future recorded orders have been cleared.</p>':''}<p>${ordersText(config)}</p>
        ${button('guide/2','Battle guide','book')+button('settings','Settings','settings')}
        ${button('finish-orders','Run plan · Keep current orders','forward')}
        ${button('delegate','Delegate remaining battle','auto')}
        ${drill?button('reset-battle','Retry trial','reset')+button('leave-battle','Choose a trial','back','ghost'):practice?button('reset-battle','Retry this moment','reset')+button('leave-battle','Return to original replay','back','ghost'):config.campaign ? button('leave-campaign',game.exercise?'Leave scenario':game.warning?'Return to title':'Save encounter & return to title','exit','ghost') : config.patrol ? button('abandon-patrol','Leave patrol','exit','ghost') : button('reset-battle','Restart battle','reset')+button('leave-battle','Exit skirmish','exit','ghost')}
      </div>`,
      foot:button('close-panel','Back to orders','back','primary'),
    });
  }
  function formations() {
    const wasPlaying = !paused;
    paused = true;status(true);
    const back = ()=>{ closePanel();if (wasPlaying) toggle(); };
    const items = [
      'Spread across the direction of travel.',
      'Point the center forward and trail the flanks.',
      'Travel one behind another.',
      'Leave more space between ships.',
    ];
    const el = panel({title:'Formation',eyebrow:'Next group order',size:'compact',onBack:back,
      body:`<div class="stack">${FORMATIONS.map((key,i)=>button('layout/'+key,`<span class="grow">${key}<small>${items[i]}</small></span>`,key,'formation-choice '+(formation===key?'chosen':''))).join('')}</div>` });
    for (const node of $$('[data-act^="layout/"]',el)) node.onclick = evt=>{
      evt.stopPropagation();
      formation = node.dataset.act.split('/')[1];
      back();status(true);sound.play('select');
    };
  }
  function click(key,arg,more,event) {
    switch (key) {
      case 'pause':toggle();break;
      case 'speed-menu':pickSpeed();break;
      case 'groups':editGroup();break;
      case 'targets':targets();break;
      case 'lesson-end':lesson?.end();status(true);break;
      case 'deploy':orderMode('deploy');break;
      case 'queue':queue();break;
      case 'clear-queue':clearRoute();break;
      case 'reset-placement':if(!started)retry();break;
      case 'distress':
        if(distressed?.alive) {
          select([distressed.id]);board.reveal(distressed);
        }
        distressed=null;$('#hull-alarm').hidden=true;
        break;
      case 'b-zoom-in':board.magnify(1.28);break;
      case 'b-zoom-out':board.magnify(1/1.28);break;
      case 'b-home':board.home();break;
      case 'unit': {
        const unit = sim.ships[+arg];
        if (aim === 'escort') { tap(unit,false,false); break; }
        select([unit.id],event.shiftKey||event.ctrlKey||event.metaKey);
        board.reveal(unit);break;
      }
      case 'wing':wing(arg); break;
      case 'command': orderMode(arg);break;
      case 'tactics': pickTactic();break;
      case 'formation': formations();break;
      case 'speed': changeSpeed(+arg); break;
      case 'ability': ability();break;
      case 'battle-menu': options();break;
      case 'trial-hint':paused=true;status(true);briefing(drill);break;
      case 'next-trial':if(trialResult?.passed && trialResult.next) practice.next(trialResult.next);break;
      case 'finish-orders':
        if(config.campaign) ask('Run your plan?', 'Skip to the result with your orders and waypoints intact. Captains on Auto continue independently. There will be no pauses for damaged ships. The result counts in this '+(game.exercise?'scenario.':'campaign.'), 'run-confirm','Run plan',{onBack:options});
        else fastFinish(true);
        break;
      case 'run-confirm':fastFinish(true);break;
      case 'delegate': {
        if (config.campaign) ask('Hand over command?', 'Your captains will finish from current positions. Ships already retreating will continue. The result counts in this '+(game.exercise?'scenario.':'campaign.'), 'delegate-confirm','Delegate',{onBack:options});
        else fastFinish(false);
        break;
      }
      case 'delegate-confirm': fastFinish(false);break;
      case 'reset-battle':case 'rematch': retry();break;
      case 'abandon-patrol':confirmExit(options);break;
      case 'leave-battle': exit?.();break;
      case 'leave-campaign':
        if(game.exercise) {
          ask('Leave this scenario?','This attempt will end. Your campaign will stay where you left it.','scenario-leave','Leave',{onBack:options});
          break;
        }
        ask('Return to title?', game.warning?'Autosave is paused. Choose Saved campaigns on the title screen to keep a copy of this encounter. Continuing will restart the engagement.':'Your campaign is saved at the start of this encounter. Continuing will restart the engagement.', 'title','Return to title',{onBack:options});
        break;
      case 'another': openSkirmish(spec=>game.sortie(spec,exit),()=>battleReport(describeBattle(config,sim),{onPractice:game.practice}),config);break;
    }
  }
  function key(event) {
    const k = event.key.toLowerCase();
    if (over) return;
    if (k===' ') { event.preventDefault(); if (!event.repeat) toggle();return; }
    if (k==='escape' || k==='?') { if (aim || queueNext) { aim='';queueNext=false;status(true); } else options();return; }
    if (k==='a' && !event.ctrlKey && !event.metaKey) wing('all');
    if (/^[1-9]$/.test(k)) {
      const n = +k-1;
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        if (selected.size) {
          assignGroup(n,[...selected]);
        }
      } else if (groups.has(n)) wing(n);
    }
    if (event.ctrlKey || event.metaKey) return;
    if (k==='enter' && board.pin && canSteer()) {
      event.preventDefault();
      if(!event.repeat) ground(board.pin,board.pin.heading);
      return;
    }
    if(k==='tab') board.releasePin();
    if (k==='v' && !event.repeat) targets();
    if (k==='f' && !event.repeat) pickTactic();
    if (k==='q' && !event.repeat) queue();
    if (k==='backspace') {event.preventDefault();clearRoute();}
    if (k === 'e') ability();
    if (k === 'd' && !event.repeat) orderMode('deploy');
    if (k === 'home') board.home();
    if (k === '+' || k==='=') board.magnify(1.28);
    if (k === '-') board.magnify(1/1.28);
    const move = {arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]}[k];
    const turn=k==='['||k==='{'?-1:k===']'||k==='}'?1:0;
    if ((move||turn) && canSteer()) {
      event.preventDefault();
      board.steer(move?.[0]??0,move?.[1]??0,event.shiftKey,turn);
      status(true);return;
    }
    if (move) { event.preventDefault(); board.pan(-66*move[0],-66*move[1]); }
    const cmd = commands.find(([, , , shortcut])=>shortcut && shortcut.toLowerCase()===k);
    if (cmd && !event.repeat) orderMode(cmd[0]);
  }
  function visibility() {
    if (document.hidden && !over) { paused=true;status(true); }
    lastFrame=0;
  }
  function run(now) {
    if (over) return;
    const dt = lastFrame ? Math.min(.1,(now-lastFrame)/1000) : 0;
    lastFrame = now;
    if (feedbackTime && now>feedbackTime) dismissNotice();
    if (!paused && !inDialog() && dt>0) {
      orders.step(dt*speed);
      board.update(sim.events);
      let changed = false;
      for (const evt of sim.events) {
        const pan = (board.screen(evt).x/board.w-.5)*1.3;
        if (evt.type !== 'escape') sound.play(evt.type,{pan});
        if (evt.type === 'destroy' || evt.type === 'escape') {
          const unit = sim.ships[evt.type==='destroy' ? evt.target:evt.source];
          if (unit && !unit.side) {
            selected.delete(unit.id);changed = true;
            announce(unit.name+(evt.type==='destroy' ? ' lost':' withdrew'),evt.type==='destroy'?'bad':'');
          }
        }
        if (evt.type==='capture') announce(`Relay ${String.fromCharCode(65+evt.target)} ${evt.side?'lost':'secured'}`,evt.side?'bad':'good');
      }
      if (sim.winner !== null) { finishBattle();return; }
      if (lesson?.pauseAtContact()) {
        paused=true;changed=true;
        sound.play('select');
      }
      if (prefs.autoPause && manual) {
        const risk = ours.find(u=>u.alive && u.hp/u.maxHp<.3 && !warnings.has(u.id) && u.order!=='retreat');
        if (risk) {
          warnings.add(risk.id);paused=true;changed=true;
          dismissNotice();
          distressed=risk;
          lesson?.onCritical(risk);
          const alarm=$('#hull-alarm');
          alarm.innerHTML=icon('alert',17)+`<b>Auto-paused · ${e(risk.name)} · ${Math.ceil(risk.hp)} hull</b> ${icon('right',15)}`;
          alarm.setAttribute('aria-label','Auto-paused. Select '+risk.name+' at '+Math.ceil(risk.hp)+' hull');
          alarm.hidden=false;
          revealCard(risk.id);
          sound.play('warning');
        }
      }
      if (changed || now-statusAt>115) { status(changed);statusAt=now; }
    }
    if(previewShip!==board.dragOverride()) status(true);
    if (!inDialog() && (!paused || board.dirty || board.shake>.1 || now-lastDraw>=84)) {
      board.render(now,selected,aim,!paused);lastDraw=now;
    }
    frame = requestAnimationFrame(run);
  }
  status(true);
  frame = requestAnimationFrame(run);
  document.addEventListener('visibilitychange',visibility);
  return {
    click,key,backToPause:options,
    destroy() {
      cancelAnimationFrame(frame); board.destroy();
      document.removeEventListener('visibilitychange',visibility);
    },
  };
}
