import './ui/base.css';
import { $, prefs, sound, toast, clearToast, ask, dismiss, inDialog, closePanel, applyPreferences, escape as e, icon } from './ui/common.js';
import { settings, manual } from './ui/manual.js';
import { scenarioById } from './campaign/scenarios.js';
import { briefing, scenarioList } from './ui/scenarios.js';
import { saveLibrary } from './ui/saves.js';
import { mountTitle } from './ui/title.js';
import { createCampaign } from './campaign/state.js';
import { initHelm } from '../work/helm/helm.js';
import { autosave, key as autosaveKey } from '../work/saves/autosave.js';
import { assertCampaign } from '../work/saves/check.js';
import { ADMIRALS } from './campaign/catalog.js';
import { readLink } from './links.js';
import { skirmish } from './battle/scenarios.js';
import { openSkirmish } from './battle/lobby.js';
import { startPatrol } from './battle/patrol-view.js';
import { startDrill } from '../work/drills/drills.js';
import { practiceBattle } from './battle/recording.js';
import { mountDuel } from './battle/duel.js';
import { mountBattle } from './battle/view.js';
import { mountMap } from './galaxy/view.js';

const store=autosave();
function displayWarning(previous) {
  const alert=store.warning;
  document.body.toggleAttribute('data-unsaved',!!alert);
  if(!scenarioGame && alert && alert!==previous) toast(alert,'error');
}
window.addEventListener('storage',event=>{
  if(!game.campaign || (event.key!==autosaveKey && event.key!==null)) return;
  const previous=store.warning;
  store.refresh();
  displayWarning(previous);
});

let screen, incoming, scenarioGame, loading = false, mode = 'title';
const game = {
  campaign:null,
  get keyboard(){return keyboardFocus;},
  practice,
  get warning(){return store.warning;},
  save(expected) {
    if (!game.campaign) return false;
    const previous=store.warning;
    const saved=store.save(game.campaign,expected);
    displayWarning(previous);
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
  slots(back=null) {
    if(scenarioGame) return screen.click('scenario-info');
    saveLibrary({current:game.campaign,store,save:game.save,back,download:exportGame,restore:resumeSaved});
  },
  title:()=>change('title',mountTitle),
  map:()=>ready(()=>change('map',mountMap)),
  battle:(config,finish,exit)=>ready(()=>change('battle',mountBattle,{ config,finish,exit })),
  sortie:(config,exit)=>config.duel ? ready(()=>change('battle',mountDuel,{config,exit})) : config.trial ? ready(()=>trial(config,exit)) :
    config.patrol ? startPatrol(game,exit) : game.battle(config,null,exit),
  skirmish:(previous=null)=>{
    const origin = screen;
    openSkirmish(config=>game.sortie(config,()=>{
      if (origin === screen) return;
      if (origin?.isMap) return game.map();
      return game.title();
    }),null,previous);
  },
};
let loadError;
const cached=store.read();
if(cached) try {game.campaign=assertCampaign(JSON.parse(cached));}
catch(err) {loadError=err instanceof SyntaxError?'Unreadable autosave. Open Saved campaigns to recover a copy.':err.message;}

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

// A separate state, view and undo history travel between chart and battle.
// Returning to the long campaign reuses its original object and camera.
function startScenario(spec) {
  if(!spec) return;
  ready(()=>{
    const returnToMap=scenarioGame?.returnToMap ?? (mode==='map');
    scenarioGame={
      exercise:spec,campaign:spec.source(),returnToMap,
      get keyboard(){return keyboardFocus;},
      save:()=>true,practice,map:game.map,battle:game.battle,
    };
    change('map',mountMap);
  });
}
function leaveScenario(more=false) {
  const returnToMap=scenarioGame?.returnToMap;
  scenarioGame=null;
  if(returnToMap) change('map',mountMap);
  else game.title();
  if(more) scenarioList();
}

function change(name,mount,options) {
  closePanel(false);
  screen?.destroy?.();
  screen = null;
  clearToast();
  mode = name;
  document.body.dataset.screen = name;
  sound.scene(name);
  document.body.toggleAttribute('data-exercise',!!scenarioGame);
  screen = mount(scenarioGame||game,options);
  if(!scenarioGame && game.warning && (mode==='title' || mode==='map') && !inDialog()) toast(game.warning,'error');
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

// A trial always begins with an authentic prefix of a recorded battle.
// Only completion marks persist. The campaign and its undo history stay put.
function trial(options,exit) {
  const round=startDrill(options.trial);
  const play=id=>trial({...options,trial:id},exit);
  const practice={...round,retry:()=>play(options.trial),next:play};
  const leave=async()=>{
    await exit?.();
    game.skirmish(options);
  };
  change('battle',mountBattle,{config:round.config,practice,exit:leave});
}

function resumeSaved(s) {
  ready(()=>{
    game.campaign=s;
    game.save();
    change('map',mountMap);
  });
}

function exportGame(s=game.campaign) {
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
      ask('Load campaign?',`${e(ADMIRALS[incoming.admiral.id].name)} · ${e(incoming.seed)} · Turn ${incoming.turn}. ${game.campaign?'This will replace your current campaign.':''}`,'import-confirm','Load');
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
  if(scenarioGame && ['import','export','import-confirm','slots','skirmish','scenarios'].includes(key)) return;
  switch (key) {
    case 'close-panel': dismiss(); break;
    case 'title': if(scenarioGame) leaveScenario(); else game.title();break;
    case 'scenarios':
      scenarioList($('#panel.setup')?()=>screen.click('new'):$('#panel.guide')?()=>manual():()=>screen.click('menu'));
      break;
    case 'scenario-play': startScenario(scenarioById(arg));break;
    case 'scenario-retry': startScenario(scenarioGame.exercise);break;
    case 'scenario-leave': leaveScenario();break;
    case 'scenario-more': leaveScenario(true);break;
    case 'settings': settings(screen?.backToPause); break;
    case 'guide': manual(arg ? +arg : 0,screen?.backToPause); break;
    case 'fullscreen': fullscreen();break;
    case 'mute':
      prefs.muted = !prefs.muted;
      applyPreferences();
      if (!prefs.muted) { sound.unlock();sound.play('confirm'); }
      break;
    case 'slots': game.slots(mode==='map'?()=>screen.click('menu'):null);break;
    case 'export': exportGame();break;
    case 'import': importGame();break;
    case 'import-confirm':
      if(incoming) {resumeSaved(incoming);incoming=null;}
      break;
    case 'skirmish': game.skirmish();break;
    default: screen?.click?.(key,arg,more,event,el);
  }
});
// A second tap can fall on a costly command that just appeared under the
// same finger. Keep repeated taps within one screen and dialog unaffected.
let keyboardFocus=false, tap, touch=false, blocked=false;
const guarded=new Set(['duel-lock','duel-skip','duel-leave','simulate','withdraw','command-battle','command/retreat','finish-orders','run-confirm','delegate-confirm','end-turn','end-unpaid','start','confirm-start','import-confirm','slot-confirm','scenario-retry','scenario-leave']);
const touchGrace=360, near=24;
function sameContext() { return tap.screen===screen && tap.panel===$('#panel[open]'); }
// Let a player see why an immediate second tap above the same spot would
// be ignored. This also gives assistive controls an explicit disabled state.
function indicateGuard() {
  if(!tap || sameContext()) return;
  const left=touchGrace-(performance.now()-tap.time);
  if(left<=0) return;
  const area=$('#panel[open]') || $('#app');
  for(const node of area.querySelectorAll('button[data-act]:enabled')) {
    if(!guarded.has(node.dataset.act) || node.hasAttribute('aria-disabled')) continue;
    const r=node.getBoundingClientRect();
    if(!r.width || tap.x<r.left-near || tap.x>r.right+near || tap.y<r.top-near || tap.y>r.bottom+near) continue;
    node.dataset.guarded='';
    node.setAttribute('aria-disabled','true');
    setTimeout(()=>{delete node.dataset.guarded;node.removeAttribute('aria-disabled');},left);
  }
}
const overlayChanges=new MutationObserver(indicateGuard);
for(const root of [$('#app'),$('#overlays')]) overlayChanges.observe(root,{childList:true});
document.addEventListener('pointerdown',event=>{
  keyboardFocus=false;
  touch=event.pointerType==='touch';
  blocked=false;
  if(!touch || !tap || performance.now()-tap.time>touchGrace ||
      Math.hypot(event.clientX-tap.x,event.clientY-tap.y)>near || sameContext()) return;
  const act=event.target.closest('[data-act]')?.dataset.act;
  if(!guarded.has(act) &&
      !(mode==='battle' && event.target.tagName==='CANVAS')) return;
  blocked=true;
  event.preventDefault();
  event.stopPropagation();
},true);
document.addEventListener('click',event=>{
  if(!event.detail || !touch) return;
  if(blocked || event.target.closest('[data-guarded]')) {event.preventDefault();event.stopPropagation();return;}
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
  if(mode==='map' && (event.ctrlKey || event.metaKey) && event.key.toLowerCase()==='s') {
    event.preventDefault();if(!event.repeat) game.slots();return;
  }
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
function openSharedStart() {
  if(!location.hash) return;
  const link=readLink(location.hash);
  // A pasted link should never take over an active game. Consume the
  // fragment once so reloading still goes to the title and autosave.
  history.replaceState(history.state,'',location.pathname+location.search);
  if(mode!=='title' || inDialog() || loading) {
    toast('Open the link from the title screen or in a new tab.');
    return;
  }
  if(!link) {toast('This starting link is incomplete or unrecognized.','error');return;}
  if(link.exercise) briefing(scenarioById(link.exercise));
  else if(link.campaign) screen.fromLink(link.campaign);
  else if(link.lesson) game.battle({...skirmish(),lesson:true,scenario:'first'},null,game.title);
  else game.skirmish(link);
}

applyPreferences();
game.title();
window.addEventListener('hashchange',openSharedStart);
openSharedStart();
if (loadError) toast(loadError,'error');
initHelm().catch(()=>{});
