import { $, panel, button, tool, timeText, escape as e, icon, sound, toast } from '../ui/common.js';
import { Board } from './board.js';
import { playback } from './recording.js';
import { HZ, initHelm, HELM_VERSION } from '../../work/helm/helm.js';
import { sideName } from './scenarios.js';
import { SHIPS } from '../campaign/catalog.js';
import './watch.css';

const verbs={hold:'Hold position',move:'Move',attackMove:'Advance',focus:'Focus',escort:'Escort',regroup:'Regroup',retreat:'Withdraw',auto:'Auto',ability:'Use ability',deploy:'Form up',delegate:'Captains take command'};
const color=side=>side?'red':'cyan';
const timeAt=tick=>timeText(Math.floor(tick/HZ));
const jumpLabel=moment=>timeAt(moment.tick)+' · '+moment.label;

function keyMoments(player,result) {
  const moments=[];
  let first=false;
  for(let t=0;t<player.ticks;t+=HZ) {
    for(const action of player.seek(t+HZ)) {
      const {type,side,source,target,time}=action;
      const moment={tick:Math.round(time*HZ),side};
      if (type==='destroy') {
        const ship=player.sim.ships[target];
        moment.label=ship.name+' lost';moment.side=ship.side;
      } else if (type==='escape') moment.label=player.sim.ships[source].name+' withdrew';
      else if (type==='capture') moment.label=sideName(result,side)+' took relay '+String.fromCharCode(65+target);
      else if (!first && type==='hit') {first=true;moment.label='First contact';}
      else continue;
      moments.push(moment);
    }
  }
  const same=player.sim.winner===result.winner && player.sim.reason===result.reason &&
    player.sim.ships.every((u,i)=>{
      const r=result.ships[i];
      return (r.stranded || Math.max(0,Math.ceil(u.hp))===r.hp) && r.kills===u.kills;
    });
  if (!same) throw new Error('The flight record uses a different simulation.');
  player.seek(0);
  return moments;
}

export async function watchBattle(result,back,onPractice,restored=null) {
  // Returning from practice has no report dialog. That path already used
  // the archived simulator to run the rehearsal and has it in memory.
  if(restored===null && result.replay?.version!==HELM_VERSION) {
    const report=$('#panel[open]');
    const watch=report?.querySelector('[data-act="view-replay"]');
    if(watch) watch.disabled=true;
    try {
      await initHelm(undefined,result.replay?.version);
    } catch {
      if(report?.isConnected) toast('Could not load the archived simulator. The report is intact. Try again when connected.','error');
      return;
    } finally {
      if(watch) watch.disabled=false;
    }
    if(!report?.isConnected) return;
  }
  let player,moments;
  try {
    player=playback(result);
    moments=keyMoments(player,result);
  } catch {
    toast('This recording uses different battle rules. The saved report is intact.','error');
    return;
  }
  const {ticks}=player;
  const times=[.5,1,2,4];
  let speed=1,playing=restored===null,frame,last=0,elapsed=0,selected=new Set(),next=0,board;
  const stop=()=>{
    cancelAnimationFrame(frame);
    board?.destroy();
    document.removeEventListener('visibilitychange',visibility);
  };
  const leave=()=>{stop();back();};
  const practice=()=>{
    if(!onPractice) return;
    const tick=player.tick;
    stop();
    onPractice(result,tick===ticks?0:tick,()=>watchBattle(result,back,onPractice,tick));
  };
  const el=panel({title:e(result.name),eyebrow:'Battle replay',size:'watch',onBack:leave,
    body:`<div class="watch-score">
      <span class="cyan">${sideName(result,0)} <b id="left-total"></b></span>
      <b class="tiny">${player.config.goal?'RELAY POINTS':'SHIPS'}</b>
      <span class="red"><b id="right-total"></b> ${sideName(result,1)}</span>
    </div>
    <div class="theatre"><canvas id="replay-board" aria-label="Recorded battle. Select a ship to inspect its status."></canvas>
      <div id="moment"></div>
      <div id="watch-tools">${tool('watch-fit','full','Fit battlefield')+tool('watch-zoom','plus','Zoom in')+tool('watch-out','minus','Zoom out')}</div>
    </div>
    <div class="transport">
      <div class="spread watch-info"><span id="inspection"></span>
        ${onPractice?button('watch-practice','Practice here','battle','accent small','title="Try new orders at this moment. Your original result is safe."'):''}
        <time></time></div>
      <div class="watch-track">
        <div>${moments.map(m=>`<i class="${color(m.side)}" style="left:${m.tick/ticks*100}%"></i>`).join('')}</div>
        <input type="range" id="scrubber" min="0" max="${ticks}" value="0" aria-label="Battle replay time">
      </div>
      <div class="row">
        ${button('watch-toggle','Pause','pause','primary')}
        ${tool('watch-start','reset','Back to start')}
        ${tool('watch-next','next','Jump to next event')}
        <select id="highlights" aria-label="Jump to event">
          <option value="">Highlights</option>
          ${moments.map((m,i)=>`<option value="${i}">${e(jumpLabel(m))}</option>`).join('')}
          <option value="end">Final positions</option>
        </select>
        <select id="watch-speed" aria-label="Replay speed">${times.map(s=>`<option value="${s}" ${s===1?'selected':''}>${s}×</option>`).join('')}</select>
        ${button('watch-report','Report','back','ghost')}
      </div>
    </div>` });
  const $in=selector=>$(selector,el);
  const select=ids=>{selected=new Set(ids.slice(0,1));};
  board=new Board($in('#replay-board'),player.sim,player.config,{
    select,tap:u=>select([u.id]),ground:()=>select([]),aim:()=>'',selected:id=>selected.has(id),
  });
  const slider=$in('#scrubber');
  const toggleBtn=$in('[data-act="watch-toggle"]');
  const takeover=$in('[data-act="watch-practice"]');
  const put=(selector,value)=>{
    const node=$in(selector);
    if(node.textContent!==String(value))node.textContent=value;
  };
  function display() {
    const sim=player.sim;
    for(let side=0;side<2;side++) put(side?'#right-total':'#left-total',
      sim.goal?Math.floor(sim.score[side]):sim.ships.filter(u=>u.side===side&&u.alive).length);
    const ship=sim.ships[[...selected][0]],order=player.lastOrder;
    const caption=ship?`${ship.name} · ${SHIPS[ship.type].name} · ${ship.escaped?'Escaped':ship.alive?Math.ceil(ship.hp)+' hull · '+Math.ceil(ship.shield)+' shield':'Lost'}`
      : order ? `${timeAt(order.tick)} · ${verbs[order.command]}${order.ids.length?' · '+(order.ids.length===1?sim.ships[order.ids[0]].name:order.ids.length+' ships'):''}`
      : 'Automatic orders';
    put('#inspection',caption);
    put('time',timeAt(player.tick)+' / '+timeAt(ticks));
    next=moments.findIndex(m=>m.tick>player.tick);
    const recent=moments[(next===-1?moments.length:next)-1];
    const message=player.tick===ticks?'Replay complete':recent && player.tick-recent.tick<2.3*HZ ? recent.label:'';
    put('#moment',message);
    $in('#moment').className=recent && player.tick!==ticks?color(recent.side):'gold';
    $in('[data-act="watch-next"]').disabled=player.tick===ticks;
    if(takeover) {
      const text=player.tick===ticks?'Practice from start':'Practice here';
      if(takeover.dataset.label!==text) {
        takeover.dataset.label=text;
        takeover.innerHTML=icon('battle',16)+text;
      }
    }
    const verb=playing?'Pause':player.tick===ticks?'Restart':'Play';
    if(toggleBtn.dataset.verb!==verb) {
      toggleBtn.innerHTML=icon(playing?'pause':'play',16)+'<span>'+verb+'</span>';
      toggleBtn.dataset.verb=verb;
      toggleBtn.setAttribute('aria-label',verb+' replay');
    }
    slider.value=player.tick;
    slider.setAttribute('aria-valuetext',timeAt(player.tick));
  }
  function seek(t) {
    elapsed=Math.max(0,Math.min(ticks,t));
    player.seek(elapsed);
    board.sim=player.sim;board.hover=null;
    board.dirty=true;board.shake=0;
    board.fx=[];board.trails=board.sim.ships.map(()=>[]);
    if(player.tick===ticks) playing=false;
    display();
  }
  function toggle(){
    if(player.tick===ticks) seek(0);
    playing=!playing;board.dirty=true;
    display();
  }
  function visibility() {
    if (document.hidden) { playing=false;board.dirty=true; }
    last=0;display();
  }
  function play(now) {
    if(!el.isConnected)return;
    const draw=playing || board.dirty || board.shake>.1;
    if(playing && last) {
      elapsed=Math.min(ticks,elapsed+Math.min(100,now-last)*speed*HZ/1000);
      if(Math.floor(elapsed)>player.tick) {
        const events=player.seek(elapsed);
        board.update(events);
        for(const evt of events) if(evt.type!=='escape') sound.play(evt.type,{level:.65});
      }
      if (player.tick>=ticks)playing=false;
    }
    last=now;
    if(draw) {
      display();
      board.render(now,selected,'',playing);
    }
    frame=requestAnimationFrame(play);
  }
  slider.oninput=()=>{playing=false;seek(+slider.value);};
  $in('#watch-speed').onchange=event=>{speed=+event.target.value;};
  $in('#highlights').onchange=event=>{
    if(!event.target.value)return;
    playing=false;
    seek(event.target.value==='end'?ticks:moments[+event.target.value].tick);
    event.target.value='';
  };
  el.onkeydown=evt=>{
    if(evt.target.matches('select')) return;
    if(evt.key===' ' && !evt.target.closest('button:focus-visible')) {evt.preventDefault();toggle();}
    if(!evt.target.matches('input') && ['ArrowLeft','ArrowRight'].includes(evt.key)) {
      evt.preventDefault();seek(player.tick+(evt.key==='ArrowLeft'?-1:1)*5*HZ);
    }
  };
  el.onclick=event=>{
    const key=event.target.closest('button')?.dataset.act;
    if (!key?.startsWith('watch-')) return;
    event.stopPropagation();
    switch(key) {
      case 'watch-fit':board.home();break;
      case 'watch-zoom':board.magnify(1.3);break;
      case 'watch-out':board.magnify(1/1.3);break;
      case 'watch-report':leave();break;
      case 'watch-practice':practice();break;
      case 'watch-start':seek(0);break;
      case 'watch-next':playing=false;seek(next<0?ticks:moments[next].tick);break;
      case 'watch-toggle':toggle();break;
    }
  };
  document.addEventListener('visibilitychange',visibility);
  if(restored!==null) seek(restored);
  display();
  frame=requestAnimationFrame(play);
}
