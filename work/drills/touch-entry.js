// Test entry only. Mount the existing Practice battle with its existing
// buttons and alerts. The test can inspect the outcome but cannot command
// any ships through the observer.
import '../../src/ui/base.css';
import { applyPreferences } from '../../src/ui/common.js';
import { mountBattle } from '../../src/battle/view.js';
import { describeBattle } from '../../src/campaign/conflict.js';
import { initHelm, HZ } from '../helm/helm.js';
import { startDrill, gradeDrill } from './drills.js';

await initHelm();
applyPreferences();
const id=location.hash.slice(1);
const {config,sim,original,tick}=startDrill(id);
const screen=mountBattle({},{config,practice:{sim,original,tick}});
document.addEventListener('click',event=>{
  const el=event.target.closest('button[data-act]');
  if(!el || el.disabled)return;
  const [key,arg,more]=el.dataset.act.split('/');
  screen.click(key,arg,more,event,el);
});
window.drillCheck=()=>({
  tick:Math.round(sim.time*HZ),
  alert:!document.querySelector('#hull-alarm')?.hidden,
  grade:sim.reason?gradeDrill(id,describeBattle(config,sim)):null,
});
