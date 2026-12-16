import { $, $$, button, panel, escape as e, shipArt, sound, closePanel, inDialog, timeText } from '../ui/common.js';
import { SHIPS } from '../campaign/catalog.js';
import { createBattleSync, HZ } from '../../work/helm/helm.js';
import { Board } from './board.js';
import { duelRound, tactics, INTERVAL } from './tactics.js';
import './duel.css';

const player=side=>side?'Red':'Blue';
const color=side=>side?'red':'cyan';

// Two local players issue private plans on one screen. The shared view
// always shows the last resolved positions, never either pending plan.
export function mountDuel(game,{config,exit}) {
  const sim=createBattleSync(config);
  let round=duelRound(sim),frame,last=0,elapsed=0,number=1;
  const drafts=[new Map(),new Map()];
  const alive=side=>sim.ships.filter(u=>u.side===side && u.alive);
  const score=side=>Math.floor(sim.score[side]);
  $('#app').innerHTML=`<section class="combat duel">
    <header><div class="cyan">Blue <b id="blue-score"></b></div>
      <div class="duel-goal"><strong id="clock"></strong><small>First to ${sim.goal} · or eliminate the fleet</small></div>
      <div class="red"><b id="red-score"></b> Red</div></header>
    <div class="theatre"><canvas id="battle-board" aria-label="Shared battlefield"></canvas></div>
    <footer>${button('duel-exit','Exit','back','ghost small')}<div id="handoff" role="status"></div>
      ${button('duel-plan','Plan','orders','primary')}${button('duel-skip','Skip','forward','small','hidden')}</footer>
  </section>`;
  const board=new Board($('#battle-board'),sim,config,{
    aim:()=>'',selected:()=>false,ground:()=>{},tap:()=>{},select:()=>{},
  });
  const selected=new Set();
  function status() {
    $('#clock').textContent=timeText(Math.ceil(sim.duration-sim.time));
    $('#blue-score').textContent=score(0);
    $('#red-score').textContent=score(1);
    const side=round.phase,watching=side===2;
    const plan=$('[data-act="duel-plan"]');
    plan.hidden=watching;
    $('[data-act="duel-skip"]').hidden=!watching;
    if(!watching) plan.textContent='Plan for '+player(side);
    $('#handoff').innerHTML=`<small>Round ${number}</small>${watching?
      `<b>Resolving · ${Math.ceil(round.remaining/HZ)}s</b>`:
      `<b class="${color(side)}">${side?'Pass to Red':'Blue to plan'}</b>`}`;
  }
  function plan() {
    const side=round.phase;
    if(side>1 || sim.reason) return;
    const choices=[{key:'auto',name:'Auto',detail:'Captains steer and use abilities.'},...tactics(sim,side)];
    const draft=drafts[side];
    const el=panel({title:player(side)+' fleet',eyebrow:'Round '+number+' · Next '+INTERVAL+' seconds',size:'medium duel-plan',
      body:`<div class="stack">
        <p>Set a tactic for each ship. Both fleets move together once Red locks in. Auto lets captains use abilities.</p>
        <div>${alive(side).map(u=>{
          const options=choices.filter(o=>o.command!=='escort' || o.options.target!==u.id);
          return `<label class="duel-ship">${shipArt(u.type)}<span><b class="${color(side)}">${e(u.name)}</b>
            <small>${SHIPS[u.type].name} · ${Math.ceil(u.hp)} hull · ${Math.ceil(u.shield)} shield</small></span>
            <select data-ship="${u.id}" aria-label="${e(u.name)} tactic">${options.map(o=>
              `<option value="${o.key}" ${draft.get(u.id)===o.key?'selected':''}>${o.name}</option>`).join('')}</select></label>`;
        }).join('')}</div>
        <details><summary>Targets and tactics</summary>${choices.map(o=>`<p><b>${o.name}</b> · ${e(o.detail)}</p>`).join('')}</details>
        </div>`,
      foot:button('close-panel','View field','map','ghost push')+button('duel-lock','Lock '+player(side),'check','primary')});
    for(const choice of $$('select',el)) choice.onchange=()=>draft.set(+choice.dataset.ship,choice.value);
  }
  function lock() {
    const choices=new Map($$('.duel-plan select').map(c=>[+c.dataset.ship,c.value]));
    if(!round.commit(round.phase,choices)) return;
    closePanel();
    elapsed=0;
    last=performance.now();
    sound.play(round.phase===2?'deploy':'confirm');
    status();
  }
  function finish() {
    sound.play('victory');
    panel({title:sim.winner===-1?'Draw':player(sim.winner)+' wins',eyebrow:'Local duel · '+timeText(Math.ceil(sim.time)),
      size:'compact',onBack:false,
      body:`<div class="stack"><p>${sim.reason==='control'?'Relay target reached.':sim.reason==='timeout'?'Time expired.':'One fleet holds the field.'}</p>
        ${[0,1].map(side=>`<div class="duel-result ${color(side)}"><b>${player(side)} · ${score(side)} points</b>
          <span>${alive(side).length} ships left</span></div>`).join('')}</div>`,
      foot:button('duel-leave','Leave','back','ghost push')+button('duel-replay','Rematch','reset','primary')});
  }
  function resolve(ticks) {
    round.advance(ticks);
    board.update(sim.events);
    for(const event of sim.events) if(['destroy','capture','ability'].includes(event.type)) sound.play(event.type);
    if(sim.reason) finish();
    else if(!round.remaining) {
      round=duelRound(sim);
      number++;
      sound.play('select');
    }
    status();
  }
  function draw(now) {
    if(!inDialog()) {
      if(round.phase===2 && !sim.reason) {
        elapsed+=Math.min(.1,(now-last)/1000)*2*HZ;
        const ticks=Math.floor(elapsed);
        if(ticks>0) { elapsed-=ticks;resolve(ticks); }
      }
      board.render(now,selected,'',round.phase===2);
    }
    last=now;
    if(!sim.reason) frame=requestAnimationFrame(draw);
  }
  function leave() {
    panel({title:'Leave local duel?',size:'compact',eyebrow:'Round '+number,body:'<p>This match ends when you leave. Your campaign is safe.</p>',
      foot:button('close-panel','Continue','back','ghost')+button('duel-leave','Leave duel','exit','danger')});
  }
  status();
  frame=requestAnimationFrame(draw);
  return {
    click(key) {
      if(key==='duel-plan') plan();
      if(key==='duel-lock') lock();
      if(key==='duel-skip' && round.phase===2 && !sim.reason) resolve(round.remaining);
      if(key==='duel-exit') leave();
      if(key==='duel-leave') exit();
      if(key==='duel-replay') game.sortie(config,exit);
    },
    key(event) { if(event.key==='Escape') leave(); },
    destroy() {cancelAnimationFrame(frame);board.destroy();},
  };
}
