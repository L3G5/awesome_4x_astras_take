// Only the backing canvas changes. Orders and hit tests use CSS pixels.
// A separate controller belongs to each live board and each replay.
export class BattleResolution {
  constructor() {
    this.limit=2;
    this.last=null;
    this.resetWindow();
  }

  resetWindow() {
    this.elapsed=0;
    this.frames=0;
    this.fastWindows=0;
  }

  sample(now,moving,maximum,mode) {
    if(mode!=='auto' || maximum<=1.25 || !moving) {
      this.last=null;
      this.resetWindow();
      if(mode!=='auto') this.limit=2;
      return moving && mode==='smooth' ? Math.min(maximum,1.25) : maximum;
    }
    const dt=this.last===null ? 0 : now-this.last;
    this.last=now;
    // A paused clock, a hidden tab or one long stall says little about
    // how fast the browser can keep drawing an active battle.
    if(dt<=0 || dt>350) {
      this.resetWindow();
      return Math.min(maximum,this.limit);
    }
    this.elapsed+=dt;
    this.frames++;
    if(this.elapsed>=1250) {
      const fps=this.frames*1000/this.elapsed;
      this.elapsed=this.frames=0;
      this.fastWindows=fps>52 ? this.fastWindows+1 : 0;
      const current=Math.min(maximum,this.limit);
      // A slow window can lower detail. Require sustained headroom to
      // raise it again so the picture stays stable near the threshold.
      if(fps<27) this.limit=current>1.5 && fps>=20 ? 1.5 : 1.25;
      else if(this.fastWindows>=3) {
        this.limit=current<1.5 ? 1.5 : 2;
        this.fastWindows=0;
      }
    }
    return Math.min(maximum,this.limit);
  }
}
