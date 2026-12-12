import './ui/base.css';
import { $, prefs, sound, toast, clearToast, ask, dismiss, inDialog, closePanel, read, write, applyPreferences, escape as e, icon } from './ui/common.js';
import { settings, manual } from './ui/manual.js';
import { mountTitle } from './ui/title.js';
import { createCampaign } from './campaign/state.js';
import { initHelm } from '../work/helm/helm.js';
import { assertCampaign } from '../work/saves/check.js';
import { ADMIRALS } from './campaign/catalog.js';
import { openSkirmish } from './battle/lobby.js';
import { startPatrol } from './battle/patrol-view.js';
import { practiceBattle } from './battle/recording.js';
import { mountBattle } from './battle/view.js';
import { mountMap } from './galaxy/view.js';

let screen, incoming, loading = false, mode = 'title';
const game = {
  campaign:null,
  get keyboard(){return keyboardFocus;},
  get touch(){return touch;},
  practice,
  save() {
    if (!game.campaign) return false;
    const saved = write('campaign',game.campaign);
    if (!saved) toast('Autosave unavailable. Export your campaign from the menu.','error');
    return saved;
  },
  async begin(options) {
    const state = createCampaign(options);
    await ready(()=>{
      game.campaign = state;
      game.save();
      change('map',mountMap);
    });
  },
  title:()=>change('title',mountTitle),
  map:()=>ready(()=>change('map',mountMap)),
  battle:(config,finish,exit)=>ready(()=>change('battle',mountBattle,{ config,finish,exit })),
  sortie:(config,exit)=>config.patrol ? startPatrol(game,exit) : game.battle(config,null,exit),
  skirmish:()=>{
    const origin = screen;
    openSkirmish(config=>game.sortie(config,()=>{
      if (origin === screen) return;
      if (origin?.isMap) game.map();
      else game.title();
    }));
  },
};
const cached = read('campaign',null);
let loadError;
if (cached) try { game.campaign = assertCampaign(cached); }
catch (err) { loadError = err.message; }

async function ready(start) {
  if (loading) return;
  loading = true;
  try { await initHelm(); }
  catch (error) {
    console.error(error);
    toast('Could not load the flight simulator. Check your connection and try again.','error');
    return;
  } finally { loading = false; }
  start();
}

function change(name,mount,options) {
  closePanel(false);
  screen?.destroy?.();
  screen = null;
  clearToast();
  mode = name;
  document.body.dataset.screen = name;
  sound.scene(name);
  screen = mount(game,options);
}

// Rehearsals are a temporary screen. Keep the exact campaign, undo stack,
// original match or patrol under it and never run their finish callbacks.
function practice(result,tick,returnToReplay) {
  const root=$('#app');
  const prior={screen,mode,scene:sound.current,nodes:[...root.childNodes]};
  function leave() {
    closePanel(false);clearToast();
    screen?.destroy?.();
    root.replaceChildren(...prior.nodes);
    screen=prior.screen;
    document.body.dataset.screen=mode=prior.mode;
    sound.scene(prior.scene);
    returnToReplay();
  }
  function retry() {
    const round=practiceBattle(result,tick);
    closePanel(false);clearToast();
    if(screen!==prior.screen) screen?.destroy?.();
    document.body.dataset.screen=mode='battle';
    sound.scene('battle');
    const practice={original:result,tick,sim:round.sim,retry};
    screen=mountBattle(game,{config:round.config,practice,exit:leave});
  }
  retry();
}

function exportGame() {
  const s = game.campaign;
  if (!s) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(s)],{type:'application/json'}));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Asterion-turn-'+s.turn+'.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
}

function importGame() {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = '.json,application/json';
  input.onchange = async ()=>{
    const file = input.files?.[0]; if (!file) return;
    try {
      if (file.size > 3_000_000) throw new Error('This file exceeds 3 MB.');
      incoming = assertCampaign(JSON.parse(await file.text()));
      ask('Load campaign?',`${e(ADMIRALS[incoming.admiral.id].name)} · ${e(incoming.seed)} · Turn ${incoming.turn}. ${game.campaign?'This will replace your current autosave.':''}`,'import-confirm','Load');
    } catch (err) { toast(err instanceof SyntaxError ? 'Choose a valid Broken Tide JSON save.' : err.message,'error'); }
  };
  input.click();
}

async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { toast('Fullscreen is unavailable in this browser.','error'); }
}
document.addEventListener('fullscreenchange',()=>{
  const el = $('[data-act="fullscreen"]');
  if (el) el.innerHTML = icon(document.fullscreenElement ? 'shrink' : 'full');
});
for (const type of ['pointerdown','keydown','click']) window.addEventListener(type,()=>sound.unlock(),{capture:true});
document.addEventListener('click',event=>{
  const el = event.target.closest('button[data-act]');
  if (!el || el.disabled) return;
  const [key,arg,more] = el.dataset.act.split('/');
  if (key !== 'mute') sound.play('click');
  switch (key) {
    case 'close-panel': dismiss(); break;
    case 'title': game.title(); break;
    case 'settings': settings(screen?.backToPause); break;
    case 'guide': manual(arg ? +arg : 0,screen?.backToPause); break;
    case 'fullscreen': fullscreen();break;
    case 'mute':
      prefs.muted = !prefs.muted;
      applyPreferences();
      if (!prefs.muted) { sound.unlock();sound.play('confirm'); }
      break;
    case 'export': exportGame();break;
    case 'import': importGame();break;
    case 'import-confirm':
      if (incoming) ready(()=>{
        game.campaign = incoming; incoming = null; game.save();change('map',mountMap);
      });
      break;
    case 'skirmish': game.skirmish();break;
    default: screen?.click?.(key,arg,more,event,el);
  }
});
// A second tap can fall on a costly command that just appeared under the
// same finger. Keep repeated taps within one screen and dialog unaffected.
let keyboardFocus=false, tap, touch=false, blocked=false;
document.addEventListener('pointerdown',event=>{
  keyboardFocus=false;
  touch=event.pointerType==='touch';
  blocked=false;
  if(!touch || !tap || performance.now()-tap.time>360 ||
      Math.hypot(event.clientX-tap.x,event.clientY-tap.y)>24 ||
      (tap.screen===screen && tap.panel===$('#panel[open]'))) return;
  const act=event.target.closest('[data-act]')?.dataset.act;
  if(!['simulate','withdraw','command-battle','command/retreat','end-turn','end-unpaid','start','import-confirm'].includes(act) &&
      !(mode==='battle' && event.target.tagName==='CANVAS')) return;
  blocked=true;
  event.preventDefault();
  event.stopPropagation();
},true);
document.addEventListener('click',event=>{
  if(!event.detail || !touch) return;
  if(blocked) {event.preventDefault();event.stopPropagation();return;}
  if(event.target.closest('button')) tap={x:event.clientX,y:event.clientY,time:performance.now(),screen,panel:$('#panel[open]')};
},true);
document.addEventListener('keydown',event=>{
  if(event.key==='Enter' && event.repeat && (event.target.closest('button') || inDialog())) {
    event.preventDefault();event.stopPropagation();
  }
},true);
document.addEventListener('keydown',event=>{
  if (event.key === 'Tab' || event.key==='Enter') keyboardFocus = true;
  if (inDialog() || event.altKey || event.target.matches('input,textarea,select')) return;
  if (event.key === '?' && mode !== 'battle') { manual();return; }
  if(mode==='map' && (event.ctrlKey || event.metaKey) && event.key==='Enter') {
    event.preventDefault();if(!event.repeat) screen.click('end-turn');return;
  }
  if (event.target.closest('button') && (event.key === 'Enter' || (event.key === ' ' && keyboardFocus && mode !== 'battle'))) return;
  // Native Escape cancels a modal on this same keystroke if we open it below.
  if (event.key === 'Escape') event.preventDefault();
  screen?.key?.(event);
});
document.addEventListener('pointerover',event=>{
  const el = event.target.closest('.entry, .admiral');
  if (event.pointerType === 'mouse' && el && !el.contains(event.relatedTarget)) sound.play('hover');
});
applyPreferences();
game.title();
if (loadError) toast(loadError,'error');
initHelm().catch(()=>{});
