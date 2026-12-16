import { $, button, escape as e, panel } from './common.js';
import { campaignLink } from '../links.js';
import { ADMIRALS, LEVELS, SPECIES } from '../campaign/catalog.js';

// The fragment stays in the browser. Never copy a query string, autosave
// or any in-progress game state. A selected field works without Clipboard.
export function offerLink({name,detail,fragment,back,lesson=false}) {
  const draw=learn=>{
    const site=document.getElementById('portable-source')?.content;
    const url=site?new URL(site):new URL(location.pathname,location.origin);
    url.hash=learn?'#learn':fragment;
    const el=panel({title:'Share setup',eyebrow:'Broken Tide',size:'compact link-card',onBack:back,
      body:`<div class="stack">
        <h3>${learn?'Flight school':e(name)}</h3>
        <p>${learn?'Open a guided battle that starts paused.':e(detail)}</p>
        <label class="row-label" for="share-url">Link</label>
        <input id="share-url" type="text" value="${e(url.href)}" readonly spellcheck="false">
        <p class="copy-status" role="status">The link leaves both players’ saves untouched.</p>
        ${lesson?button('toggle-lesson',learn?'Share First contact':'Share Flight school',learn?'battle':'book','small ghost'):''}
      </div>`,foot:button('close-panel','Back','back','ghost push')+button('copy-link','Copy link','copy','primary'),
      focus:'[data-act="copy-link"]'});
    const box=$('#share-url',el);
    box.onfocus=box.onclick=()=>box.select();
    el.onclick=async event=>{
      const key=event.target.closest('[data-act]')?.dataset.act;
      if(key==='toggle-lesson') {event.stopPropagation();draw(!learn);return;}
      if(key!=='copy-link') return;
      event.stopPropagation();
      const status=$('.copy-status',el);
      try {
        await navigator.clipboard.writeText(url.href);
        status.textContent='Link copied.';
        status.classList.add('cyan');
      } catch {
        if(!el.isConnected) return;
        box.focus();box.select();
        status.textContent='The link is selected. Use Copy on your device.';
      }
    };
  };
  draw(false);
}

export function shareCampaign(setup,back) {
  const seed=setup.seed.trim().slice(0,32)||'ASTERION';
  const admiral=ADMIRALS[setup.leader],level=LEVELS[setup.level];
  offerLink({name:seed,detail:`Opens a new campaign setup with ${admiral.name} on ${level.name}. ${SPECIES[setup.species??'terran'].name} settlers. Campaign progress stays private.`,fragment:campaignLink(setup),back});
}
