import { $, panel, button, icon, timeText, escape as e, shipArt, label, statusIcon } from '../ui/common.js';
import { sideName } from './scenarios.js';
import { debrief } from '../campaign/dispatches.js';
import { captureText } from '../campaign/conflict.js';
import { playableTape } from './recording.js';
import { watchBattle } from './watch.js';
import { postName } from '../campaign/voyages.js';
import { SHIPS, FACTIONS } from '../campaign/catalog.js';

const reasons = { elimination:'Fleet eliminated',withdrawal:'Withdrawal',control:'Relay control',timeout:'Time limit' };
export function battleReport(result,options = {}) {
  const { campaign=null, archived=false, onBack=null }=options;
  const ours = result.ships.filter(u=>!u.side && (!campaign || (!u.owner && u.fleet)));
  const lost = group=>group.filter(u=>u.hp <= 0).length;
  const win = result.winner === 0;
  const table = side=>{
    const ships = result.ships.filter(u=>u.side === side);
    return `<div class="outcome-side">
      ${label(`<b class="${side ? 'red' : 'cyan'}">${sideName(result,side)}</b>`,`${lost(ships)} lost / ${ships.length}`)}
      ${ships.map(u=>`<div class="outcome-ship ${u.hp <= 0 ? 'lost':''}">
          ${shipArt(u.type)}
          <div class="grow"><h4>${e(u.name)}${u.post ? `<span class="gold"> · ${postName(u.post)}</span>` : ''}</h4><small>${u.owner !== (side ? result.enemy : 0) ? FACTIONS[u.owner].short+' · ' : ''}${SHIPS[u.type].name} · ${u.damage} damage · ${u.kills} ${u.kills===1?'kill':'kills'}</small></div>
          <span class="tiny ${u.hp <= 0 ? 'red' : u.hp < u.before ? 'gold':'cyan'}">${u.stranded ? 'Stranded' : u.escaped ? 'Escaped' : u.hp <= 0 ? 'Lost' : u.hp+' / '+u.maxHp}</span>
        </div>`).join('')}
      </div>`;
  };
  const falls = campaign && result.falls?.length ? result.falls.map(f=>`${f.count} fell back to ${e(campaign.worlds[f.id].name)}.`).join(' ') : '';
  const notice=campaign && !archived ? debrief(campaign):null;
  const detail = [
    notice?.unread && notice.minor.length && !result.unattended ? 'Earlier this turn · '+e(notice.minor.map(r=>r.name+(r.captured?' lost':' defended')).join(', '))+'.':'',
    result.captured ? captureText(result)+'.' : '',
    falls,
    e(result.prize),
  ].filter(Boolean).join(' ');
  const title = (result.winner === -1 ? 'Draw' : win ? 'Victory' : 'Defeat') + ' · ' + e(result.name);
  const el = panel({
    title,eyebrow:archived ? 'Battle record' : campaign ? `Turn ${result.turn} · ${result.delegated?'Delegated':'Fleet action'}` : 'Fleet battle · After action',
    size:'large battle-report',onBack:archived ? onBack : false,
    body:`<div class="battle-summary row wrap">
        ${statusIcon(win ? 'crown':'battle',reasons[result.reason],win ? 'gold':'muted')}
        ${statusIcon('clock',timeText(result.seconds))}
        ${result.score.some(Boolean) ? statusIcon('beacon',result.score.join(' — ')+' points') : ''}
        ${statusIcon('fleet',ours.length ? `${campaign?'Concord survivors':'Survivors'} · ${ours.filter(u=>u.hp>0).length} / ${ours.length}` : 'Local defense')}
        ${playableTape(result) ? button('view-replay','Watch replay','play','view-record small accent'):''}
      </div>
      ${detail ? `<p class="result-story">${detail}</p>`:''}
      <div class="twocol">${table(0)}${table(1)}</div>`,
    foot:archived ? button('close-panel','Close') : campaign
      ? button('after','Continue campaign '+icon('arrow'),null,'primary')
      : button('leave-battle','Back','back','ghost push') + button('another','Change battle','settings') + button('rematch','Rematch','reset','primary'),
  });
  const watch=$('[data-act="view-replay"]',el);
  if(watch) watch.onclick=event=>{
    event.stopPropagation();
    watchBattle(result,()=>battleReport(result,options));
  };
  return el;
}
