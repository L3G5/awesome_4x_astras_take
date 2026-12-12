import { $, $$, button, escape as e, panel, shipArt, sound } from '../ui/common.js';
import { SHIPS } from '../campaign/catalog.js';

// The same selection editor works with touch, a keyboard or a mouse. Stage
// changes locally so dismissing the panel cannot change live ship orders.
export function groupEditor({ ships, roster, selected, onSelect, onBack }) {
  const {groups,originals,label,intact,multi}=roster;
  const crew = ships.filter(u=>!u.side && u.alive);
  const live = new Set(crew.map(u=>u.id));
  const group = key=>groups.get(+key)?.filter(id=>live.has(id)) || [];
  const displaced=[...originals].filter(([key])=>!intact(key));
  const chosen = new Set(selected);
  const keys = Array.from(groups.keys()).sort((a,b)=>a-b);
  const slot = Array.from({length:9},(_,i)=>i).find(i=>!groups.has(i)) ?? 0;
  const row = u=>`<label class="ship-check">
      <input type="checkbox" value="${u.id}" ${chosen.has(u.id)?'checked':''}>
      ${shipArt(u.type)}
      <span class="grow"><b>${e(u.name)}</b><small>${multi && u.fleetName?e(u.fleetName)+' · ':''}${SHIPS[u.type].name} · ${Math.ceil(u.hp)} hull</small></span>
    </label>`;
  const el = panel({
    title:'Command groups',eyebrow:'Select ships · Paused',size:'medium group-editor',onBack,
    body:`<div class="stack">
      <div class="row wrap wing-picker">${keys.map(key=>button('pick-wing/'+key,e(label(key))+' · '+group(key).length,null,'small',!group(key).length?'disabled':'')).join('')}</div>
      ${displaced.length?`<div class="row wrap wing-picker"><span class="tiny">Original fleets</span>${displaced.map(([key,fleet])=>button('pick-original/'+key,e(fleet.name),null,'small ghost',fleet.ids.some(id=>live.has(id))?'':'disabled')).join('')}</div>`:''}
      <div class="spread">${button('check-all','Select all',null,'ghost small')}${button('uncheck','Clear',null,'ghost small')}</div>
      <div class="twocol crew-checks">${crew.map(row).join('')}</div>
      <p>Use this selection once, or save it as a numbered group for this battle.</p>
      <div class="row"><select id="slot" class="grow" aria-label="Group slot">
        ${Array.from({length:9},(_,i)=>`<option value="${i}" ${i===slot?'selected':''}>${i+1} · ${e(label(i))} · ${group(i).length || 'Empty'}</option>`).join('')}</select>
        ${button('save-wing','Save group','check','accent')}</div>
      </div>`,
    foot:`<span class="push" id="group-count"></span>${button('set-selection','Select ships','fleet','primary')}`,
  });
  const boxes=$$('input',el);
  const values = ()=>boxes.filter(b=>b.checked).map(b=>+b.value);
  const refresh = ()=>{
    const ids = values();
    $('#group-count',el).textContent=ids.length+' of '+crew.length+' selected';
    for (const btn of $$('[data-act^="pick-wing/"]',el)) {
      const members=group(btn.dataset.act.split('/')[1]);
      const active=ids.length && members.length===ids.length && members.every(id=>ids.includes(id));
      btn.setAttribute('aria-pressed',String(!!active));
      btn.classList.toggle('chosen',!!active);
    }
    $('[data-act="set-selection"]',el).disabled=!ids.length;
    $('[data-act="save-wing"]',el).disabled=!ids.length;
  };
  el.oninput=refresh;
  el.onclick=event=>{
    const ctl=event.target.closest('button[data-act]');
    if (!ctl) return;
    const [command,arg]=ctl.dataset.act.split('/');
    if (command==='close-panel') return;
    event.stopPropagation();
    let ids=[];
    switch(command) {
      case 'pick-wing':ids=group(arg);break;
      case 'pick-original':ids=originals.get(+arg).ids;break;
      case 'check-all':ids=[...live];break;
      case 'uncheck':break;
      case 'set-selection':onSelect(values());return;
      case 'save-wing':onSelect(values(),+$('#slot').value);return;
      default:return;
    }
    for (const b of boxes) b.checked=ids.includes(+b.value);
    refresh();sound.play('select');
  };
  refresh();
}
