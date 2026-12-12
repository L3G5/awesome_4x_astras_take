import { $, panel, button, icon, timeText, escape as e, shipArt, label, statusIcon } from '../ui/common.js';
import { playableTape } from './recording.js';
import { watchBattle } from './watch.js';
import { SHIPS, FACTIONS } from '../campaign/catalog.js';

const reasons = { elimination:'Fleet eliminated',withdrawal:'Withdrawal',control:'Relay control',timeout:'Time limit' };
export function battleReport(result,options = {}) {
  const { campaign=null, archived=false, onBack=null }=options;
  const ours = result.ships.filter(u=>!u.side);
  const lost = group=>group.filter(u=>u.hp <= 0).length;
  const win = result.ourVictory ?? (result.winner === 0);
  const table = side=>{
    const ships = result.ships.filter(u=>u.side === side);
    return `<div class="outcome-side">
      ${label(`<b class="${side ? 'red' : 'cyan'}">${side ? e(FACTIONS[result.enemy].short) : 'Concord'}</b>`,`${lost(ships)} lost / ${ships.length}`)}
      ${ships.map(u=>`<div class="outcome-ship ${u.hp <= 0 ? 'lost':''}">
          ${shipArt(u.type)}
          <div class="grow"><h4>${e(u.name)}</h4><small>${SHIPS[u.type].name} · ${u.damage} damage · ${u.kills} ${u.kills===1?'kill':'kills'}</small></div>
          <span class="tiny ${u.hp <= 0 ? 'red' : u.hp < u.before ? 'gold':'cyan'}">${u.stranded ? 'Stranded' : u.escaped ? 'Escaped' : u.hp <= 0 ? 'Lost' : u.hp+' / '+u.maxHp}</span>
        </div>`).join('')}
      </div>`;
  };
  const falls = campaign && result.falls?.length ? result.falls.map(f=>`${f.count} fell back to ${e(campaign.worlds[f.id].name)}.`).join(' ') : '';
  const detail = [
    result.captured ? (win ? 'Colony captured.' : 'Colony lost.') : '',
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
        ${statusIcon('fleet',`${ours.filter(u=>u.hp>0).length} of ${ours.length} survived`)}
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
