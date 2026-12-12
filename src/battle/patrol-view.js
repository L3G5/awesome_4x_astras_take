import { newPatrol, patrolBattle, afterFight, choose } from '../../work/patrol/patrol.js';
import { panel, ask, icon, button, shipArt, label, vignette, escape as e, bar, sound, timeText } from '../ui/common.js';
import { SHIPS } from '../campaign/catalog.js';
import { ARENAS } from './scenarios.js';
import { arenaPreview, lineUp } from './lobby.js';
import { playableTape } from './recording.js';
import { watchBattle } from './watch.js';
import { battleReport } from './report.js';
import './patrol.css';

function personnel(run) {
  const lost=run.ships.filter(u=>u.hp===0);
  const crew=u=>`<div class="patrol-ship ${u.hp?'':'lost'}" data-crew="${u.uid}">
    ${shipArt(u.type)}
    <div class="grow">
      <div class="spread"><h4>${e(u.name)} <span class="grade">${u.rank?'★'.repeat(u.rank):''}</span></h4>
        <b class="tiny ${u.hp?'cyan':'red'}">${u.hp?u.hp+' / '+u.maxHp:'Lost in '+u.lostAt}</b></div>
      ${bar(u.hp,u.maxHp,u.hp/u.maxHp<.35?'var(--red)':'var(--cyan)')}
      <div class="spread"><small>${SHIPS[u.type].name} · ${u.hp?u.maxShield+' shield':u.sorties+(u.sorties===1?' sortie':' sorties')}</small>
        <small>${u.kills} ${u.kills===1?'kill':'kills'}</small></div>
    </div>
  </div>`;
  return `<section class="patrol-manifest">
    ${label('Patrol roster',(run.ships.length-lost.length)+' afloat · '+lost.length+' lost')}
    <div class="patrol-crew">${run.ships.filter(u=>u.hp).concat(lost).map(crew).join('')}</div>
    <p><span class="gold">★</span> Each star adds 6% damage. Survive a victory and deal damage without withdrawing to earn one. Two per crew.</p>
  </section>`;
}
function history(run) {
  return `<section class="patrol-record">${label('Battle reports',run.reports.every(playableTape)?'Open to watch replay':'')}
    ${run.reports.map((r,i)=>button('patrol-report/'+i,
      `<span class="grow">${i+1} · ${e(r.name)}</span><span class="tiny">${timeText(r.seconds)}</span>${icon('right',14)}`,
      r.winner===0?'check':'battle','small')).join('')}</section>`;
}
const choiceIcons={yard:'industry',escort:'ship',refit:'shield',pilots:'fleet'};
const choices=run=>`<div class="patrol-choices">${run.choices.map(c=>button('patrol-choice/'+c.id,
  `<span class="grow"><strong>${e(c.name)}</strong><small>${e(c.detail)}</small></span>${icon('right')}`,
  choiceIcons[c.id],'patrol-choice')).join('')}</div>`;
function recon(run) {
  const config=patrolBattle(run);
  return `<div class="patrol-plan">
    ${arenaPreview(config)}
    <div>${label(ARENAS[run.arena].name,config.duration+'s')}<p>${config.objective}</p></div>
  </div>
  <div class="twocol">${lineUp(config,0)}${lineUp(config,1)}</div>`;
}

// Only these callbacks own the patrol. They never write to campaign state.
// A route preview can be dismissed without committing to the next leg.
export function startPatrol(game,exit) {
  function launch(run) {
    const config=patrolBattle(run);
    config.leg=run.leg;
    game.battle(config,result=>{
      const next=afterFight(run,result);
      if(next.phase==='won') sound.play('bell');
      view(next);
    },exit);
  }
  function view(run,previous=null) {
    const ready=run.phase==='ready', picking=run.phase==='choice', won=run.phase==='won';
    const ending=!ready && !picking;
    const art=ending ? (won?4:5) : ({bell:0,yard:1,escort:2,home:3})[run.key];
    const banner=ending ? won?'Little June is home':'The crossing closes' : run.name;
    const title=ready?'Prepare the fleet' : picking ? (run.leg===1?'Choose the passage':'One last stop') :
      won?'Rescue complete':run.outcome==='draw'?'Passage blocked':'Patrol lost';
    const stage=ready?'Briefing':picking || won?'Victory':run.outcome==='draw'?'Draw':'Defeat';
    const back=()=>view(run,previous);
    const archive=i=>battleReport(run.reports[i],{archived:true,onBack:back,onPractice:game.practice});
    const latest=run.reports.length-1;
    const foot=ready ?
      button('patrol-back','Change choice','back','ghost push')+
      button('patrol-depart','Deploy fleet '+icon('arrow'),null,'primary') :
      ending ? button('patrol-home','Back','back','ghost push')+button('patrol-again','New patrol','reset','primary') :
      button('patrol-abort','Leave patrol','exit','ghost push')+
      (playableTape(run.reports[latest]) ? button('patrol-watch','Watch replay','play','accent') :
        button('patrol-report/'+latest,'Battle report','book','accent'));
    const el=panel({title,eyebrow:`The Bell Run · ${run.leg} of 3 · ${stage}`,
      size:'large patrol',onBack:ready?()=>view(previous):false,
      body:`<div class="patrol-page">
        <section class="patrol-brief">
          ${vignette(art,'bell',e(banner))}
          <p class="lead">${e(run.story)}</p>
          ${ready?recon(run):picking?choices(run):history(run)}
        </section>
        <section class="patrol-right">${personnel(run)}${ending?'':history(run)}</section>
      </div>`,foot});
    el.onclick=evt=>{
      const target=evt.target.closest('[data-act^="patrol-"]');
      if(!target) return;
      evt.stopPropagation();
      const [key,arg]=target.dataset.act.split('/');
      sound.play('click');
      if(key==='patrol-choice') view(choose(run,arg),run);
      if(key==='patrol-report') archive(+arg);
      if(key==='patrol-watch') watchBattle(run.reports[latest],()=>archive(latest),game.practice);
      if(key==='patrol-back') view(previous);
      if(key==='patrol-depart') launch(run);
      if(key==='patrol-again') launch(newPatrol());
      if(key==='patrol-home') exit();
      if(key==='patrol-abort') confirmExit(back);
    };
  }
  launch(newPatrol());
}

export function confirmExit(onBack) {
  ask('Leave the patrol?','Your crews and battle records will be lost. Your campaign stays as you left it.',
    'leave-battle','Leave patrol',{danger:true,onBack});
}
