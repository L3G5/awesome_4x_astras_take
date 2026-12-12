import { $, $$, button, icon, panel, escape as e, price, planetArt, statusIcon } from '../ui/common.js';
import { PROJECTS, SHIPS, CATALOG } from '../campaign/catalog.js';
import { sitesFor } from '../campaign/planning.js';
import { jobsPanel, jobLink } from './jobs.js';
import { completions, findCrew } from '../campaign/dispatches.js';
import { slots } from '../campaign/state.js';
import { building, project } from './panels.js';

const group=(title,catalog,chosen)=>`<optgroup label="${title}">${Object.entries(catalog)
  .map(([code,item])=>`<option value="${code}" ${chosen===code?'selected':''}>${item.name}</option>`).join('')}</optgroup>`;
const turns=n=>n+(n===1?' turn':' turns');

// Show the new ship in its current team. Its launch team stays in the log.
function completion(s,entry) {
  if(!entry) return '';
  const crew=findCrew(s,entry);
  const check=icon('check',14), description=e(entry.text);
  if(crew) {
    const {ship,team}=crew;
    const name=e(ship.name)+(ship.name===team.name?'':' · '+e(team.name));
    return `<button class="completion" data-act="fleet/${team.id}" title="${description} Locate ${e(team.name)}"
       aria-label="Launched ${e(ship.name)}. Locate fleet ${e(team.name)}">${check}<span>${name}</span>${icon('right',14)}</button>`;
  }
  const title=entry.project?CATALOG[entry.project].name+' complete':entry.text;
  return `<small class="completion" title="${description}">${check} ${e(title)}</small>`;
}

function siteRow(s,site,entry) {
  const {w,yields:y,plan,replacement,eligible}=site;
  const buildings=w.buildings.map(k=>`<span title="${CATALOG[k].name}" aria-label="${CATALOG[k].name}"
    class="${k==='beacon'?'gold':k==='yard'?'cyan':''}">${icon(CATALOG[k].icon,15)}</span>`).join('');
  const tags=`<span class="site-tags">${buildings}<small>${w.buildings.length}/${slots(s,w)}</small></span>`;
  const title=`<span class="site-title">${e(w.name)} ${w.home!==-1?icon('crown',14):''}</span>`;
  const income=`<span class="row tiny wrap">${price(y.credits,y.ore)}${statusIcon('science',y.science)}${statusIcon('industry',y.work)}</span>`;
  let actions;
  if(w.project) {
    const duration=turns(site.outlook.project);
    actions=button('project/'+w.id,'<span>'+CATALOG[w.project.key].name+'<small>'+duration+' left</small></span>','clock','small');
  } else if(!plan) actions=button('build/'+w.id,'Build','plus','small accent');
  else if(!eligible) actions=`<span class="unavailable">${e(plan.reason)}</span>`;
  else actions=button('build/'+w.id,'<span>'+turns(plan.turns)+'<small>'+(replacement?'Replace':'Review')+'</small></span>','right','small accent');
  return `<div class="registry-row site" data-site="${w.id}">
    <div class="site-summary">
      <button class="site-world" data-act="goto/${w.id}" title="Locate ${e(w.name)}">${planetArt(w.type)}
        <span class="site-info">${title}${tags}${income}</span>
      </button>
      ${completion(s,entry)}
    </div>
    ${jobLink(w,site.outlook,true)}
    <div class="site-actions">${actions}</div>
  </div>`;
}

export function colonies(s,preferred='',scroll=0) {
  const key=Object.hasOwn(CATALOG,preferred)?preferred:'';
  const sites=sitesFor(s,key), open=sites.filter(row=>!row.w.project);
  const finished=new Map(completions(s).map(entry=>[entry.world,entry]));
  const count=sites.filter(({w})=>finished.has(w.id)).length;
  const spec=sites[0]?.plan;
  const controls=sites.length ? `<label class="site-filter">
    <span>Compare</span><select id="compare" aria-label="Compare construction times">
      <option value="">All colonies</option>${group('Infrastructure',PROJECTS,key)}${group('Ships',SHIPS,key)}
    </select>
    ${spec?price(spec.credits,spec.ore):''}
  </label>`:'';
  const summary=spec ? `<p class="site-key">${sites.filter(row=>row.eligible).length} of ${sites.length} available · Fastest first at current production</p>`:'';
  const el=panel({title:'Colonies',eyebrow:open.length+' idle · '+(sites.length-open.length)+' building'+(count?' · '+count+' finished':''),size:'medium colonies',
    body:`<div class="comparison">${controls}${summary}</div>
      <div class="registry">${sites.map(site=>siteRow(s,site,finished.get(site.w.id))).join('')||'<p>Find a safe world and settle your ark.</p>'}</div>`,
    foot:button('economy','Economy','credits','ghost push')+button('close-panel','Return','back','ghost')});
  const filter=$('#compare',el);
  if(filter) filter.onchange=()=>{
    colonies(s,filter.value);
    $('#compare')?.focus({preventScroll:true});
  };
  const scroller=$('.panel-content',el);
  scroller.scrollTop=scroll;
  for(const b of $$('[data-act^="jobs/"],[data-act^="build/"],[data-act^="project/"]',el)) b.onclick=event=>{
    event.stopPropagation();
    const [action,id]=b.dataset.act.split('/');
    const y=scroller.scrollTop;
    const origin={key,returnToList:()=>colonies(s,key,y)};
    if(action==='jobs') jobsPanel(s,+id,origin.returnToList);
    else if(action==='project') project(s,+id,origin);
    else building(s,+id,Object.hasOwn(SHIPS,key)?'ships':'projects',null,origin);
  };
}
