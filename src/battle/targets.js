import { $$, button, icon, label, panel, shipArt, escape as e, sound } from '../ui/common.js';
import { FACTIONS, SHIPS } from '../campaign/catalog.js';

// A fixed-order list keeps a ship in the same place while aim modes change.
// It also gives touch and keyboard users an exact alternative to canvas hits.
export function targetList({sim,aim,selected,queued,suggestion=null,onPick,onBack}) {
  const canOrder=selected.size>0;
  const friends=sim.ships.filter(u=>u.alive && !u.side);
  const foes=sim.ships.filter(u=>u.alive && u.side);
  const escort=aim==='escort';
  const advance=aim==='attackMove';
  const heading=selected.size===1 ? e(sim.ships[[...selected][0]].name) :
    selected.size===friends.length?'Entire fleet':selected.size+' selected';
  const actionText=verb=>(queued && verb!=='Select'?'Queue ':'')+verb;
  const relayRows=sim.points.map((p,i)=>button('mark/relay/'+i,
    `<span>Relay ${String.fromCharCode(65+i)}<small>${['Open','Yours','Enemy'][p.owner+1]}</small></span>
    <b>${actionText(advance?'Advance':'Move')}</b>`,'beacon','mark relay-mark',canOrder?'':'disabled')).join('');
  const row = u=>{
    const action=u.side?'focus':escort?'escort':'select';
    const disabled=(u.side && !canOrder) || (escort && !u.side && selected.has(u.id) && selected.size===1);
    const summary=`${Math.ceil(u.hp)}/${u.maxHp} hull · ${Math.ceil(u.shield)} shield`;
    return `<button class="mark ${u.side?'foe-mark':'ally-mark'}" data-act="mark/${action}/${u.id}" ${disabled?'disabled':''}>
      ${shipArt(u.type)}
      <span><strong>${e(u.name)}</strong> <small>${FACTIONS[u.owner].short} · ${SHIPS[u.type].name}</small>
      <small>${summary}</small></span>
      <b>${disabled?(u.side?'No orders':'Selected'):actionText({focus:'Focus',escort:'Escort',select:'Select'}[action])+' '+icon('right',13)}</b>
    </button>`;
  };
  const crew=`<section>${label(escort?'Ship to protect':'Your ships',friends.length)}${friends.map(row).join('')}</section>`;
  const hostile=`<section>${label('Enemy ships',foes.length)}${foes.map(row).join('')}</section>`;
  const mode=escort?'Protect a friendly ship':aim==='focus'?'Choose an enemy':queued?'Add a waypoint':'Targets';
  const el=panel({title:mode,eyebrow:heading+' · Paused',size:'medium target-list',onBack,
    body:`${!escort && aim!=='focus' && relayRows?`<div class="relay-marks">${relayRows}</div>`:''}
      <div class="ship-marks">${escort || !canOrder?crew+hostile:hostile+crew}</div>`,
    foot:`<span class="push tiny muted">Use the arrow keys to browse. Enter confirms.</span>${button('close-panel','Back to battle','back','small')}`,
  });
  const items=$$('.mark:enabled',el);
  const suggested=suggestion==null?null:items.find(node=>node.dataset.act==='mark/focus/'+suggestion);
  (suggested || items[0])?.focus({preventScroll:true});
  suggested?.scrollIntoView({block:'nearest'});
  el.onkeydown=event=>{
    const jump={ArrowUp:-1,ArrowDown:1,ArrowLeft:-1,ArrowRight:1}[event.key];
    if(!jump || !items.length) return;
    event.preventDefault();
    const idx=items.indexOf(document.activeElement);
    const next=items[(items.length+idx+jump)%items.length];
    next.focus({preventScroll:true});
    next.scrollIntoView({block:'nearest'});
  };
  el.onclick=event=>{
    const item=event.target.closest('.mark:enabled');
    if (!item) return;
    event.stopPropagation();
    const [,kind,id]=item.dataset.act.split('/');
    sound.play('click');
    onPick(kind,+id);
  };
}
