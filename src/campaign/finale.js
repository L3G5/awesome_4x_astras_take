import { FACTIONS, FINAL_TURN, TIDE_TURNS } from './catalog.js';
import { owned } from './state.js';
import { qualifies, standings } from './turns.js';

const joinNames=names=>names.length<=1?names.join(''):names.slice(0,-1).join(', ')+' and '+names.at(-1);
const nation=id=>FACTIONS[id].short;

function decision(a,b) {
  if(!b) return nation(a.id)+' held '+a.score+' Legacy.';
  if(a.score!==b.score) return nation(a.id)+' led '+nation(b.id)+' in Legacy, '+a.score+' to '+b.score+'.';
  if(a.capitals!==b.capitals) return 'Both had '+a.score+' Legacy. '+nation(a.id)+' held more capitals, '+a.capitals+' to '+b.capitals+'.';
  return 'Legacy and capital counts were tied. The fixed empire order favored '+nation(a.id)+'.';
}

// A campaign can end during a rival's order or on a quiet economy tick.
// Describe what actually won, independently of the last engagement on file.
export function decidingMoment(s,ranking=standings(s)) {
  if(!s.victory) return '';
  const {winner,reason}=s.victory;
  if(winner===-1) return 'No empire held a colony or a surviving ark.';
  const victor=ranking.find(r=>r.id===winner);
  const live=ranking.filter(r=>!r.eliminated);
  const qualified=live.filter(qualifies);
  const sites=owned(s,winner);
  const name=nation(winner);
  const you=ranking.find(r=>r.id===0);
  if(reason==='Concord defeated') return 'Your last colony and ark were gone. '+name+' led the surviving empires with '+victor.score+' Legacy.';
  if(reason==='Last empire') return name+' was the only empire left with a colony or an ark.';
  if(reason==='Legacy') return 'Turn '+FINAL_TURN+' ended with no victor by Dominion or Alignment. '+decision(victor,live[1]);
  let result='';
  if(reason==='Dominion') {
    const capitals=sites.filter(w=>w.home>=0).map(w=>w.name);
    result=name+' held '+capitals.length+' of the four founding capitals — '+joinNames(capitals)+'.';
  } else if(reason==='Alignment') {
    const beacons=sites.filter(w=>w.buildings.includes('beacon')).map(w=>w.name);
    result=name+' reached '+TIDE_TURNS+'/'+TIDE_TURNS+' alignment with beacons at '+joinNames(beacons)+'.';
  }
  if(qualified.length>1) return result+' '+(qualified.length===2?'Two':qualified.length)+' empires finished together. '+decision(victor,qualified[1]);
  if(winner!==0 && !you.eliminated) return result+' You held '+you.capitals+'/3 capitals and reached '+you.alignment+'/'+TIDE_TURNS+' alignment.';
  return result;
}
