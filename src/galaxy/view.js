import { $, $$, panel, button, escape as e, tool, icon, toast, sound, prefs, closePanel, ask, inDialog } from '../ui/common.js';
import { endTurn, advanceRivals, dismissReport, victoryCheck } from '../campaign/turns.js';
import { encounter, settleConflict, autoConflict, sendSupport, withdraw } from '../campaign/conflict.js';
import { progress } from '../campaign/scenarios.js';
import { directive, scenarioMenu, scenarioResult } from '../ui/scenarios.js';
import { jobsPanel } from './jobs.js';
import { bestIncomeColony } from '../campaign/employment.js';
import { owned, forecast, fleetOf, navy, known, surveyed, researchOptions, availableRank } from '../campaign/state.js';
import { FACTIONS, TECH, FINAL_TURN } from '../campaign/catalog.js';
import { perform } from '../campaign/actions.js';
import { battleReport } from '../battle/report.js';
import { Chart } from './chart.js';
import { header, navigation, inspector, dock, objective } from './hud.js';
import { debrief } from '../campaign/dispatches.js';
import { travelStep } from '../../work/routes/travel.js';
import { mapKey, legend } from './map-key.js';
import { tide, previewLane } from './tide.js';
import { colonies } from './holdings.js';
import * as panels from './panels.js';
import './galaxy.css';

const events = {
  jump:'jump', settle:'reward', build:'build', repair:'confirm', diplomacy:'confirm',
  research:'research', discover:'reward',rank:'reward',promise:'confirm',appoint:'reward',passage:'reward',
};

export function mountMap(game) {
  let s = game.campaign;
  const spec=game.exercise;
  const current = game.viewState?.state===s ? game.viewState.view : null;
  const v = current || {
    world:s.pending?.world ?? s.report?.world ?? owned(s)[0]?.id ?? navy(s)[0]?.at ?? 0,
    fleet:null, expanded:false, camera:null,
  };
  const undo = current ? game.viewState.undo : [];
  game.viewState = { state:s,view:v,undo };
  $('#app').innerHTML = `<section class="galaxy">
    <header id="resources"></header>
    <nav aria-label="Campaign views" id="map-nav"></nav>
    <div class="sky">
      <div class="chart-canvas">
        <canvas id="map" aria-hidden="true"></canvas>
        <div class="world-layer" aria-label="Charted systems"></div>
      </div>
      <div class="chart-objective map-overlay"></div>
      <div class="map-tools map-overlay">
        ${tool('home','home','Focus home (Home)')+tool('zoom-in','plus','Zoom in')+tool('zoom-fit','full','View all systems')+tool('zoom-out','minus','Zoom out')}
      </div>
      <div class="chart-caption map-overlay"></div>
      <div class="chart-legend map-overlay"></div>
    </div>
    <aside aria-label="System inspector" id="inspector"></aside>
    <footer id="empire-dock"></footer></section>`;
  const chart = new Chart($('.chart-canvas'),s,v,selectSystem);
  if (!current && v.world!==0) chart.local(v.world,true);
  const compact = matchMedia('(max-width:860px), (max-height:530px)');
  const dockItems = ()=>$('.dock-items');
  let focusAction=false,turnCooldown;
  const lockTurn=locked=>{
    for(const node of $$('.galaxy [data-act="end-turn"]')) node.disabled=locked;
  };
  function guardTurn() {
    clearTimeout(turnCooldown);
    lockTurn(true);
    turnCooldown=setTimeout(()=>{turnCooldown=null;lockTurn(false);},360);
  }
  function render(scroll = false) {
    if (!fleetOf(s,v.fleet)) v.fleet=null;
    const x = dockItems()?.scrollLeft || 0;
    const n = $('#map-nav').scrollTop;
    const y = scroll ? $('.inspector-scroll')?.scrollTop || 0 : 0;
    const was = document.activeElement?.dataset;
    $('#resources').innerHTML = header(s);
    $('#map-nav').innerHTML = navigation(s,spec);
    $('#map-nav').scrollTop=n;
    $('#inspector').innerHTML = inspector(s,v);
    $('#inspector').classList.toggle('expanded',!!v.expanded);
    $('.inspector-scroll').scrollTop=y;
    $('#empire-dock').innerHTML = dock(s,v,undo.length);
    dockItems().scrollLeft=x;
    const item=$('.fleet-card.active');
    if(item) {
      if(item.offsetLeft+item.offsetWidth>x+dockItems().clientWidth) dockItems().scrollLeft=item.offsetLeft+item.offsetWidth-dockItems().clientWidth;
      else if(item.offsetLeft<x) dockItems().scrollLeft=item.offsetLeft;
    }
    $('.chart-objective').innerHTML=spec?directive(spec,s):objective(s,v);
    $('.chart-legend').innerHTML=legend(s);
    if(turnCooldown) lockTurn(true);
    $('.chart-caption').innerHTML=`<span>${icon('map',17)} ${s.factions[0].surveyed.length} / ${s.worlds.length} surveyed</span>`+
      (spec?'<span class="cyan">Practice · Unsaved</span>':`<span class="local-status">${icon('check',14)} Autosaved</span><span class="save-alert">Autosave paused</span>`);
    chart.set(s,v);
    if(game.keyboard && !inDialog()) {
      const command=()=>$$('#inspector button.primary:enabled').find(b=>b.getClientRects().length);
      const target=focusAction?command():was?.world && known(s,+was.world)?chart.nodes.get(+was.world):null;
      const focus=target || $('.directive:enabled') || command() || $('#resources [data-act="menu"]');
      focus?.focus({preventScroll:true});
      if(target && target.closest('#inspector')) target.scrollIntoView({block:'nearest'});
    }
    focusAction=false;
  }
  function save() {
    game.campaign=s; game.viewState={ state:s,view:v,undo };
    game.save();
  }
  function selectSystem(id,quick=false) {
    if (!known(s,id) || inDialog()) return;
    const again = v.world===id;
    v.expanded=compact.matches && again && !v.expanded;
    v.world=id;
    render();
    chart.contain(id);
    sound.play('select');
    if(quick && v.fleet && fleetOf(s,v.fleet)?.at!==id) move(v.fleet,id);
  }
  function goto(id,follow=false) {
    if (!known(s,id)) return;
    closePanel();
    v.world=id;v.expanded=false;
    if (!follow) v.fleet=null;
    focusAction=true;render();chart.focus(id);
  }
  function selectFleet(id,manual=false) {
    const team=fleetOf(s,id);
    if (!team || team.owner) return;
    const clear = manual && v.fleet===id && team.at===v.world;
    closePanel(false);
    v.fleet=clear ? null:id;v.world=team.at;v.expanded=false;
    render();chart.contain(v.world);
    sound.play('select');
  }
  function readyFleet() {
    const available=navy(s).filter(f=>f.moves>0);
    if (!available.length || !s.factions[0].orders) return toast('No fleets can jump this turn.');
    selectFleet(available[(available.findIndex(f=>f.id===v.fleet)+1)%available.length].id);
  }
  function phase() {
    // The campaign may pause repeatedly during one end-turn. Each report is
    // committed before the next rival can act, even when suppressing prompts.
    while (s.pending && prefs.autoMinor && s.pending.invasion && !s.pending.defend.length &&
        encounter(s).ships.filter(u=>u.fleet===null).length === 1) {
      const report=autoConflict(s);
      report.unattended=true;
      dismissReport(s);
    }
    if (s.pending || s.report || s.victory) {
      undo.length=0;
      v.world=s.pending?.world ?? s.report?.world ?? v.world;
      v.expanded=false;
      if (s.pending || s.report) chart.contain(v.world);
    }
    render();
    save();
    if (s.report) {
      const won = s.report.ourVictory;
      sound.scene(s.report.winner===-1?'map':won?'victory':'defeat');
      battleReport(s.report,{campaign:s,scenario:spec,onPractice:game.practice});
    } else if (s.pending) {
      sound.play('alert');panels.confrontation(s);
    } else if (spec && (s.victory || s.turn>=spec.deadline)) {
      const result=progress(spec,s);
      sound.scene(result.success?'victory':'defeat');
      scenarioResult(spec,s,result);
    } else if (s.victory) {
      sound.scene(s.victory.winner===0?'victory':'defeat');
      panels.victory(s);
    } else {
      sound.scene('map');
      const notice=debrief(s);
      if(notice?.unread && v.notified!==notice.turn) {
        v.notified=notice.turn;
        toast(notice.brief+'. See the Logbook.',notice.lost.length?'error':'info');
      }
    }
  }
  function apply(action,then) {
    const previous = { state:structuredClone(s), world:v.world,fleet:v.fleet };
    const result = perform(s,action);
    if (!result.ok) { sound.play('error');toast(result.message,'error');return false; }
    closePanel(false);
    if (result.fight) undo.length=0;
    else { undo.push(previous);if(undo.length>20) undo.shift(); }
    if (result.fleet) v.fleet=result.fleet;
    if (action.type==='settle') { v.fleet=null;v.world=previous.state.fleets.find(f=>f.id===action.fleet).at; }
    if (action.type==='passage') {
      v.world=action.to;v.fleet=null;
      chart.fit();
    }
    if (action.type==='jump') {
      focusAction=true;
      const from=fleetOf(previous.state,action.fleet);
      v.world=result.next;v.fleet=from.id;
      chart.transit([from.at,result.next],from.ships[0].type);
      chart.contain(v.world);
    }
    v.expanded=false;
    sound.play(events[action.type]||'confirm');
    if (!s.pending) victoryCheck(s);
    phase();
    if (!inDialog()) {
      if (action.type==='jump' && !surveyed(previous.state,v.world) && s.worlds[v.world].event) {
        panels.discovery(s,v.world);
      } else if (then) then(result);
      else if (!result.fight && (action.type!=='jump' || !surveyed(previous.state,v.world))) toast(result.message,'good');
    }
    return true;
  }
  function move(team,to) {
    apply({type:'jump',world:to,fleet:team});
  }
  function travel(plan) {
    if(!plan) return;
    // Use the exact preview from the open registry. Every jump goes through
    // normal order validation, journaling and autosave, including its own Undo.
    const stops=[plan.from];
    let reason='';
    for(let i=0;i<plan.via.length;i++) {
      const step=travelStep(s,plan,i);
      if(!step.action) {reason=step.reason;break;}
      if(!apply(step.action) || inDialog()) return;
      stops.push(step.to);
    }
    if(stops.length<2) return toast(reason||'Course changed. Check the fleet registry.');
    const f=fleetOf(s,plan.fleet);
    if(stops.length>2) chart.transit(stops,f.ships[0].type);
    const end=s.worlds[f.at].name;
    const left=s.factions[0].orders;
    toast((reason?reason+' · ':'')+f.name+' reached '+end+' · '+left+(left===1?' order left':' orders left'),reason?'info':'good');
  }
  function undoLast() {
    if (!undo.length || s.report || s.pending || s.victory) return;
    const previous=undo.pop();
    s=previous.state;
    v.world=previous.world;v.fleet=previous.fleet;v.expanded=false;
    chart.moving=null;
    render();chart.contain(v.world);save();
    sound.play('close');toast('Order undone.');
  }
  function end(confirmed=false) {
    if(turnCooldown || inDialog()) return;
    const money=forecast(s);
    if(!confirmed && s.turn<FINAL_TURN && money.atRisk) {
      const option=bestIncomeColony(s), atRisk=money.atRisk;
      const remedy=option?.gain?`<p>Prioritizing Credits on ${e(option.w.name)} would bring in ${option.gain} more per turn.</p>`:'';
      panel({title:e(atRisk.name)+' could leave',eyebrow:'Fleet upkeep',size:'compact',
        body:`<div class="stack"><p class="lead">The treasury is ${money.shortfall} credits short. At this rate, ${e(atRisk.name)} and its crew will leave next turn.</p>${remedy}</div>`,
        foot:button('close-panel','Cancel',null,'ghost push')+
          (option?.gain?button('jobs/'+option.w.id,'Review jobs','pop','accent'):'')+
          button('end-unpaid','End anyway',null,'danger')});
      return;
    }
    const turn = s.turn;
    const last = s.history[0];
    const lastResearch = s.factions[0].research;
    const rank = !!availableRank(s);
    undo.length=0;
    v.expanded=false;
    if (!endTurn(s)) return;
    // A double tap can land on the newly rendered button for the next turn.
    // Disable it briefly while the player sees the result of the first tap.
    guardTurn();
    sound.play('turn');
    phase();
    if (inDialog() || debrief(s)?.unread) return;
    const outcome = s.history.find(event=>event.turn>=turn && event!==last &&
      ['warning','diplomacy','research','build','gate'].includes(event.kind) && s.history.indexOf(event)<(s.history.indexOf(last)<0?160:s.history.indexOf(last)));
    if (s.turn!==turn) {
      if (lastResearch && !s.factions[0].research) {
        sound.play('research');toast(TECH[lastResearch].name+' complete.'+(researchOptions(s).some(t=>t.available)?' Choose research.':' All research complete.'),'good');
      } else if (!rank && availableRank(s)) toast('Promotion ready. Open your admiral’s portrait.','good');
      else if (outcome) toast(outcome.text,outcome.kind==='warning'?'error':'info');
      else toast(`Turn ${s.turn} · ${s.factions[0].orders} orders available`);
    }
  }
  function click(key,arg,more,event,node) {
    const id=+arg, other=+more;
    if(key==='command-battle' || key==='simulate') {
      const support=node?.closest('dialog')?.support;
      if(support?.length) {
        if(!sendSupport(s,support)) {
          panels.confrontation(s);
          toast('The supporting fleets are no longer available.','error');
          return;
        }
        save();
      }
    }
    switch(key) {
      case 'menu':
      case 'scenario-info': if(spec) scenarioMenu(spec,s);else panels.gameMenu(s);break;
      case 'scenario-exit':
        ask('Leave this scenario?','This attempt will end. Your campaign will stay where you left it.','scenario-leave','Leave',{onBack:()=>scenarioMenu(spec,s)});break;
      case 'scenario-reset':
        ask('Restart this scenario?','You will return to turn '+spec.start+' and lose this attempt.','scenario-retry','Restart',{onBack:()=>scenarioMenu(spec,s)});break;
      case 'economy': panels.economy(s);break;
      case 'rank': panels.admiral(s);break;
      case 'council': panels.council(s);break;
      case 'hire':
      case 'policy': apply({type:key,key:arg},()=>panels.council(s));break;
      case 'voyage':panels.voyage(s);break;
      case 'promise':apply({type:'promise',choice:id},()=>panels.voyage(s));break;
      case 'appoint':apply({type:'appoint',target:id},()=>panels.voyage(s));break;
      case 'promote': apply({type:'rank',key:arg});break;
      case 'jobs':jobsPanel(s,id);break;
      case 'staff': {
        const dialog=node.closest('dialog');
        apply({type:'jobs',world:id,plan:dialog.jobPlan},dialog.returnToList);
        break;
      }
      case 'colonies': colonies(s,arg);break;
      case 'research': panels.research(s);break;
      case 'study': apply({type:'research',key:arg});break;
      case 'tide': tide(s);break;
      case 'preview-lane': previewLane(s,id,other);break;
      case 'passage': apply({type:'passage',from:id,to:other});break;
      case 'log': {
        const notice=debrief(s);
        if(notice?.unread && (!arg || arg==='battles')) {
          notice.minor.forEach(r=>r.read=true);
          render();save();
          arg='battles';
        }
        panels.logbook(s,arg);break;
      }
      case 'record': battleReport(s.battles[id],{campaign:s,archived:true,onPractice:game.practice,onBack:()=>s.victory&&id===0?panels.victory(s):panels.logbook(s,'battles')});break;
      case 'victory': panels.victory(s);break;
      case 'map-key': mapKey(s,v);break;
      case 'diplomacy': panels.diplomacy(s,id);break;
      case 'deal':
        if (more==='war') ask('Declare war?',`${FACTIONS[id].name} can now attack your fleets and colonies. You must wait three turns to negotiate peace.`,`declare/${id}`,'Declare war',{danger:true,onBack:()=>panels.diplomacy(s,id)});
        else apply({type:'diplomacy',other:id,option:more},()=>panels.diplomacy(s,id));
        break;
      case 'declare':apply({type:'diplomacy',other:id,option:'war'});break;
      case 'prospects':panels.prospects(s);break;
      case 'expand':v.expanded=!v.expanded;render(true);break;
      case 'home': {
        const home=owned(s)[0]?.id ?? navy(s)[0]?.at ?? 0;
        v.world=home;v.fleet=null;v.expanded=false;render();chart.local(home);break;
      }
      case 'goto':goto(id);break;
      case 'inspect':goto(id,true);break;
      case 'target':v.fleet=other;goto(id,true);break;
      case 'zoom-fit':chart.fit();break;
      case 'zoom-in':chart.zoom(1.28);break;
      case 'zoom-out':chart.zoom(1/1.28);break;
      case 'fleet':selectFleet(id,!inDialog());break;
      case 'next-fleet':readyFleet();break;
      case 'unselect':v.fleet=null;render();break;
      case 'choose-fleet':panels.roster(s,v.world);break;
      case 'fleets':panels.roster(s);break;
      case 'manage':panels.manage(s,id);break;
      case 'rename':panels.rename(s,id,other);break;
      case 'name':apply({type:'rename',fleet:id,uid:other,name:$('#new-name').value},()=>panels.manage(s,id));break;
      case 'detach':apply({type:'detach',fleet:id,uids:$$('.fleet-manager input:checked').map(input=>+input.value)},result=>selectFleet(result.fleet));break;
      case 'merge':apply({type:'merge',fleet:id,other},()=>selectFleet(id));break;
      case 'clear-course':apply({type:'cancelRoute',fleet:id});break;
      case 'repair':apply({type:'repair',fleet:id});break;
      case 'jump':move(id,other);break;
      case 'travel':travel(node.closest('dialog')?.travelPlans?.get(id));break;
      case 'settle':panels.settlement(s,id);break;
      case 'settle-as':apply({type:'settle',fleet:id,charter:more});break;
      case 'signal':panels.discovery(s,id);break;
      case 'memory':panels.memory(s,id);break;
      case 'resolve':apply({type:'discover',world:id,choice:other});break;
      case 'build':panels.building(s,id,more);break;
      case 'commission':apply({type:'build',world:id,key:more,design:$('#design',node.closest('dialog'))?.value,replace:node.dataset.replace||null},node.closest('dialog')?.returnToList);break;
      case 'project':panels.project(s,id);break;
      case 'scrap':apply({type:'cancelBuild',world:id},node.closest('dialog')?.returnToList);break;
      case 'end-turn':end();break;
      case 'end-unpaid':closePanel(false);end(true);break;
      case 'undo':undoLast();break;
      case 'command-battle': {
        const config = encounter(s);
        game.battle(config,sim=>{
          settleConflict(s,config,sim);
          game.save();game.map();
        });
        break;
      }
      case 'simulate': {
        autoConflict(s);closePanel(false);
        if (s.report.winner!==-1) sound.play(s.report.ourVictory?'win':'lose');
        phase(); break;
      }
      case 'withdraw': {
        const from=s.pending?.from;
        if(!withdraw(s)) return;
        v.world=from;
        closePanel(false);phase();break;
      }
      case 'after':
        closePanel(false);dismissReport(s);phase();break;
    }
  }
  function key(event) {
    const k=event.key.toLowerCase();
    if (event.ctrlKey || event.metaKey) {
      if(k==='z') { event.preventDefault();undoLast(); }
      return;
    }
    if(k===' ') {event.preventDefault();if(!event.repeat)end();return;}
    if (k==='escape') {
      if (v.expanded || v.fleet) { v.expanded=false;v.fleet=null;render(); }
      else click('menu');
      return;
    }
    if(k==='j') {
      event.preventDefault();
      if(s.worlds[v.world].owner===0) jobsPanel(s,v.world);
      else colonies(s);
      return;
    }
    const cmd = { f:'next-fleet',home:'home',h:'home',r:'research',v:'victory',l:'log',d:'diplomacy',c:'colonies',
      b:'fleets',m:'map-key','+':'zoom-in','=':'zoom-in','-':'zoom-out','0':'zoom-fit' }[k];
    if(cmd) {event.preventDefault();click(cmd);return;}
    const motion = {arrowleft:[60,0],arrowright:[-60,0],arrowup:[0,60],arrowdown:[0,-60]}[k];
    if(motion) {event.preventDefault();chart.pan(...motion);}
  }
  if(s.phase==='rivals' && !s.pending && !s.report) advanceRivals(s);
  phase();
  return { isMap:true,click,key,destroy(){clearTimeout(turnCooldown);chart.destroy();} };
}
