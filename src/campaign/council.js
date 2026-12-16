// Standing decisions persist until deliberately changed. Empty seats and
// the founding charter cost nothing and never block the next turn.
export const POLICIES={
  concord:{name:'Local rule',icon:'concord',effect:'Colonies keep their full output.'},
  homestead:{name:'Homestead grants',icon:'sprout',effect:'+14 growth below eight workers. Every colony pays 2 credits per turn.'},
  industry:{name:'Yard contracts',icon:'industry',effect:'+3 construction and +2 alloy per colony. Each loses up to 3 science.'},
  inquiry:{name:'Open inquiry',icon:'science',effect:'+4 science per colony. Each loses 2 construction.'},
};
export const MINISTERS={
  envoy:{name:'Nia Quill',role:'Ambassador',icon:'diplomacy',effect:'Gain 10 credits and 5 science per trade pact.'},
  surveyor:{name:'Eli Sen',role:'Surveyor',icon:'gate',effect:'Each harsh colony gains 4 alloy and 4 science per turn.'},
  steward:{name:'Juno Marr',role:'Steward',icon:'pop',effect:'Each colony with six or more workers gains 3 construction and 3 credits.'},
  commodore:{name:'Ren Sol',role:'Commodore',icon:'fleet',effect:'Ships with at least one star gain 25 shield points.'},
};
export const HIRE_COST=65, TERM=5;
export const seats=s=>s.admiral.perks.length>=4?2:1;
export const hasMinister=(f,key)=>!!f?.ministers?.includes(key);
export const policyOf=f=>f.policy??'concord';
export function councilReason(s,type,key) {
  const f=s.factions[0];
  if(type==='policy') {
    if(!Object.hasOwn(POLICIES,key)) return 'Unknown policy';
    if(policyOf(f)===key) return 'Current policy';
    if(s.turn<f.reformTurn) return 'Next vote on turn '+f.reformTurn;
  } else {
    if(!Object.hasOwn(MINISTERS,key)) return 'Unknown candidate';
    if(hasMinister(f,key)) return 'In office';
    if(f.ministers?.length>=seats(s)) return 'No vacant seat';
    if(f.credits<HIRE_COST) return 'Requires '+HIRE_COST+' credits';
  }
  return '';
}

// Designs are chosen once on commission. Keep the tradeoff with the
// individual hull as it changes fleets, earns stars and enters recordings.
export const DESIGNS={
  standard:{name:'Standard',speed:1,shield:1,damage:1,effect:'Balanced hull'},
  runner:{name:'Runner',speed:1.3,shield:.75,damage:1,effect:'+30% speed · −25% shields'},
  sentinel:{name:'Sentinel',speed:.8,shield:1.45,damage:1,effect:'+45% shields · −20% speed'},
  striker:{name:'Striker',speed:1,shield:.65,damage:1.2,effect:'+20% damage · −35% shields'},
};
