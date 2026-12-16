import { $, button, panel, icon, tool, shipArt, label, sound, vignette } from '../ui/common.js';
import { ARENAS, SKIRMISHES, skirmish, sideName } from './scenarios.js';
import { SHIPS, FACTIONS } from '../campaign/catalog.js';
import { newPatrol, patrolBattle } from '../../work/patrol/patrol.js';
import { challengeSelection, trialAt } from './trials.js';
import { battleLink, FLEET_LIMIT } from '../links.js';
import { offerLink } from '../ui/share.js';
import './lobby.css';

export function arenaPreview(config) {
  const roids = config.rocks.map(r=>`<circle cx="${r.x}" cy="${r.y}" r="${r.r}" fill="#536478" stroke="#8297ae" stroke-width="6"/>`).join('');
  const points = config.points.map(p=>`<g fill="#ffc280"><circle cx="${p.x}" cy="${p.y}" r="${p.r}" stroke="currentColor" fill-opacity=".11" stroke-dasharray="14 11" stroke-width="5"/><path transform="translate(${p.x} ${p.y})" d="M0 -32 28 0 0 32-28 0Z"/></g>`).join('');
  const fleet = config.ships.map(u=>`<path fill="${u.side ? '#ff887f':'#83e9ff'}" transform="translate(${u.x} ${u.y}) scale(${u.side?-1:1} 1)" d="M48 0-31 27-16 0-31-27Z"/>`).join('');
  return `<div class="mini-arena"><svg viewBox="0 0 1600 1000" role="img" aria-label="${ARENAS[config.arena].name} deployment">
    <defs><pattern id="grid" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="#9dbfe52b" stroke-width="4"/></pattern></defs>
    <rect width="100%" height="100%" fill="url(#grid)"/>${roids}${points}${fleet}</svg></div>`;
}

export function lineUp(config,side) {
  const hulls = config.ships.filter(u=>u.side === side);
  const titles = Object.entries(SHIPS).flatMap(([type,ship])=>{
    const count = hulls.filter(u=>u.type === type).length;
    return count ? [count + ' ' + ship.name.toLowerCase() + (count === 1 ? '' : 's')] : [];
  });
  return `<div class="lineup"><div class="spread"><h4 class="${side ? 'red' : 'cyan'}">${sideName(config,side)}</h4><b>${hulls.length} ${hulls.length === 1 ? 'ship':'ships'}</b></div><p>${titles.join(' · ')}</p></div>`;
}

export function openSkirmish(onStart, onBack = null, previous = null) {
  let key = previous?.scenario || 'first';
  let trial=trialAt(previous?.trial);
  const custom = previous?.lineup ? structuredClone(previous.lineup) : { blue:[...SKIRMISHES.divide.blue],red:[...SKIRMISHES.divide.red],enemy:2,arena:'forks' };
  const run=newPatrol();
  const choices = [
    ['first',SKIRMISHES.first,'campaign'],
    ['trials',{name:'Command trials',difficulty:'Three tactical puzzles'},'flag'],
    ['patrol',{name:run.title,difficulty:'Three-battle patrol'},'route'],
    ['duel',SKIRMISHES.duel,'diplomacy'],
    ['divide',SKIRMISHES.divide,'split'],
    ['siege',SKIRMISHES.siege,'focus'],
    ['passage',SKIRMISHES.passage,'fleet'],
    ['custom',{name:'Custom battle',difficulty:'Build both fleets'},'settings'],
  ];
  const fleetPicker = (side)=>`<section class="custom-team"><h4 class="${side==='red' ? 'red':'cyan'}">${side==='red'?'Opponent':'Your fleet'} · ${custom[side].length}/${FLEET_LIMIT}</h4>
    ${Object.entries(SHIPS).map(([type,ship])=>{
      const count = custom[side].filter(u=>u===type).length;
      return `<div class="custom-row">${shipArt(type)}<span>${ship.name}</span>
      ${tool('lobby-minus/'+side+'/'+type,'minus','Remove '+ (side==='red'?'enemy ':'')+ship.name,'small',!count?'disabled':'')}
      <b>${count}</b>${tool('lobby-plus/'+side+'/'+type,'plus','Add '+(side==='red'?'enemy ':'')+ship.name,'small',custom[side].length>=FLEET_LIMIT?'disabled':'')}</div>`;
    }).join('')}</section>`;
  function render(focus = null) {
    const patrol=key==='patrol',trials=key==='trials';
    const config = trials?{trial:trial.id}:patrol?patrolBattle(run):skirmish(key,custom), scenario = SKIRMISHES[key];
    const ready = custom.red.length && custom.blue.length;
    const body = `<div class="battle-lobby${trials?' trials-open':''}">
      <nav aria-label="Scenarios">${choices.map(([id,s,glyph])=>`<button data-act="lobby-scenario/${id}" class="scenario ${id===key?'on':''}" aria-pressed="${id===key}">
        ${icon(glyph,21)}
        <span><b>${s.name}</b><small>${s.difficulty}</small></span>${icon('right',15)}</button>`).join('')}</nav>
      ${trials?challengeSelection(trial):patrol ? `<section class="lobby-intel patrol-intro">
        ${vignette(0,'bell','The Bell Run')}
        <div>${label('Three linked battles','Patrol')}<p class="lead">${run.story}</p></div>
        <p>Choose your route between battles. Your six crews gain experience and carry their damage. Ships you lose stay lost.</p>
        <p class="gold">Play in one sitting. Leaving or reloading ends the patrol.</p>
        </section>` : scenario ? `<section class="lobby-intel">
        <div class="lobby-top">${arenaPreview(config)}<div class="stack">
        ${label('Battlefield')}<h3>${ARENAS[config.arena].name}</h3>
        <p>${config.objective}</p><span class="tiny gold">${config.goal ? config.goal+' points · ':''}${config.duration}s limit</span></div></div>
        <h3>${config.name}</h3><p>${config.desc}</p>
        <div class="twocol">${lineUp(config,0)}${lineUp(config,1)}</div>
        </section>` :
        `<section class="lobby-intel">
          <div class="custom-options"><label>Battlefield<select id="arena">${Object.entries(ARENAS).map(([id,c])=>`<option value="${id}" ${id===custom.arena?'selected':''}>${c.name}</option>`).join('')}</select></label>
          <label>Opponent<select id="opponent">${FACTIONS.slice(1).map((c,i)=>`<option value="${i+1}" ${i+1===custom.enemy?'selected':''}>${c.short}</option>`).join('')}</select></label></div>
          <p>${config.objective}</p><div class="custom-fleets">${fleetPicker('blue')}${fleetPicker('red')}</div></section>`}
      </div>`;
    const share={disabled:key==='custom' && !ready,open:()=>{
      const scroll=$('.panel-content',el).scrollTop;
      const back=()=>{
        render('[data-act="share"]');
        $('.panel-content').scrollTop=scroll;
      };
      const name=trials?trial.name:patrol?run.title:config.name;
      const detail=trials?trial.goal:patrol?'Start the three-battle patrol from the first crossing.':
        ARENAS[config.arena].name+' · '+config.ships.filter(u=>!u.side).length+' vs '+config.ships.filter(u=>u.side).length+
        ' · '+sideName(config,1)+'. Both fleets start in their original order.';
      offerLink({name,detail,fragment:battleLink(key,trial.id,custom),back,lesson:key==='first'});
    }};
    const el = panel({title:'Fleet battle',share,eyebrow:trials?'Standalone challenges':patrol?'Standalone patrol':config.duel?'Two players · One device':'Standalone skirmish',size:'large lobby',body,focus,onBack,
      foot:`<span class="push muted">Campaign progress stays untouched.</span>${key==='first'?button('lobby-learn','Flight school','book','lesson-btn','title="Guided first battle"'):''}${button('lobby-start',(trials?'Take command ':patrol?'Start patrol ':config.duel?'Start duel ':'Deploy fleet ')+icon('arrow'),null,'primary big',key==='custom' && !ready?'disabled':'')}` });
    if(trials && matchMedia('(max-width:650px) and (orientation:portrait)').matches) {
      const content=$('.panel-content',el),intro=$('.challenge-list',el);
      content.scrollTop=Math.min(content.scrollHeight-content.clientHeight,intro.offsetTop-content.offsetTop-8);
    }
    el.onclick = event=>{
      const target = event.target.closest('[data-act^="lobby-"]');
      if (!target) return;
      event.stopPropagation();
      const [act,arg,kind] = target.dataset.act.split('/');
      if (act === 'lobby-start' || act === 'lobby-learn') {
        if(act==='lobby-learn') config.lesson=true;
        config.scenario = key;
        config.lineup = structuredClone(custom);
        onStart(config);
        return;
      }
      if (act === 'lobby-trial') trial=trialAt(arg);
      if (act === 'lobby-scenario') {
        if(arg==='patrol' && key!==arg) sound.play('bell');
        key = arg;
      }
      if (act === 'lobby-plus') custom[arg].push(kind);
      if (act === 'lobby-minus') custom[arg].splice(custom[arg].lastIndexOf(kind),1);
      const scroll = $('.panel-content',el).scrollTop;
      const scrollX = $('.battle-lobby nav',el).scrollLeft;
      render(`[data-act="${target.dataset.act}"]`);
      if(key!=='trials') $('.panel-content').scrollTop = act === 'lobby-scenario' ? 0 : scroll;
      $('.battle-lobby nav').scrollLeft = scrollX;
    };
    if (key==='custom') {
      $('#arena').onchange = event=>{ custom.arena = event.target.value;render('#arena'); };
      $('#opponent').onchange = event=>{ custom.enemy = +event.target.value;render('#opponent'); };
    }
  }
  render();
}
