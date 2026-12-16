import { $, $$, escape as e, tool, button, panel, ask, portrait, pad, prefs, icon, planetArt } from './common.js';
import { shareCampaign } from './share.js';
import { wordmark } from './icons.js';
import { ADMIRALS, LEVELS, SPECIES } from '../campaign/catalog.js';
import { galaxy, pathsFrom } from '../campaign/atlas.js';
import { VOYAGES } from '../campaign/voyages.js';
import './title.css';

function choice(act,name,glyph,hot = false,sub='') {
  return `<button data-act="${act}" class="entry ${hot ? 'highlight' : ''}">${icon(glyph,22)}
    <span>${name}${sub ? `<small>${sub}</small>` : ''}</span>${icon('right',17)}</button>`;
}

function drawDust(canvas) {
  const c = canvas.getContext('2d');
  let last = 0, raf, particles = [], ratio = 1;
  const resize = ()=>{
    const {width,height} = canvas.getBoundingClientRect();
    ratio = Math.min(2,devicePixelRatio || 1);
    canvas.width = Math.round(width*ratio);
    canvas.height = Math.round(height*ratio);
    particles = Array.from({length:Math.round(width*height/7900)},()=>({
      x:Math.random(),y:Math.random(),size:Math.random()**2*1.4+.3,speed:Math.random()*.000003+.00000045,t:Math.random()*6,
    }));
  };
  const frame = t=>{
    raf = requestAnimationFrame(frame);
    if (t-last < 48 || prefs.reduced) return;
    const dt = Math.min(t-last,120);
    last = t;
    c.clearRect(0,0,canvas.width,canvas.height);
    for (const p of particles) {
      p.x = (p.x+p.speed*dt)%1;
      p.y = (p.y+1-.45*p.speed*dt)%1;
      c.fillStyle = p.x < .42 ? '#b2dafa' : '#ffe5bb';
      c.globalAlpha = .36 + Math.sin(t/1750+p.t)*.3;
      const r = p.size*ratio;
      c.beginPath(); c.arc(canvas.width*p.x,canvas.height*p.y,r*.63,0,Math.PI*2); c.fill();
    }
  };
  resize();
  addEventListener('resize',resize);
  raf = requestAnimationFrame(frame);
  return ()=>{ cancelAnimationFrame(raf); removeEventListener('resize',resize); };
}

function newSeed(old='') {
  const key=crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase();
  return key===old?key+'T':key;
}

function firstSites(seed) {
  const chart=galaxy(seed.trim().slice(0,32)||'ASTERION');
  return chart.worlds.slice(1,3).map(w=>{
    const n=pathsFrom(chart,w.id).filter(k=>k!==0 && k!==3).length;
    return `<div class="seed-site">${planetArt(w.type)}<div><b>${e(w.name)}</b>
        <small>${n} outward lane${n===1?'':'s'}</small></div>
        <span>${icon('ore',14)} ${w.ore} ${icon('science',14)} ${w.science}</span></div>`;
  }).join('');
}

export function mountTitle(app) {
  const last = app.campaign;
  const active = last && !last.victory;
  $('#app').innerHTML = `<section class="title">
    <canvas class="dust" aria-hidden="true"></canvas>
    <div class="title-menu">
      <h1>${wordmark}<span class="subtitle"><i></i>Broken Tide<i></i></span></h1>
      <nav aria-label="Main menu">
        ${last ? choice('continue',active ? 'Continue' : 'Campaign results', active ? 'play' : 'crown',true,`${e(ADMIRALS[last.admiral.id].name)} · Turn ${pad(last.turn)}${last.pending ? ' · In battle' : ''}`) : ''}
        ${choice('new','New campaign','campaign',!last)}
        ${choice('skirmish','Fleet battle','battle')}
        ${choice('slots','Saved campaigns<span class="save-alert"> · Unsaved</span>','folder')}
        ${choice('guide','Field guide','book')}
        ${choice('settings','Settings','settings')}
      </nav>
    </div>
    <footer>
      <div class="build">${icon('concord',22)} <span>v${__VERSION__}</span></div>
      <div class="tools">${tool('mute',prefs.muted?'muted':'sound',prefs.muted?'Enable audio':'Mute audio')}${document.fullscreenEnabled ? tool('fullscreen',document.fullscreenElement?'shrink':'full','Toggle fullscreen') : ''}</div>
    </footer>
  </section>`;
  const stop = drawDust($('.dust'));
  const setup = last?.victory
    ? {leader:last.admiral.id,seed:newSeed(last.seed),level:last.level,species:last.factions[0].species??'terran'}
    : {leader:0,seed:'ASTERION',level:'standard',species:'terran'};

  function showSetup() {
    const lead = ADMIRALS[setup.leader];
    panel({
      title:'Choose your admiral',eyebrow:'New campaign · The Concord',size:'medium setup',
      share:{open:()=>shareCampaign(setup,showSetup)},
      body:`<div class="admirals">${ADMIRALS.map((a,id)=>`<button class="admiral" data-act="leader/${id}" aria-pressed="${setup.leader===id}">
        ${portrait(id)}<span class="admiral-name"><b>${a.name}</b><small>${a.title}</small></span>${setup.leader===id ? icon('check',16):''}
        </button>`).join('')}</div>
        <div class="leader-brief"><div class="leader-line"><h4>${lead.tag}</h4>
          <label>Species <select id="species" aria-describedby="species-info">${Object.entries(SPECIES).map(([key,item])=>
            `<option value="${key}" ${setup.species===key?'selected':''}>${item.name}</option>`).join('')}</select></label></div>
          <p class="tiny cyan" id="species-info">${setup.species==='terran'?'':SPECIES[setup.species].effect}</p><p>${lead.description}</p><p class="tiny gold">Personal voyage · ${VOYAGES[setup.leader].title}</p></div>
        <div class="campaign-settings"><div><label for="galaxy-seed" class="row-label">Galaxy seed</label>
          <div class="row"><input type="text" value="${e(setup.seed)}" id="galaxy-seed" maxlength="32" spellcheck="false">${tool('random','dice','Random seed')}</div></div>
          <div><label for="difficulty" class="row-label">Difficulty</label>
          <select id="difficulty">${Object.entries(LEVELS).map(([id,x])=>`<option value="${id}" ${setup.level===id?'selected':''}>${x.name}</option>`).join('')}</select></div></div>
        <p id="difficulty-info">${LEVELS[setup.level].description}</p>
        <div class="preview-title"><span class="row-label">First colony sites</span>${last?button('last-seed','Replay map','undo','small ghost'):''}</div>
        <div class="seed-preview" aria-live="polite">${firstSites(setup.seed)}</div>`,
      foot:`<span class="tiny muted push">29 systems · 40 turns</span>${button('scenarios','Scenarios','book','accent')+button('start','Begin campaign '+icon('arrow'),null,'primary big')}`,
    });
    $('#galaxy-seed').oninput = evt=>{
      setup.seed=evt.target.value;
      $('.seed-preview').innerHTML=firstSites(setup.seed);
    };
    $('#species').onchange=event=>{
      setup.species=event.target.value;
      $('#species-info').textContent=setup.species==='terran'?'':SPECIES[setup.species].effect;
    };
    $('#difficulty').onchange = evt=>{ setup.level = evt.target.value; $('#difficulty-info').textContent = LEVELS[setup.level].description; };
  }

  return {
    destroy:stop,
    fromLink(options) {Object.assign(setup,{species:'terran'},options);showSetup();},
    click(key,arg) {
      switch (key) {
        case 'continue': app.map(); break;
        case 'new': showSetup();break;
        case 'leader': setup.leader = +arg; showSetup(); $(`[data-act="leader/${arg}"]`).focus({preventScroll:true}); break;
        case 'last-seed':
        case 'random': {
          const value = key==='last-seed' ? last.seed : newSeed(setup.seed);
          setup.seed=$('#galaxy-seed').value=value;
          $('.seed-preview').innerHTML=firstSites(setup.seed);
          break;
        }
        case 'start':
          if (last) ask('Begin a new campaign?',`This replaces your campaign on turn ${last.turn}. You can save a copy in a slot or export a file first.`,'confirm-start','Start new', {
            onBack:showSetup,
            foot:button('before-new','Save a copy','folder','ghost push')+button('close-panel','Back')+button('confirm-start','Start new',null,'primary'),
          });
          else app.begin(setup);
          break;
        case 'before-new': app.slots(()=>this.click('start'));break;
        case 'confirm-start': app.begin(setup); break;
      }
    },
    key(event) {
      const entries = $$('.entry');
      const dir = ['ArrowUp','ArrowDown'].indexOf(event.key);
      if (dir >= 0) {
        event.preventDefault();
        const index = entries.indexOf(document.activeElement);
        entries[index < 0 ? 0 : (index+entries.length+dir*2-1)%entries.length].focus();
      }
    }
  };
}
