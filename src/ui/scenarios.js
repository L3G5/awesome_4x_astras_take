import { SCENARIOS, progress } from '../campaign/scenarios.js';
import { ADMIRALS } from '../campaign/catalog.js';
import { $, button, icon, panel, portrait, read, write, escape as e } from './common.js';
import { offerLink } from './share.js';
import './scenarios.css';

const duration=spec=>`${spec.deadline-spec.start} turn${spec.deadline-spec.start>1?'s':''}`;
const recordKey=spec=>'scenario.'+spec.id;
const share=(spec,back)=>({open:()=>offerLink({name:spec.title,detail:spec.preview,fragment:'#scenario='+spec.id,back})});
export function scenarioList(back=null) {
  const cards=SCENARIOS.map(spec=>{
    const rating=read(recordKey(spec),0);
    return `<button class="scenario-card" data-act="briefing/${spec.id}">
      ${portrait(spec.leader)}
      <span class="scenario-copy"><span class="eyebrow">${spec.topic} · ${duration(spec)}</span>
        <b>${spec.title}</b><span>${spec.preview}</span></span>
      <span class="scenario-badge">${rating===2?icon('star')+'Distinction':rating===1?icon('check')+'Cleared':'Turn '+spec.start}</span>${icon('right',18)}</button>`;
  });
  const el=panel({title:'Campaign scenarios',eyebrow:'Practice · Broken Tide',size:'medium scenario-list',onBack:back,
    body:`<div class="stack">${cards.join('')}<p>Play a few turns under the usual rules. Only completion marks are saved. You can return to your campaign at any time.</p></div>`,
    foot:button('close-panel',back?'Back':'Close',back?'back':null)});
  for(const spec of SCENARIOS) {
    $(`[data-act="briefing/${spec.id}"]`,el).onclick=event=>{
      event.stopPropagation();
      briefing(spec,()=>scenarioList(back));
    };
  }
}

function goals(spec,result) {
  return `<div class="scenario-goals">
    ${spec.goals.map((line,i)=>{
      const optional=i===spec.goals.length-1,checked=result?.steps[i];
      const glyph=checked?'check':optional?'star':result?.done?'close':spec.glyph;
      return `<div class="${checked?'met':result?.done?'missed':''}">${icon(glyph,18)}
        <span>${checked?'<span class="sr-goal">Met · </span>':''}${optional?'<em>Bonus</em> ':''}${line}</span></div>`;
    }).join('')}</div>`;
}
const note=spec=>`<details class="scenario-hint"><summary>Show hint</summary><p>${spec.hint}</p></details>`;
function officer(spec,body) {
  return `<div class="scenario-officer">${portrait(spec.leader)}<div><h4>${ADMIRALS[spec.leader].name}</h4><p>${body}</p></div></div>`;
}
const practiceNote='<p class="tiny muted">Practice only · Your campaign is untouched.</p>';
export function briefing(spec,back=null) {
  panel({title:spec.title,eyebrow:`${spec.topic} · ${duration(spec)}`,size:'scenario-brief',onBack:back,
    share:share(spec,()=>briefing(spec,back)),
    body:`<div class="stack">${officer(spec,spec.intro)}
      <h4 class="gold">By the start of turn ${spec.deadline}</h4>${goals(spec)}
      ${note(spec)}${practiceNote}</div>`,
    foot:button('close-panel',back?'Back':'Close',back?'back':null,'ghost push')+button('scenario-play/'+spec.id,'Play turn '+spec.start,'play','primary')});
}

export function directive(spec,s) {
  const left=spec.deadline-s.turn;
  return `<button class="directive" data-act="scenario-info" aria-label="${spec.title} · ${left} turn${left===1?'':'s'} left · See goals and hint">
    ${icon(spec.glyph,21)}<span><b>${spec.title} · ${left}T</b><small>Goals &amp; hint</small></span>${icon('right',14)}</button>`;
}

export function scenarioMenu(spec,s) {
  const result=progress(spec,s);
  const shortcut=spec.id==='solace'?
    button('jobs/0','Jobs','pop')+(s.worlds[0].project?button('project/0','Project','industry'):button('build/0','Build','industry')):
    spec.id==='seraph'?(result.steps[0]?button('colonies','Colonies','orbit'):button('prospects','Settle','sprout'))+button('fleets','Fleets','fleet'):
      button('diplomacy','Diplomacy','trade')+button('victory','Victory','crown');
  panel({title:spec.title,eyebrow:`Practice · Turn ${s.turn} of ${spec.deadline}`,size:'scenario-brief',share:share(spec,()=>scenarioMenu(spec,s)),
    body:`<div class="stack">
      <h4 class="cyan">${e(result.detail)}</h4>${goals(spec,result)}
      <div class="twocol">${shortcut}</div>${note(spec)}
      <div class="row wrap scenario-tools">${button('guide','Guide','book','small')+button('map-key','Map key','map','small')+button('settings','Settings','settings','small')}</div>
      ${practiceNote}</div>`,
    foot:button('scenario-exit','Leave','exit','ghost push')+button('scenario-reset','Restart','reset')+button('close-panel','Resume',null,'primary')});
}

export function scenarioResult(spec,s,result) {
  const key=recordKey(spec),rating=result.distinction?2:result.success?1:0;
  if(rating>read(key,0)) write(key,rating);
  const title=result.distinction?'With distinction':result.success?'Scenario cleared':'Time ran out';
  panel({title:!result.success && s.victory?'Campaign lost':title,eyebrow:`${spec.title} · Turn ${s.turn}`,
    size:'scenario-brief',onBack:false,share:share(spec,()=>scenarioResult(spec,s,result)),
    body:`<div class="stack">${officer(spec,result.recap)}
      <h4 class="${result.success?'cyan':'gold'}">${e(result.detail)}</h4>${goals(spec,result)}
      ${result.distinction?'':note(spec)}${practiceNote}</div>`,
    foot:button('scenario-leave','Leave','exit','ghost push')+button('scenario-retry','Retry','reset')+button('scenario-more','Scenarios','book','primary')});
}
