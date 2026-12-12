// Frame intervals are from headless browser emulation on the test host.
// These samples are useful for regression checks, not hardware predictions.
export async function profile({ battle, hit, out }) {
  for (const [width,height,touch,ratio] of [[1440,900,false,1],[390,844,true,2],[568,320,true,2]]) {
    const p = await battle(width,height,touch,'passage',ratio);
    for (const speed of [1,4]) {
      await hit(p,'speed/'+speed);
      if (speed===1) await hit(p,'pause');
      const timing = await p.evaluate(async () => {
        const clock = () => document.querySelector('#clock').innerText;
        const frame = () => new Promise(done => requestAnimationFrame(done));
        const start = await frame();
        let last = start;
        const gaps = [];
        const before = clock();
        while (last-start < 2600) {
          const next = await frame();
          gaps.push(next-last);
          last = next;
        }
        const sorted = gaps.sort((a,b)=>a-b);
        const percentile = q => +sorted[Math.floor(sorted.length*q)].toFixed(1);
        return {
          before,after:clock(),frames:gaps.length,
          fps:+(1000*gaps.length/(last-start)).toFixed(1),
          medianMs:percentile(.5),p95Ms:percentile(.95),
          framesOver50ms:gaps.filter(ms=>ms>50).length,
          canvasPixels:[document.querySelector('canvas').width,document.querySelector('canvas').height],
        };
      });
      out('timing',{ width,height,ratio,speed,...timing });
    }
    await p.close();
  }
}
