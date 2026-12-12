import {performance} from 'node:perf_hooks';
import {fixture,FORMATIONS,round} from './fixtures.mjs';

// Compare end-to-end preview calls including selection, bridge and object
// allocation. Interleave variants across batches. Keep the simulator paused.
const result={};
for (const [name,arena,n,x,y,repeat] of [
  ['open','breach',6,800,500,512],['regular','shadow',18,1360,500,256],
  ['cluster','haven','heavy',800,500,64],['large','shadow',48,800,500,16],
  ['max','shadow',107,800,500,4],
]) {
  const versions=['base','local'];
  const samples=Object.fromEntries(versions.map(v=>[v,[]]));
  const scenes=Object.fromEntries(versions.map(v=>[v,fixture(v,arena,n)]));
  const requests=FORMATIONS.map(formation=>({x,y,formation}));
  let count=0;
  for (let run=0;run<39;run++) {
    for (const version of versions.reverse()) {
      const {sim,ids}=scenes[version];
      const start=performance.now();
      for (let i=0;i<repeat;i++) count+=sim.preview(ids,'move',requests[i%4]).length;
      if (run>=8) samples[version].push((performance.now()-start)*1000/repeat);
    }
  }
  if (!count) throw Error('No placements returned');
  result[name]={callsPerBatch:repeat};
  for (const [v,times] of Object.entries(samples)) {
    times.sort((a,b)=>a-b);
    result[name][v]={medianUs:round(times[15]),p95Us:round(times[29])};
  }
}
console.log(JSON.stringify(result,null,2));
