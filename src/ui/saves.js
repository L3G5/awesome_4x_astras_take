import { $, button, tool, panel, pad, portrait, toast, escape as e } from './common.js';
import { ADMIRALS, LEVELS } from '../campaign/catalog.js';
import { assertCampaign } from '../../work/saves/check.js';
import { readSlots, updateSlot } from '../../work/saves/slots.js';
import './saves.css';

const summary=s=>e(ADMIRALS[s.admiral.id].name)+' · Turn '+pad(s.turn)+' · '+LEVELS[s.level].name;
function status(s) {
  if(s.victory) return (s.victory.winner===0?'Victory':'Campaign over')+' · '+e(s.victory.reason);
  if(s.pending || s.report) return (s.pending?'Battle at ':'Report from ')+e(s.worlds[(s.pending||s.report).world].name);
  const worlds=s.worlds.filter(w=>w.owner===0).length;
  const ships=s.fleets.reduce((n,f)=>n+(f.owner===0?f.ships.length:0),0);
  return `${worlds} ${worlds===1?'colony':'colonies'} · ${ships} ${ships===1?'ship':'ships'}`;
}
function snapshot(s,label='') {
  return `<div class="snapshot">${portrait(s.admiral.id)}
    <div><h4>${e(label || s.seed)}</h4><p>${summary(s)}</p><small>${label && label!==s.seed?e(s.seed)+' · ':''}${status(s)}</small></div>
  </div>`;
}
function attach(el,click) {
  el.onclick=event=>{
    const action=event.target.closest('[data-act^="slot-"]')?.dataset.act;
    if(!action) return;
    event.stopPropagation();
    const [key,arg]=action.split('/');
    click(key,Number(arg));
  };
}

export function saveLibrary({current,store,save,restore,download,back=null}) {
  function active() {
    if(!current) return '';
    const notice=store.warning?`<p class="gold">${e(store.warning)}</p>
      ${button('slot-resume',store.conflict?'Review autosave':'Retry autosave','reset','small')}`:'';
    return `${notice}<div class="slot-autosave">
    <div class="row-label">${store.warning?'This turn':'Autosave'}</div>${snapshot(current)}
    ${tool('export','download','Export current campaign')}
  </div>`;
  }
  const footer=button('import','Load file','folder','ghost push')+button('close-panel','Back','back');
  const show=(body,notice)=>panel({title:'Saved campaigns',eyebrow:notice||'On this device',body,foot:footer,size:'medium save-library',onBack:back});

  function row(slot,index) {
    const id='slot-'+index;
    const write=current?button('slot-save/'+index,slot?'Replace':'Save here',slot?null:'plus','small '+(slot?'':'accent')):'';
    const load=slot?.campaign?button('slot-load/'+index,'Load','play','small accent'):'';
    const discard=slot?tool('slot-remove/'+index,'trash','Delete slot '+(index+1),'small'):'';
    const content=slot?.campaign?snapshot(slot.campaign,slot.label):
      `<p id="${id}">${slot?'Unreadable save':'Empty slot'}</p>`;
    return `<section class="slot" data-slot="${index}" aria-label="Slot ${index+1}">
      <b class="slot-number">${pad(index+1)}</b>
      ${content}
      <div class="slot-actions">${discard}${write}${load}</div>
    </section>`;
  }

  async function list(message='',error=false) {
    const initial=show('<p role="status">Reading slots…</p>');
    let slots;
    try {slots=await readSlots();}
    catch {
      if(initial.isConnected) attach(show(active()+'<p class="gold">Local slots are unavailable. You can still load a file or export your current campaign.</p>'),review);
      return;
    }
    if(!initial.isConnected) return;
    const el=show(`${active()}<div class="slot-list">${slots.map(row).join('')}</div>
      <p class="slot-note">${current?'Save here copies the current turn. Later autosaves leave these slots untouched.':'Start a campaign or load a file to save a turn here.'} Clearing this site’s data removes local saves.</p>`,message && !error?e(message):'');
    if(message && error) toast(message,'error');
    attach(el,(key,index)=>key==='slot-resume'?review():confirm(key,index,slots[index]));
  }

  function review() {
    const previous=store.read();
    if(!store.conflict) {list(save()?'Autosave restored.':'');return;}
    let other;
    try {other=assertCampaign(JSON.parse(previous));} catch { /* Missing or unreadable autosave. */ }
    const el=panel({title:'Resume autosaving here?',eyebrow:'Another tab changed this save',size:'compact slot-confirm',onBack:()=>list(),
      body:`<div class="stack">
        ${other?'<p>Replace this autosave</p>'+snapshot(other):'<p>No readable autosave remains.</p>'}
        <p>Use this tab’s current turn instead</p>${snapshot(current)}
        <p>Your named slots stay intact.</p></div>`,
      foot:(other?tool('slot-export','download','Export other autosave','push'):'')+
        button('close-panel','Cancel',null,'ghost')+button('slot-confirm','Resume',null,'primary')});
    attach(el,key=>{
      if(key==='slot-export') {download(other);return;}
      if(key==='slot-confirm') list(save(previous)?'Autosave restored.':'');
    });
  }

  function confirm(action,index,slot) {
    const writing=action==='slot-save',loading=action==='slot-load';
    const title=writing?(slot?'Replace slot?':'Save this turn'):loading?'Load campaign?':'Delete slot?';
    const label=slot?.label || 'Slot '+(index+1);
    const name=slot?.label || current?.seed;
    const target=slot?.campaign?snapshot(slot.campaign,slot.label):'';
    const input=`<label for="slot-name" class="row-label">Slot name</label>
      <input type="text" id="slot-name" autocomplete="off" maxlength="40" spellcheck="false" value="${e(name)}">`;
    const details=writing?`${slot?'<p>Replace '+e(label)+' with the current campaign?</p>':''}${snapshot(current)}${input}`:
      loading?`${target}<p>${current?'This replaces your current campaign on turn '+current.turn+'. ':''}The saved slot stays intact.</p>`:
        `${target}<p>Remove ${e(label)} from this device? Your current campaign stays intact.</p>`;
    const yes=writing?(slot?'Replace':'Save'):loading?'Load':'Delete';
    const el=panel({title,eyebrow:'Slot '+pad(index+1),body:`<div class="stack">${details}</div>`,size:'compact slot-confirm',onBack:()=>list(),
      foot:(slot?.campaign?tool('slot-export','download','Export slot','push'):'')+
        button('close-panel','Cancel',null,'ghost')+button('slot-confirm',yes,null,writing && !slot || loading?'primary':'danger')});
    const field=$('#slot-name',el);
    if(field) field.onkeydown=event=>{
      if(event.key==='Enter' && !event.repeat && !event.isComposing) {event.preventDefault();$('[data-act="slot-confirm"]',el).click();}
    };
    attach(el,async key=>{
      if(key==='slot-export') {download(slot.campaign);return;}
      if(key!=='slot-confirm') return;
      if(loading) {restore(slot.campaign);return;}
      const submit=$('[data-act="slot-confirm"]',el);
      if(submit.disabled) return;
      submit.disabled=true;
      const replacement=writing?{label:field.value.trim() || current.seed,campaign:current}:null;
      try {
        await updateSlot(index,slot,replacement);
        if(el.isConnected) list(writing?'Turn '+current.turn+' saved.':'Slot deleted.');
      } catch(err) {
        if(el.isConnected) list(err.message,true);
      }
    });
  }
  list();
}
