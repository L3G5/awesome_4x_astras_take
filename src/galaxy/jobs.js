import { $, $$, button, tool, icon, panel, escape as e, signed, bar } from '../ui/common.js';
import { JOBS, FOCUS, population, crowding, jobCapacity } from '../campaign/workforce.js';
import { CATALOG, FINAL_TURN } from '../campaign/catalog.js';
import { staffPreview, transfer, buildingImpact, replacementForecast } from '../campaign/employment.js';
import './jobs.css';

const quantities={
  credits:['Credits','credits'],ore:['Alloy','ore'],science:['Science','science'],work:['Build','industry'],growth:['Growth','sprout'],
};
const turns=n=>n+(n===1?' turn':' turns');
const current=w=>w.staff || {focus:'balanced'};
const slotHint=(w,key,capacity)=>{
  if(key==='grower') return crowding(w)?'Before crowding':'Two jobs per colony';
  if(key==='clerk') return 'Available to reassign';
  if(!capacity) return JOBS[key].source;
  const slots={
    engineer:[['yard','Shipyard'],['bastion','Bastion'],['industry','Foundry']],
    miner:[['mine','Extractor'],['industry','Foundry']],
    researcher:[['lab','Lab'],['learning','Academy'],['beacon','Beacon']],
    broker:[['market','Exchange']],
  };
  if(!slots[key]) return JOBS[key].source;
  return slots[key].filter(([b])=>w.buildings.includes(b)||w.charter===b).map(([,name])=>name).join(' + ') || 'Colony';
};

function replacementNote(turn,result,showRate=false) {
  if(!result?.replace) return '';
  const finish=turn+result.elapsed,name=CATALOG[result.replace].name;
  if(finish>FINAL_TURN) return '<span class="gold">Finishes after turn '+FINAL_TURN+'</span>';
  const extra=result.newPopulationSlot?result.pop+' people':result.newTechSlot?'Orbital works':'Open slot';
  const outcome=result.kept?extra+' · Keeps '+name:'Replaces '+name;
  const rates=showRate?' · '+result.rates.credits+' local credits':'';
  return `<span class="replacement-note ${result.kept?'green':'gold'}">Turn ${finish} · ${outcome}${rates}</span>`;
}

export function changeInOutput(s,w,plan,replace) {
  if(plan.ship) return `<span class="job-impact">${icon('credits',14)} ${plan.upkeep} upkeep per turn</span>`;
  const forecast=replacementForecast(s,w,plan,replace);
  if(forecast && s.turn+forecast.elapsed>FINAL_TURN) return '';
  const impact=forecast||buildingImpact(s,w,plan,replace);
  if(!impact) return '';
  const {total,moves,workers}=impact;
  const resources={...quantities,administration:['Population toward orders','orders']};
  const yields=changes=>Object.entries(changes).filter(([,n])=>n).map(([key,n])=>
    `<b class="${n>0?'green':'red'}" title="${resources[key][0]}" aria-label="${signed(n)} ${resources[key][0]}">${icon(resources[key][1],14)}${signed(n)}${key==='administration'?' pop':''}</b>`).join('');
  const change=sign=>Object.entries(moves).filter(([,n])=>n*sign>0).map(([role,n])=>{
    const count=Math.abs(n),name=JOBS[role].name.toLowerCase();
    return count+' '+(count===1?name.slice(0,-1):name);
  }).join(', ');
  const reassigned=Object.keys(moves).length>0;
  if(!Object.keys(total).length && !reassigned && !forecast) return '';
  const hires=(forecast?.pop??w.pop)-w.pop;
  const from=[change(-1),hires?hires+' new worker'+(hires===1?'':'s'):''].filter(Boolean).join(', ');
  const when=forecast?'Total change by completion':'At '+w.pop+' people · Total';
  return `<span class="job-impact">${replacementNote(s.turn,forecast)}${when} ${yields(total)||'unchanged'}
    ${reassigned?`<small>${from} → ${change(1)} ${hires?'':yields(workers)}</small>`:''}</span>`;
}

export function jobLink(w,outlook,inList=false) {
  const step=outlook.turns?'+1 in '+turns(outlook.turns):'Growing';
  const focus=FOCUS[current(w).focus];
  return `<button class="job-link${inList?' site-jobs'+(current(w).focus!=='balanced'?' prioritized':''):''}" data-act="jobs/${w.id}" aria-label="${e(w.name)} jobs · ${focus} · ${population(w)} population · ${step}">
    <span>${icon('pop',17)}<b>${inList?population(w)+' · Jobs':'Jobs · '+focus}</b></span>
    <span>${inList?focus:step}${icon('right',14)}</span>
    ${inList?'<small>'+step+'</small>':bar(w.growth,100,'var(--green)')}
  </button>`;
}

function jobRow(w,key,index,cap,species) {
  const job=JOBS[key],max=cap[key];
  const singular=job.name.slice(0,-1).toLowerCase();
  return `<article class="job-row ${!max?'job-locked':''}" data-job="${key}">
    ${index<6?`<div class="citizen" aria-hidden="true" style="background-position:${index%3*50}% ${Math.floor(index/3)*100}%"></div>`:
      `<div class="citizen expert" aria-hidden="true">${icon(job.icon,30)}</div>`}
    <div class="job-desc"><strong>${job.name}</strong>
      <span>${icon(job.icon,14)} ${key==='broker' && species==='vesper'?'+3 science · +3':'+'+job.rate} ${key==='dispatcher'?'pop for orders':job.resource==='work'?'construction':quantities[job.resource][0].toLowerCase()}</span>
      <small>${slotHint(w,key,max)}</small></div>
    <div class="job-step">
      ${!max?icon('lock',17):key!=='clerk'?tool('reduce-job/'+key,'minus','Reassign one '+singular+' as a clerk','small'):''}
      <strong class="count"></strong>
      ${max && key!=='clerk'?tool('add-job/'+key,'plus','Assign one '+singular,'small'):''}
    </div>
  </article>`;
}

export function jobsPanel(s,id,back=null) {
  const w=s.worlds[id];
  if(!w || w.owner!==0) return;
  const start=current(w), cap=jobCapacity(w), before=staffPreview(s,w);
  const choices=Object.entries(FOCUS).filter(([k])=>start.focus===k || k!=='manual' && (k!=='administration'||cap.dispatcher));
  const box=panel({title:e(w.name)+' · Jobs',eyebrow:'Population · Free action',
    size:'medium jobs-panel',onBack:back,
    body:`<div class="workforce">
      <div class="work-head">
        <div class="people"><b>${icon('pop',19)} ${w.pop} people</b><span id="next-person"></span>
          ${bar(w.growth,100,'var(--green)')}</div>
        <label class="job-focus">Priority <select id="job-focus">${choices.map(([key,name])=>
          `<option value="${key}" ${key===start.focus?'selected':''}>${name}</option>`).join('')}</select></label>
      </div>
      <div class="growth-target"></div>
      <div class="job-rates" aria-label="Colony output per turn" role="group"></div>
      <div class="staff-note" role="status"></div>
      <div class="job-scroll scroller">
        <div class="job-cards">${Object.keys(JOBS).map((k,i)=>i<6 || cap[k]?jobRow(w,k,i,cap,s.factions[0].species):'').join('')}</div>
        <details class="job-help"><summary>Growth forecast and job rules</summary><div class="after-growth"></div>
          <p>Every person adds 1 credit and 1 construction each turn, plus their job bonus. Use + to turn a clerk into a specialist and − to move them back. Choose a priority to let the governor assign everyone automatically.</p>
          <p>In Manual, new workers and specialists whose jobs disappear become clerks. Each 100 growth adds a worker. Fractional population counts toward orders and Legacy. Slots open at 6, 10 and 14 workers. Living domes double base growth. Crowding slows growth after five workers, or eight with a Ring habitat. Growth continues at every size.</p>
          <p>Relay offices train dispatchers. Each counts as 6 extra population for orders only. Ring habitats, refineries and observatories unlock better construction, mining and science jobs.</p>
          <p>Shipyards and Foundries train engineers. An Extractor opens two miner jobs. Laboratories, Academies and beacons add research positions. An Exchange hires brokers.</p>
        </details>
      </div>
      <div class="job-outlook"></div>
    </div>`,
    foot:button('close-panel','Cancel','back','ghost push')+'<span class="pay-summary" role="status"></span>'+button('staff/'+id,'Apply jobs','check','primary','disabled')});
  const select=$('#job-focus',box);
  const confirm=$('[data-act^="staff/"]',box);
  box.returnToList=back;
  let manual=start.focus==='manual'?start:null;
  function render(plan) {
    box.jobPlan=plan;
    const {jobs,rates,turns:n,project,empire,milestone,slot,nextJobs,after,completion}=staffPreview(s,w,plan);
    if(plan.focus==='manual') {
      manual=plan;
      if(!select.querySelector('[value="manual"]')) select.add(new Option('Manual','manual'));
    }
    select.value=plan.focus;
    const same=Object.keys(JOBS).every(k=>jobs[k]===before.jobs[k]);
    const changed=start.focus!==plan.focus || !same;
    confirm.disabled=!changed;
    $('#next-person',box).textContent=n?'Next in '+turns(n)+' · '+w.growth+'/100':'Growing · '+w.growth+'/100';
    $('.job-rates',box).innerHTML=Object.entries(quantities).map(([key,[name,glyph]])=>{
      const diff=rates[key]-before.rates[key];
      return `<div data-yield="${key}"><small>${name}</small><b>${icon(glyph,17)}${rates[key]}</b>
        <span class="${diff<0?'red':'green'}">${diff?signed(diff):''}</span></div>`;
    }).join('');
    const note=$('.staff-note',box);
    const goal=Object.keys(JOBS).find(key=>JOBS[key].resource===plan.focus);
    const noSlots=goal && !Object.keys(JOBS).some(k=>JOBS[k].resource===plan.focus && cap[k]);
    const nextRole=nextJobs && Object.keys(jobs).find(role=>nextJobs[role]===jobs[role]+1 &&
      Object.keys(jobs).every(k=>role===k || nextJobs[k]===jobs[k]));
    const hire=nextRole?JOBS[nextRole].name.slice(0,-1).toLowerCase():null;
    const policy=noSlots?'No openings · '+JOBS[goal].source+' needed.':
      !n?'Growth continues beyond this campaign.':
      (same && changed)?'Same jobs now. Priority applies as openings appear.':
      (plan.focus==='manual'?'Manual':'Auto')+(hire?' · Next worker becomes '+(['engineer','astronomer'].includes(hire)?'an ':'a ')+hire+'.':' · Jobs change with the next arrival.');
    const target=$('.growth-target',box);
    const rate=Math.round(400/(4+crowding(w)));
    const growth=milestone?slot+' people · +1 building slot in '+turns(milestone):'Population '+population(w);
    target.textContent=growth+(rate<100?' · '+rate+'% growth after crowding':'');
    const values=$('.after-growth',box);
    values.hidden=!n;
    if(n) values.innerHTML=`<p>After the next arrival, with current jobs, projects and research</p>
      <div>${Object.entries(quantities).map(([key,[name,glyph]])=>`<span>${icon(glyph,16)} ${after[key]} ${name.toLowerCase()}</span>`).join('')}</div>`;
    const help=jobs.clerk?'+ assigns a clerk. − returns one.':'Use − to free a clerk first.';
    note.innerHTML=`${replacementNote(s.turn,completion,true)||('<span>'+policy+'</span>')}<b class="${jobs.clerk?'cyan':'gold'}">${help}</b>`;
    for(const row of $$('.job-row',box)) {
      const key=row.dataset.job,n=jobs[key];
      row.classList.toggle('filled',n>0);
      row.classList.toggle('changed',n!==before.jobs[key]);
      const score=$('.count',row);
      score.innerHTML=key==='clerk'?String(n):cap[key]?`${n}<small>/${cap[key]}</small>`:'';
      score.setAttribute('aria-label',JOBS[key].name+' '+n+(key==='clerk'?'':' of '+cap[key]));
      const [minus,plus]=$$('button',row);
      if(!minus) continue;
      minus.disabled=n===0;
      plus.disabled=n>=cap[key] || jobs.clerk===0;
    }
    const due=project?`<span>${icon('industry',15)} ${CATALOG[w.project.key].name} · ${project===before.project?'':before.project+' → '}${turns(project)}</span>`:'';
    const risk=s.turn>=FINAL_TURN?'<span>Final turn · No further income</span>':empire.atRisk?`<span class="red">${e(empire.atRisk.name)} at risk · ${empire.shortfall} credits short</span>`:
      empire.aligning&&!empire.payment?'<span class="gold">Alignment unfunded</span>':'';
    const summary=$('.pay-summary',box);
    const danger=empire.shortfall || (empire.aligning&&!empire.payment);
    summary.classList.toggle('red',!!danger);
    summary.textContent=s.turn>=FINAL_TURN?'Final turn':empire.shortfall?empire.shortfall+' short':danger?'Unfunded':before.empire.shortfall?'Pay covered':'Net '+signed(empire.net);
    $('.job-outlook',box).innerHTML=`<span>${icon('credits',15)} Empire ${signed(empire.net)}/turn</span>${cap.dispatcher?`<span>${icon('orders',15)}${empire.orders.total} orders next turn</span>`:''}${due}${risk}`;
  }
  select.onchange=()=>render(select.value==='manual'?manual:{focus:select.value});
  for(const el of $$('.job-step button',box)) el.onclick=event=>{
    event.stopPropagation();
    const [act,key]=el.dataset.act.split('/');
    const plan=transfer(w,box.jobPlan,key,act==='add-job'?1:-1);
    if(plan) render(plan);
    if(el.disabled && !event.detail) {
      const alt=$('button:enabled',el.parentNode);
      (alt||select).focus({preventScroll:true});
    }
  };
  render(start);
}
