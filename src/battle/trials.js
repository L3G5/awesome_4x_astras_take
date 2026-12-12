import { DRILLS, gradeDrill } from '../../work/drills/drills.js';
import { HZ } from '../../work/helm/helm.js';
import { button, icon, label, read, write, vignette, timeText, panel } from '../ui/common.js';
import { ARENAS } from './scenarios.js';
import './trials.css';

const skills=['Fleet target','One ship','Two wings'];
export const trialAt=id=>DRILLS.find(d=>d.id===id) || DRILLS[0];
function completed() {
  const stored=read('trials',[]);
  return DRILLS.filter(d=>Array.isArray(stored) && stored.includes(d.id)).map(d=>d.id);
}

export function challengeSelection(d) {
  const done=completed(),index=DRILLS.indexOf(d);
  const field=ARENAS[d.arena];
  return `<section class="lobby-intel challenge-list">
      ${label('Command trials',done.length+' of 3 complete')}
      <div class="trial-tabs">${DRILLS.map((item,i)=>`<button data-act="lobby-trial/${item.id}" aria-pressed="${d===item}" title="${item.name}">
        <small>${done.includes(item.id)?icon('check',15)+' Complete':'0'+(i+1)}</small>
        <b>${skills[i]}</b></button>`).join('')}</div>
      ${vignette(index*2,'trials',d.name)}
      <p class="trial-goal">${icon('flag',16)} ${d.goal}</p>
      <p>${d.brief}</p>
      <p class="trial-time">${icon('clock',15)} ${field.name} · Starts paused with ${timeText(field.duration-d.tick/HZ)} left</p>
    </section>`;
}

export function missionBar(d) {
  return `<div id="mission-bar">
    <span>${icon('flag',16)} <b>${d.goal}</b></span>
    ${button('trial-hint','Hint','help','small ghost','title="See briefing and optional hint"')}
    ${button('finish-orders','Run plan','forward','small accent','title="Finish instantly with your current orders"')}
    </div>`;
}

export function briefing(d,back) {
  panel({title:d.name,eyebrow:'Command trial · Paused',size:'trial-brief',
    body:`<div class="stack">${vignette(DRILLS.indexOf(d)*2,'trials')}
      <p class="trial-goal">${icon('flag',16)} ${d.goal}</p><p>${d.brief}</p>
      <p class="trial-clue"><b>Hint</b> · ${d.hint}</p>
      <p>Give orders while paused. Resume to watch and adjust, or Run plan to see the result immediately. A victory alone may leave your assignment unfinished.</p>
    </div>`,onBack:back||null,foot:button('close-panel',back?'Back to result':'Back to orders','back','primary')});
}

export function completeTrial(practice,result) {
  const {drill,original}=practice;
  const {passed,detail}=gradeDrill(drill.id,result);
  const index=DRILLS.indexOf(drill),done=completed();
  if(passed && !done.includes(drill.id)) done.push(drill.id);
  const saved=!passed || write('trials',done);
  return {passed,detail,drill,original,index,count:done.length,saved,
    next:DRILLS[index+1]?.id};
}

export function verdict(trial) {
  const {passed,detail,drill,index,saved}=trial;
  return `<section class="verdict" data-passed="${passed}">
      ${vignette(index*2+Number(passed),'trials')}
      <div class="stack">
        <h3 class="${passed?'green':'gold'}">${icon(passed?'check':'flag',19)} ${passed?'Trial complete':'Goal missed'}</h3>
        <p class="trial-goal">${drill.goal}</p>
        <p>${detail}</p>
        ${saved?'':'<small>Trial progress could not be saved in this browser.</small>'}
        <div class="row wrap">${button('trial-original','Original replay','play','small ghost')}
          ${!passed?button('trial-help','Hint','help','small ghost'):''}
        </div>
      </div>
    </section>`;
}
export function trialActions(trial) {
  const next=trial.next && trial.passed;
  return button('leave-battle','Trials','back','ghost push')+
    button('rematch','Retry','reset',next?'':'primary')+
    (next?button('next-trial','Next trial','arrow','primary'):'');
}
