import { PLAYER, SHIPS, ADMIRALS } from './catalog.js';
import { POP_LIMIT, reassign } from './workforce.js';
import { navy, owned, chart, log, stars } from './state.js';
import { TYPES } from '../../work/helm/helm.js';

// All six goals are ordinary campaign actions. Prior accomplishments count.
// The admiral can make one promise and give the resulting post to one
// particular crew or colony. A ship's post travels with it through splits.
export const VOYAGES = [
  {
    title:'One last watch',voice:'Mara Voss',
    opening:'“When my escort went down, I ordered the lighthouse keeper to leave his post. He never answered. This morning the lamp blinked twice. That was our signal for a safe passage.”',
    paths:[
      { key:'keeper',name:'Follow the lamp',kind:'ship',
        task:'Defeat a Warden gate watch and recover its cache.',
        progress:s=>[Math.min(1,s.factions[0].marks),1,'Gate caches'],
        story:'The keeper is sitting in his pressure suit, halfway through a book. “You did say to wait for the all clear.” He has had twenty years to improve a shield generator.',
        post:'Keeper’s shield',reward:'Fit one ship with a permanent 45 extra shield points.',
        coda:'The keeper always left one light on for the last ship in the line.' },
      { key:'watch',name:'Bring the watch ashore',kind:'world',
        task:'Build an Orbital bastion at any colony.',
        progress:s=>[Number(owned(s).some(w=>w.buildings.includes('bastion'))),1,'Bastions'],
        story:'The lamp was a message to the new watch. Mara reads out the names of every ship the keeper guided home. Volunteers outnumber the bunks ten to one.',
        post:'Lighthouse guard',reward:'Station an extra frigate here for every defense. Visiting fleets repair 20 more hull per ship each turn.',
        coda:'For generations the watch began each shift with a roll call of ships brought safely home.' },
    ],
  },
  {
    title:'A city without a shore',voice:'Idris Vale',
    opening:'“The shipwrights have lived inside this rotating cylinder so long that their children think every street curves up. I promised them a horizon. Their forewoman has just asked me which way it ought to bend.”',
    paths:[
      { key:'tender',name:'Keep the city sailing',kind:'ship',
        task:'Operate a second Shipyard outside Solace.',
        progress:s=>[Number(owned(s).some(w=>w.home!==PLAYER && w.buildings.includes('yard'))),1,'Shipyards beyond Solace'],
        story:'The forewoman cuts the ribbon with a welding torch. One last section of the city, a tiny workshop with a school above it, is ready to travel with the fleet.',
        post:'Flying drydock',reward:'Choose a ship to carry the workshop. All ships in its fleet repair 12 extra hull each turn, even at sea.',
        coda:'Whenever the fleet came to rest, children filled the break room windows to watch the repairs.' },
      { key:'harbor',name:'Build a harbor',kind:'world',
        task:'Grow a colony outside Solace to four population.',
        progress:s=>[Math.min(4,Math.max(0,...owned(s).filter(w=>w.home!==PLAYER).map(w=>w.pop))),4,'Largest new colony'],
        story:'The first street on the surface runs straight to the sea. The second bends sharply uphill. Some habits are worth keeping.',
        post:'Shipwrights’ quarter',reward:'Found the quarter at a colony. Gain 2 population, up to 8, and 3 construction per turn.',
        coda:'Centuries later, the district’s oldest streets still followed the curve of the cylinder.' },
    ],
  },
  {
    title:'An answer out of time',voice:'Tess Arden',
    opening:'“At 03:10 the receiver caught a recording of me signing off at the end of a voyage. I can hear my chipped front tooth whistle. I have not left port yet.”',
    paths:[
      { key:'echo',name:'Chase the signal',kind:'ship',
        task:'Make a decision at a discovery signal and survey at least five systems.',
        progress:s=>[Number(s.worlds.some(w=>w.heritage?.id===PLAYER))+Number(s.factions[0].surveyed.length>=5),2,
          s.worlds.some(w=>w.heritage?.id===PLAYER)?'Signal resolved · '+s.factions[0].surveyed.length+'/5 surveyed':'Find and resolve a signal'],
        story:'A second recording arrives. The same voice calls out a course correction. Tess follows it. A sheet of rock the size of a city tears through the place where the ship had been.',
        post:'Echo navigation',reward:'Give one ship a 30% speed increase in battle and 25 extra shield points.',
        coda:'At 03:10 every morning the bridge left a few seconds of silence for a course correction.' },
      { key:'reply',name:'Build a transmitter',kind:'world',
        task:'Research Resonance theory and operate two laboratories.',
        progress:s=>[Number(s.factions[0].tech.includes('physics'))+Math.min(2,owned(s).filter(w=>w.buildings.includes('lab')).length),3,'Theory and labs'],
        story:'“What did you send?” asks the operator. Tess rubs a thumb over the chipped tooth. “Our address.” A seam of light opens between the stars.',
        post:'Answering station',reward:'Open a permanent gate at a colony without one. The station produces 3 extra science per turn.',
        coda:'Messages arrived from both sides of the tide. Tess answered every one.' },
    ],
  },
];

export function voyageStatus(s) {
  const story=VOYAGES[s.admiral.id], v=s.admiral.voyage;
  const route=v && story.paths[v.choice];
  const [progress,total,caption]=route?route.progress(s):[0,1,''];
  const complete=!!v?.completed;
  const target = complete && (route.kind==='ship'
    ? navy(s).flatMap(f=>f.ships).find(u=>u.uid===v.target)
    : s.worlds[v.target]);
  const lost=complete && (!target || route.kind==='world' && target.owner!==PLAYER);
  return {story,v,route,progress,total,caption,ready:!!v && !complete && progress>=total,
    complete,lost,name:target?.name || v?.name};
}

export function candidates(s) {
  const {route,ready}=voyageStatus(s);
  if(!ready)return [];
  if (route.kind==='ship') {
    return navy(s).flatMap(f=>f.ships.filter(u=>u.type!=='colony').map(u=>({
      id:u.uid,name:u.name,type:u.type,hp:u.hp,maxHp:TYPES[u.type].maxHp,kills:u.kills,stars:stars(u),detail:SHIPS[u.type].name+' · '+f.name+' · '+s.worlds[f.at].name,
    })));
  }
  return owned(s).filter(w=>route.key!=='reply' || (!w.gate && w.personalGate==null))
    .map(w=>({id:w.id,name:w.name,type:w.type,detail:w.pop+' people · '+(w.home===0?'Homeworld':'Colony'),
      workers:route.key==='harbor'?Math.max(0,Math.min(2,POP_LIMIT-w.pop)):undefined}));
}

const fail=message=>({ok:false,message});
export function promise(s,choice) {
  if(s.admiral.voyage || ![0,1].includes(choice)) return fail('A voyage is already under way.');
  s.admiral.voyage={choice,started:s.turn,completed:null,target:null,name:null};
  const {route}=voyageStatus(s);
  log(s,ADMIRALS[s.admiral.id].name+' · '+route.name+'. '+route.task,'voyage');
  return {ok:true,message:'Voyage begun · '+route.name};
}

export function appoint(s,id) {
  const {route,v,ready}=voyageStatus(s);
  if(!ready) return fail('The voyage objective is incomplete.');
  const candidate=candidates(s).find(o=>o.id===id);
  if(!candidate) return fail('Choose an eligible ship or colony.');
  Object.assign(v,{completed:s.turn,target:id,name:candidate.name});
  if(route.kind==='ship') {
    const ship=navy(s).flatMap(f=>f.ships).find(u=>u.uid===id);
    ship.post=route.key;
    const f=navy(s).find(f=>f.ships.includes(ship));
    service(s,'appointed',f.at);
    log(s,candidate.name+' earned '+route.post+'. '+route.coda,'voyage',f.at);
  } else {
    const w=s.worlds[id];
    w.post=route.key;
    if(route.key==='harbor') {
      w.pop=Math.max(w.pop,Math.min(POP_LIMIT,w.pop+2));
      reassign(w);
      w.works+=3;
    }
    if(route.key==='reply') {
      w.personalGate=PLAYER;
      w.insight+=3;
      for(const gate of s.worlds.filter(g=>g.gate))chart(s,gate.id,PLAYER);
    }
    service(s,'appointed',w.id);
    log(s,w.name+' · '+route.post+'. '+route.coda,'voyage',id);
  }
  return {ok:true,message:route.post+' · '+candidate.name};
}

export const postName=key=>VOYAGES.flatMap(v=>v.paths).find(p=>p.key===key)?.post || '';
// A decorated crew can outlive its engagement in the 12-report archive.
// Keep only a few dated turning points, indexed by system, on the promise.
export const MILESTONES={
  appointed:'Assigned to duty',veteran:'Earned a first star',elite:'Earned a second star',
  lost:'Lost in battle',stranded:'Stranded without refuge',retired:'Crew retired',
  occupied:'Colony occupied',liberated:'Colony reclaimed',disbanded:'Fleet disbanded',
};
export function service(s,kind,world) {
  const v=s.admiral.voyage;
  if (!v?.completed || !Object.hasOwn(MILESTONES,kind)) return;
  const events=v.events ??= [];
  events.push({turn:s.turn,kind,world});
  if(events.length>8) events.splice(1,1);
  if(kind!=='appointed') log(s,v.name+' · '+MILESTONES[kind]+' at '+s.worlds[world].name+'.','voyage',world);
}
// Use permanent service events when the battle itself has left the short
// replay archive. Quote a hull total only for a verified final capture.
export function closingLine(s) {
  const {v,route,name,lost,complete}=voyageStatus(s);
  if(!complete) return '';
  const last=v.events?.at(-1);
  if(route.kind==='ship') {
    if(lost && last?.kind==='lost') {
      if(route.key==='keeper') return 'The keeper left a second lamp burning for '+name+'.';
      if(route.key==='tender') return 'The shipwrights stamped the name '+name+' into the next keel they laid down.';
      if(route.key==='echo') return 'Every morning at 03:10, Tess still listens for '+name+'.';
    }
    if(lost && last?.kind==='stranded') return 'On the chart, a line still runs from '+s.worlds[last.world].name+' to the last known position of '+name+'.';
    if(lost && last?.kind==='retired') return 'The crew of '+name+' signed off together. The port still owes them a final wage.';
    const battle=s.battles[0];
    if(!lost && s.victory?.winner===0 && s.victory.reason==='Dominion' &&
        battle?.turn===s.turn && battle.ourVictory && battle.captured && s.worlds[battle.world].home>=0) {
      const ship=battle.ships.find(u=>u.owner===0 && u.uid===v.target && u.post===route.key);
      if(ship?.hp && !ship.escaped) return 'When the Concord took '+battle.name+', '+name+' had '+ship.hp+' hull left.';
    }
  }
  if(route.kind==='world' && lost && last?.kind==='occupied') {
    if(route.key==='watch') return 'Through the occupation of '+name+', the keepers still flashed the old signal for home.';
    if(route.key==='harbor') return 'The yards on '+name+' changed hands. The children still drew their streets in long, gentle curves.';
    if(route.key==='reply') return 'After the fall of '+name+', Tess kept answering every message she could hear.';
  }
  return route.coda;
}
