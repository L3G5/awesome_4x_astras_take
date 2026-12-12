import opening from '../../work/growth-review/opening.json' with {type:'json'};
import kharos from '../../work/turn-review/kharos.json' with {type:'json'};
import { createCampaign, navy, owned } from './state.js';
import { FACTIONS } from './catalog.js';
import { perform } from './actions.js';
import { colonyOutput, jobsFor } from './workforce.js';

// Each challenge uses the normal campaign clock, income, rivals and combat.
// The final line is a distinction, never a requirement for winning.
export const SCENARIOS=[
  {
    id:'seraph',title:'First watch',leader:1,glyph:'battle',topic:'Fleet support',start:1,deadline:2,
    intro:'Haven carries the first settlers out of Solace. At the next gate, a Warden patrol guards a cache. You have four orders to cover both missions.',
    goals:['Found a second colony','Win the battle for the Seraph cache','Keep all four First Light crews alive'],
    hint:'Send Haven to Iris and settle there. Send First Light to Seraph. Spend the last order on support from Wayfarer before you take command or delegate.',
    preview:'Settle a world and win the gate battle in one turn.',
    source:()=>createCampaign({leader:1}),
    check(s){
      const survivors=navy(s).flatMap(f=>f.ships).filter(u=>u.uid<=4).length;
      const cleared=s.battles.some(b=>b.world===3 && b.ourVictory && b.prize);
      const colonies=owned(s).length;
      return {steps:[colonies>=2,cleared,survivors===4],
        detail:`${colonies} ${colonies===1?'colony':'colonies'} · ${survivors}/4 First Light ships safe`,
        recap:!cleared?'A jump to Seraph starts the encounter. You can call in a second fleet before committing to battle.':
          colonies<2?'Keep two orders in reserve for Haven. Both the jump and the landing cost an order.':
          survivors<4?'The settlers made it. A supporting scout can change which ships draw the Wardens’ attention.':
          'The settlers have a port of their own. Peregrine, Daybreak, Sparrow and Tempest can all answer the next call.'};
    },
  },
  {
    id:'solace',title:'Room for six',leader:0,glyph:'sprout',topic:'Population & jobs',start:3,deadline:5,
    intro:'Solace has five people and three full building slots. The scientists want a laboratory. The two brokers want to keep the Exchange.',
    goals:['Grow Solace to six people','Have a Laboratory and an Exchange at Solace','Fill both broker jobs'],
    hint:'Open Jobs on Solace. Compare Growth with Balanced and apply your choice. Start a Laboratory this turn. Pick the Exchange as a fallback and check which buildings the preview keeps.',
    preview:'Find room for a lab without closing the Exchange.',
    source(){
      const s=structuredClone(opening);
      const reset=perform(s,{type:'jobs',world:0,plan:{focus:'balanced'}});
      if(!reset.ok) throw new Error(reset.message);
      return s;
    },
    check(s){
      const w=s.worlds[0],jobs=jobsFor(w),income=colonyOutput(w,s.factions[0].tech);
      const staffed=w.owner===0 && w.pop>=6;
      const lab=w.buildings.includes('lab'),market=w.buildings.includes('market');
      return {steps:[staffed,w.owner===0 && lab && market,jobs.broker===2],
        detail:`${w.pop} people · ${jobs.broker}/2 brokers · ${income.credits} local credits`,
        recap:!staffed?'The sixth resident opens a fourth slot. Two growers add 36 growth per turn. The new person can arrive just before construction finishes.':
          !market?'The Exchange closed before the new slot opened. Check the Laboratory’s completion forecast after changing jobs.':
          !lab?'Start construction on turn 3. The crew can complete a Laboratory in two turns, even with two growers.':
          jobs.broker<2?'The new slot saved the Exchange. Filling the remaining broker job would bring in five credits per turn.':
          'Your sixth resident made room for the Laboratory. The Exchange stayed open and both brokers are earning five credits each.'};
    },
  },
  {
    id:'kharos',title:'The third capital',leader:2,glyph:'crown',topic:'Diplomacy',start:17,deadline:21,
    intro:'Veyr took Kharos and its ships are closing on Lumen. A third capital would give Veyr the Reach. Your three beacons need four more turns.',
    goals:['Win the campaign by turn 21','Finish with Kharos under the Concord flag'],
    hint:'Cancel the Veyr trade pact on turn 17. Both sides recall their visitors. War becomes possible on turn 18. First Light waits at Arden, two jumps from Kharos.',
    preview:'Buy time for three beacons to align.',
    source:()=>structuredClone(kharos),
    check(s){
      const win=s.victory, ours=win?.winner===0,held=s.worlds[14].owner===0;
      const lumen=s.worlds[21].owner;
      return {steps:[ours && win.turn<=21,held],
        detail:win?`${FACTIONS[win.winner]?.short??'Draw'} · ${win.reason} · Turn ${win.turn}`:
          `Alignment ${s.factions[0].alignment}/5 · ${FACTIONS[lumen]?.short??'Nobody'} holds Lumen`,
        recap:ours?held?'Kharos flies the Concord flag. Taking the capital broke Veyr’s hold on the inner routes.':
          (lumen===3?'The Choir held Lumen. ':'')+'The Concord won while Kharos remained beyond its borders.':
          win?.winner===1 && lumen===1?'Lumen fell to Veyr. Ending a pact recalls visitors on both sides and can draw a rival’s fleet away from its target.':
          'Three beacons need 25 credits each turn. Watch the other capitals while the network comes online.'};
    },
  },
];

export const scenarioById=id=>SCENARIOS.find(item=>item.id===id);
export function progress(spec,s) {
  const result=spec.check(s);
  const done=!s.pending && !s.report && !!(s.victory || s.turn>=spec.deadline);
  const success=done && result.steps.slice(0,-1).every(Boolean);
  return {...result,done,success,distinction:success && result.steps.at(-1)};
}
