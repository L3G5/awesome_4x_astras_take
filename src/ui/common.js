import { sound } from '../../work/audio/audio.js';
import { icon } from './icons.js';
export { icon, sound };
export const $ = (sel,root = document) => root.querySelector(sel);
export const $$ = (sel,root = document) => Array.from(root.querySelectorAll(sel));
export const escape = text => String(text ?? '').replace(/[&<>"']/g,ch=>({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
})[ch]);
export const pad = n=>String(n).padStart(2,'0');
export const timeText = sec=>`${pad(Math.floor(sec/60))}:${pad(Math.floor(sec%60))}`;
export const signed = n=>n > 0 ? '+' + n : String(n);
export const clamp = (x,min,max)=>Math.max(min,Math.min(x,max));
export const button = (act,label,glyph,cls = '',attr = '') => `<button type="button" data-act="${act}" class="btn ${cls}" ${attr}>${glyph ? icon(glyph) : ''}${label}</button>`;
export const tool = (act,glyph,label,cls = '',attr = '')=>button(act,'',glyph,'tool '+cls,`aria-label="${escape(label)}" title="${escape(label)}" ${attr}`);
export const disabled = reason => reason ? `disabled title="${escape(reason)}"` : '';
export const hint = (key,label='')=>`<kbd title="${escape(label)}">${escape(key)}</kbd>`;
export const bar = (value,max,color='var(--cyan)',label='')=>`<span class="bar" title="${escape(label)}"><i style="width:${clamp(value/max*100,0,100)}%;background:${color}"></i></span>`;
export const portrait = (i,cls='')=>`<span aria-hidden="true" class="portrait ${cls}" style="background-position:${i%3*50}% ${Math.floor(i/3)*100}%"></span>`;
export const shipArt = (type,cls='')=>`<span aria-hidden="true" class="ship-art ship-${type} ${cls}"></span>`;
export const planetArt = (i,cls='')=>`<span aria-hidden="true" class="planet-art ${cls}" style="background-position:${i%3*50}% ${Math.floor(i/3)*100}%"></span>`;
export const label = (name,aside='')=>`<div class="row-label"><span>${name}</span>${aside ? `<span>${aside}</span>` : ''}</div>`;
export const price = (credit,ore)=>`<span class="price">${icon('credits',15)}${credit} ${icon('ore',15)}${ore}</span>`;
export const statusIcon = (glyph,text,cls='')=>`<span class="tag ${cls}">${icon(glyph,15)}${text}</span>`;

let toastTimer;
export function toast(message, kind = 'info') {
  const el = $('#toast');
  el.innerHTML = icon(kind === 'error' ? 'alert' : kind === 'info' ? 'info' : 'check',17) + escape(message);
  el.className = 'visible ' + kind;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>{ el.className = ''; },kind === 'error' ? 5000 : 3000);
}
export function clearToast() { clearTimeout(toastTimer); $('#toast').className=''; }

export const inDialog = ()=>!!$('#panel[open]');
let restoreFocus, back;
export function closePanel(restore = true) {
  const el = $('#panel');
  if (!el) return;
  document.body.append($('#toast'));
  el.close();
  el.remove();
  if (restore && restoreFocus?.isConnected) restoreFocus.focus({preventScroll:true});
  back = null;
}
export function dismiss() {
  if (!inDialog()) return false;
  if (back === false) return true;
  if (typeof back === 'function') back();
  else closePanel();
  sound.play('close');
  return true;
}
export function panel({ title,eyebrow,body,foot = '',size = '',onBack = null,focus = null,share = null }) {
  clearToast();
  const replacing = inDialog();
  if (!replacing) restoreFocus = document.activeElement;
  else closePanel(false);
  back = onBack;
  const el = document.createElement('dialog');
  el.id = 'panel';
  el.className = size;
  el.setAttribute('aria-labelledby','panel-title');
  el.innerHTML = `<div class="panel-frame">
      <header class="panel-head"><div>${eyebrow ? `<div class="eyebrow">${eyebrow}</div>` : ''}<h2 id="panel-title"${focus==='#panel-title'?' tabindex="-1"':''}>${title}</h2></div>
      ${back === false ? '' : tool('close-panel','close','Close')}
        ${share?button('share','<span>Share</span>','link','share-btn small ghost','title="Share starting setup" aria-label="Share starting setup"'+(share.disabled?' disabled':'')):''}</header>
      <div class="panel-content">${body}</div>
      ${foot ? `<footer class="panel-foot">${foot}</footer>` : ''}
    </div>`;
  if(share) $('[data-act="share"]',el).onclick=event=>{event.stopPropagation();share.open();};
  el.addEventListener('cancel',e=>{ e.preventDefault(); dismiss(); });
  el.addEventListener('click',e=>{
    if (e.target !== el) return;
    const r = el.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dismiss();
  });
  $('#overlays').append(el);
  el.append($('#toast'));
  el.showModal();
  if (focus) $(focus,el)?.focus({preventScroll:true});
  if (!replacing) sound.play('open');
  return el;
}
export function ask(title,body,action,yes,options = {}) {
  panel({ title,body:`<p class="lead">${body}</p>`,size:'compact',foot:
    button('close-panel','Cancel',null,'ghost') + button(action,yes,options.icon,options.danger ? 'danger' : 'primary'),...options });
}
export function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem('tide.'+key)) ?? fallback; } catch { return fallback; }
}
export function write(key,value) {
  try { localStorage.setItem('tide.'+key,JSON.stringify(value)); return true; } catch { return false; }
}
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
const previous = read('preferences',{});
export const prefs = {
  music:.42, effects:.65, muted:false, reduced:false,
  autoMinor:false, autoPause:true, shake:true, ...previous,
  resolution:['smooth','high'].includes(previous.resolution) ? previous.resolution : 'auto',
  motion:['system','reduce','full'].includes(previous.motion)?previous.motion:previous.reduced?'reduce':'system',
};
systemMotion.addEventListener('change',()=>{ if (prefs.motion==='system') applyPreferences(); });
export function applyPreferences() {
  prefs.reduced=prefs.motion==='system'?systemMotion.matches:prefs.motion==='reduce';
  document.documentElement.classList.toggle('reduce',prefs.reduced);
  sound.volume(prefs.muted ? 0 : prefs.music,prefs.muted ? 0 : prefs.effects);
  for (const el of $$('[data-act="mute"]')) {
    el.innerHTML = icon(prefs.muted ? 'muted' : 'sound');
    el.title = prefs.muted ? 'Enable audio' : 'Mute audio';
    el.setAttribute('aria-label',el.title);
  }
  write('preferences',prefs);
}
export function vignette(index,sheet='voyages',caption='') {
  return `<figure class="vignette ${sheet}" style="--tile-x:${index%2*100}%;--tile-y:${Math.floor(index/2)*50}%">
    ${caption?`<figcaption>${caption}</figcaption>`:''}</figure>`;
}
