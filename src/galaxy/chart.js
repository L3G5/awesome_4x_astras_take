import { $, icon, planetArt, escape as e, clamp, prefs } from '../ui/common.js';
import { starLayer, circle, glow, TAU, hull } from '../ui/art.js';
import { territories, drawTerritories } from './territory.js';
import { at, sensor, known, surveyed, fleetOf, route, hostile } from '../campaign/state.js';
import { FACTIONS, BIOMES } from '../campaign/catalog.js';
import { tideOpen, isGate, neighbors } from '../campaign/atlas.js';

const aqua = '#78e9ff', amber = '#ffc175';
const dist = (a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

export class Chart {
  constructor(root,state,playerView,onSelect) {
    this.root = root;
    this.canvas = $('canvas',root);
    this.layer = $('.world-layer',root);
    this.ctx = this.canvas.getContext('2d');
    this.s = state; this.view = playerView; this.onSelect = onSelect;
    this.cam = this.view.camera || { x:0,y:0,z:1 };
    this.known = []; this.path = [];
    this.nodes = new Map();
    this.pointers = new Map();
    this.resize();
    this.observer = new ResizeObserver(()=>this.resize());
    this.observer.observe(root);
    this.attach();
    this.animate(0);
  }
  resize() {
    const box = this.root.getBoundingClientRect();
    if (!box.width || !box.height) return;
    this.width=box.width; this.height=box.height;
    this.dpr=Math.min(2,devicePixelRatio||1);
    this.canvas.width=Math.round(box.width*this.dpr);
    this.canvas.height=Math.round(box.height*this.dpr);
    this.backdrop = starLayer(this.canvas.width,this.canvas.height);
    this.stretch = clamp(this.width/this.height*.86,.79,1.38);
    // Keep the eastern homeworld clear of the vertical controls on a
    // landscape phone. At portrait sizes the controls have their own strip.
    const narrow=box.height<440 && box.width>box.height && this.root.offsetTop<5;
    const right=narrow?44:0,top=narrow?14:0;
    this.min=Math.min((this.width-right)/(1910*this.stretch),(this.height-top)/1600);
    this.fitted={x:right/(2*this.min*this.stretch),y:-top/(2*this.min)};
    this.radius = this.width<520 ? 34:47;
    if(this.view.overview) this.fit(true);
    else if (!this.view.camera || this.localMode) this.local(this.center ?? 0,true);
    else { this.bound();this.place(); }
  }
  // Fit the choices around a star, reserving room for rings and text.
  local(id,instant=false) {
    this.view.overview=false;this.localMode=true;this.center=id;
    const w=this.s.worlds[id], home = w.home >= 0;
    const narrow=this.width<550 && this.height>280;
    const factor = Math.min(this.width/(this.stretch*(home?(narrow?730:690):790)),this.height/(home?655:730));
    const inward = home ? (narrow ? .25 : .32) : 0;
    this.target(w.x*(1-inward),w.y*(1-inward),clamp(factor,this.min,1.65),instant);
  }
  focus(id) {
    const w = this.s.worlds[id]; if (!w) return;
    this.view.overview=false;this.localMode=false;
    this.target(w.x,w.y,Math.max(this.cam.z,Math.min(1.2,this.height/650)),false);
  }
  contain(id) {
    const p = this.screen(this.s.worlds[id]);
    const edge=Math.min(86,this.height*.27);
    const tools=p.x>this.width-96 && p.y>this.height-198;
    if (p.x<76 || p.x>this.width-76 || p.y<edge || p.y>this.height-edge || tools) this.focus(id);
  }
  target(x,y,z,instant=false) {
    const to={x,y,z};
    this.view.camera=this.cam;
    if (instant || prefs.reduced) { this.fly=null;Object.assign(this.cam,to);this.place();return; }
    this.fly={start:performance.now(),before:{...this.cam},to};
  }
  fit(instant=false) { this.view.overview=true;this.localMode=false;this.target(this.fitted.x,this.fitted.y,this.min,instant); }
  screen(p) {
    return {x:this.width/2+(p.x-this.cam.x)*this.cam.z*this.stretch,
      y:this.height/2+(p.y-this.cam.y)*this.cam.z};
  }
  bound() {
    this.cam.z=clamp(this.cam.z,this.min,2.5);
    this.cam.x=clamp(this.cam.x,-935,935);
    this.cam.y=clamp(this.cam.y,-755,755);
  }
  zoom(factor,point={x:this.width/2,y:this.height/2}) {
    this.localMode=false;this.fly=null;
    const c=this.cam, z=clamp(c.z*factor,this.min,2.5);
    this.view.overview=false;
    c.x += (point.x-this.width/2)*(1/c.z-1/z)/this.stretch;
    c.y += (point.y-this.height/2)*(1/c.z-1/z);
    c.z=z;
    this.bound();this.place();
  }
  pan(dx,dy) {
    this.localMode=false;this.fly=null;
    this.view.overview=false;
    this.cam.x-=dx/(this.stretch*this.cam.z);
    this.cam.y-=dy/this.cam.z;
    this.bound();this.place();
  }
  attach() {
    const box=this.root;
    const pos = event=>{
      const b=box.getBoundingClientRect();
      return {x:event.clientX-b.left,y:event.clientY-b.top};
    };
    box.onwheel = event=>{
      event.preventDefault(); this.zoom(Math.exp(-event.deltaY*.0016),pos(event));
    };
    box.oncontextmenu = event=>event.preventDefault();
    box.onpointerdown=event=>{
      if (event.target.closest('.map-overlay')) return;
      this.tap=null;
      const p=pos(event);
      let node=event.target.closest('.world-node'), best=Infinity;
      // The center of a planet wins over its neighbor's label. Preserve a
      // generous hit radius without letting overlapping buttons steal taps.
      for(const w of this.known) {
        const d=dist(p,this.screen(w));
        if(d<best && d<=Math.max(event.pointerType==='touch'?23:16,this.size(w))) {
          node=this.nodes.get(w.id);best=d;
        }
      }
      this.pointers.set(event.pointerId,p);
      this.grab = this.pointers.size === 1 ? { p,node,moved:false } : null;
      box.setPointerCapture(event.pointerId);
    };
    box.onpointermove=event=>{
      const a=this.pointers.get(event.pointerId);
      if (!a) return;
      const b=pos(event);
      this.pointers.set(event.pointerId,b);
      if (this.pointers.size === 2) {
        const other=[...this.pointers].find(([id])=>id!==event.pointerId)[1];
        this.zoom(dist(b,other)/Math.max(1,dist(a,other)),{x:(a.x+other.x)/2,y:(a.y+other.y)/2});
        this.pan((b.x-a.x)/2,(b.y-a.y)/2);
        return;
      }
      if (!this.grab) return;
      if (!this.grab.moved && dist(this.grab.p,b)>5) {
        this.grab.moved=true;
        box.classList.add('panning');
      }
      if (this.grab.moved) this.pan(b.x-a.x,b.y-a.y);
    };
    box.onpointerup=event=>{
      const grab=this.grab;
      this.grab=null;this.pointers.delete(event.pointerId);box.classList.remove('panning');
      if (!grab || grab.moved || !grab.node) return;
      const world=+grab.node.dataset.world;
      if(event.button===2) this.onSelect(world,true);
      else if(event.button===0) this.tap=world;
    };
    box.onpointercancel=event=>{this.pointers.delete(event.pointerId);this.grab=null;this.tap=null;box.classList.remove('panning');};
    box.onclick=event=>{
      // Opening a sheet at pointerup can redirect the browser's follow-up
      // click onto a newly visible action. Wait for that click instead.
      const node=event.target.closest('.world-node');
      const world=event.detail?this.tap:(node?+node.dataset.world:null);
      this.tap=null;
      if(world!=null) this.onSelect(world,false);
    };
    this.layer.onfocusin=event=>{
      const node=event.target.closest('.world-node:focus-visible');
      if (node) this.contain(+node.dataset.world);
    };
  }
  set(s,view) {
    this.s=s;this.view=view;
    this.view.camera=this.cam;
    const fleet = fleetOf(s,view.fleet);
    const destinations = fleet ? neighbors(s,fleet.at) : [];
    this.path = [];
    if (fleet) {
      const to = fleet.at===view.world ? fleet.destination : view.world;
      if (to!=null) this.path=[fleet.at,...(route(s,fleet,to) || [])];
    }
    this.known=s.worlds.filter(w=>known(s,w.id));
    this.regions=territories(this.known);
    this.fastLanes=[];
    const gates=this.known.filter(w=>isGate(w,0));
    for (const gate of gates) for (const other of gates.filter(w=>w.id<gate.id)) {
      if (gate.personalGate===0 || other.personalGate===0 || tideOpen(s) || s.factions[0].tech.includes('slip')) this.fastLanes.push([gate.id,other.id]);
    }
    this.active = new Set(destinations);
    this.fleet=fleet;
    this.nodes.clear();
    this.layer.innerHTML = this.known.map(w=>{
      const selected = w.id===view.world, reach=destinations.includes(w.id);
      const home = w.home !== -1, site = w.buildings.includes('beacon');
      const visible=surveyed(s,w.id), gate=isGate(w,0);
      const detailed=visible || w.owner!==-1 || gate;
      const local=at(s,w.id).filter(f=>!f.owner || w.vault || sensor(s,w.id));
      const friendly=local.filter(f=>!f.owner), rivals=local.filter(f=>f.owner && f.owner!==4);
      const enemy=w.vault || rivals.some(f=>hostile(s,0,f.owner));
      const contact=enemy?'hostile':rivals.length?'visitor':'';
      const color=w.vault ? '#ff967b' : w.owner!==-1 ? FACTIONS[w.owner].color : gate ? '#f4bf86' : BIOMES[w.type].color;
      const title=w.vault ? 'Warden gate' : w.owner!==-1 ? FACTIONS[w.owner].short :
        gate ? 'Tide gate' : visible ? BIOMES[w.type].name : 'Unsurveyed';
      const badge=friendly.length ? `<span class="node-stack">${icon('fleet',15)}${friendly.reduce((sum,f)=>sum+f.ships.length,0)}</span>` :
        w.vault ? `<span class="node-threat">${icon('warden',16)} ${local.filter(f=>f.owner===4).reduce((n,f)=>n+f.ships.length,0)}</span>` :
        rivals.length ? `<span class="node-threat" style="color:${enemy?'var(--red)':'#d8e2ec'}">${icon(enemy?'battle':'ship',15)} ${rivals.reduce((sum,f)=>sum+f.ships.length,0)}</span>` :
        visible && w.event ? `<span class="node-signal">${icon('signal',18)}</span>` : '';
      const detail=[w.name,title,home?'Founding capital':'',site?'Beacon':'',gate?'Tide gate':'',
        friendly.length?'Concord ships':'',enemy?'Hostile ships':rivals.length?'Visiting ships':''].filter(Boolean).join(', ');
      return `<button class="world-node ${w.owner>=0?'has-owner':''} ${site?'public-site':''} ${contact} ${selected?'selected':''} ${home?'homeworld':''} ${w.owner===0?'ours':''} ${detailed?'charted':'unknown'} ${reach?'reach':''} ${gate?'gate':''}"
          data-world="${w.id}" aria-pressed="${selected}" aria-label="${e(detail)}" title="${e(detail)}" style="--hue:${color}">
        <span class="node-body">${detailed ? planetArt(w.type) : '<span class="spark"></span>'}
          <i class="orbit-line"></i>${gate && w.owner>=0?'<i class="owned-gate"></i>':''}${site?'<i class="site-gem"></i>':''}${selected?'<i class="selection-ring"></i>':''}${badge}</span>
        <span class="node-name">${home?icon('crown',15):''}${site?icon('beacon',15):''}${e(w.name)}
          ${visible && w.event ? icon('signal',14):''}</span>
        <span class="node-detail" style="color:${w.owner===-1&&!gate?'#a2b7cc':color}">${title}</span>
        </button>`;
    }).join('');
    for (const el of this.layer.children) this.nodes.set(+el.dataset.world,el);
    this.place();
  }
  place() {
    if (!this.width) return;
    const tiny=this.cam.z<.29 || this.cam.z*this.stretch<.34;
    const far=tiny || this.cam.z<.6 && (this.width>580 || this.cam.z<=this.min*1.28);
    this.root.classList.toggle('overview',far);
    this.root.classList.toggle('key-room',far && this.view.overview && this.height-this.screen({x:0,y:683}).y>82);
    this.far=far;
    this.layer.classList.toggle('far',far);
    this.layer.classList.toggle('tiny-map',tiny);
    for (const [id,el] of this.nodes) {
      const w = this.s.worlds[id], p = this.screen(w);
      const r = this.size(w);
      el.style.setProperty('--size',Math.round(r*2)+'px');
      el.style.transform=`translate(${Math.round(p.x)}px,${Math.round(p.y)}px) translate(-50%,-50%)`;
      // A clipped dot should not leave its label hanging over the controls.
      // Keep labels for visible rim systems inside the chart as the user pans.
      const margin=Math.min(78,12+4.6*w.name.length+Number(w.home>=0)*10+Number(w.buildings.includes('beacon'))*11);
      const shift=clamp(p.x,margin,this.width-margin)-p.x;
      el.style.setProperty('--caption-shift',Math.round(shift)+'px');
      el.classList.toggle('rim',p.x<2 || p.x>this.width-2 || p.y<6 || p.y>this.height-6);
      el.hidden=p.x < -r || p.x>this.width+r || p.y < -r || p.y>this.height+r;
    }
  }
  size(w) {
    const r = (w.home!==-1 ? 47 : (isGate(w,0)?30 : 32));
    const base=clamp(this.cam.z,.25,1.4);
    return Math.max(w.home!==-1 ? 11 : 8,r*base**.95*(this.width<550 ? .97:1));
  }
  transit(stops,ship) {
    if (!prefs.reduced) this.moving = {stops,ship,time:performance.now()};
  }
  animate(now) {
    this.frame=requestAnimationFrame(t=>this.animate(t));
    if (!this.root.isConnected) return;
    if (this.fly) {
      const { start,before,to }=this.fly, t=1-Math.pow(1-clamp((now-start)/410,0,1),3);
      for (const k of ['x','y','z']) this.cam[k]=before[k]+(to[k]-before[k])*t;
      if(t===1) this.fly=null;
      this.place();
    } else if (!this.moving && now-this.previous < (prefs.reduced?250:45)) return;
    this.previous=now;
    this.render(now);
  }
  render(now) {
    const {ctx:c,s,width,height,dpr,cam} = this;
    if (!width || !height) return;
    c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,width,height);
    const phase = prefs.reduced ? 0 : now/1000;
    c.globalAlpha = .84;
    c.drawImage(this.backdrop,-40-cam.x*.029,-35-cam.y*.026,width+80,height+70);
    c.globalAlpha = 1;
    const center = this.screen({x:0,y:0});
    c.strokeStyle='#9cc7ee18';c.setLineDash([3,8]);c.lineWidth=.7;
    for (const r of [150,330,560,740,900]) {
      c.beginPath();c.ellipse(center.x,center.y,r*cam.z*this.stretch,r*cam.z,0,0,TAU);c.stroke();
    }
    c.setLineDash([]);
    if(this.far && this.regions?.length) {
      c.save();c.translate(center.x,center.y);c.scale(cam.z*this.stretch,cam.z);
      c.lineWidth=.93/cam.z;
      drawTerritories(c,this.regions,FACTIONS);
      c.restore();
    }
    const coords = s.worlds.map(w=>this.screen(w));
    for (const w of s.worlds) {
      const p=coords[w.id];
      if (p.x< -220 || p.y< -220 || p.x>width+220 || p.y>height+220) continue;
      if (!known(s,w.id)) {
        glow(c,p.x,p.y,14,'#acc3e6',.12);
        c.fillStyle='#94acc28c';circle(c,p.x,p.y,1.55);c.fill();continue;
      }
      const color = w.owner < 0 ? BIOMES[w.type].color : FACTIONS[w.owner].color;
      const r=this.size(w);
      if (w.owner>=0) {
        glow(c,p.x,p.y,r*4.9,color,.14);
        c.strokeStyle=color+'24';circle(c,p.x,p.y,r*2.3);c.stroke();
      }
    }
    const lane = (a,b,express=false)=>{
      const knownA=known(s,a),knownB=known(s,b);
      if(!knownA && !knownB) return;
      const publicRoute = !express && (s.worlds[a].heritage?.link===b || s.worlds[b].heritage?.link===a);
      const active = a === this.fleet?.at || b === this.fleet?.at;
      const highlighted=this.path.some((n,i)=>(n===a && this.path[i+1]===b)||(n===b && this.path[i+1]===a));
      const lit = a===this.view.world || b===this.view.world;
      const A=coords[a],B=coords[b];
      c.lineWidth=highlighted ? 2.2 : active ? 1.55 : 1;
      c.strokeStyle = highlighted ? amber : express ? '#c3a2f477' : active ? '#6de9ffe0' : lit ? '#aadff2ac' : '#84b2de5e';
      if (!knownA || !knownB) {
        const start = knownA ? A:B,end=knownA?B:A;
        const grad=c.createLinearGradient(start.x,start.y,end.x,end.y);
        grad.addColorStop(0,'#8cadcd57');grad.addColorStop(1,'#8cadcd0e');
        c.strokeStyle=grad;c.setLineDash([3,6]);
      } else if (express) c.setLineDash([9,7]);
      c.beginPath();c.moveTo(A.x,A.y);c.lineTo(B.x,B.y);
      if (publicRoute) {
        c.save();
        c.lineWidth=8;c.strokeStyle='#07162cb0';c.stroke();
        c.lineWidth=5.3;c.strokeStyle=highlighted?amber:active||lit?'#a1f1ff':'#6adcf3dc';c.stroke();
        c.lineWidth=2.1;c.strokeStyle='#091629';c.stroke();
        c.restore();
      } else c.stroke();
      c.setLineDash([]);
      if (highlighted || (active && !this.path.length)) {
        const sign=(highlighted ? this.path.indexOf(a) < this.path.indexOf(b) : a===this.fleet.at);
        const f = (phase*.3+.35)%1, k=sign ? f:1-f;
        const x=A.x+(B.x-A.x)*k, y=A.y+(B.y-A.y)*k;
        glow(c,x,y,10,highlighted?amber:aqua,.7);
        c.fillStyle='#ecfafc';circle(c,x,y,2);c.fill();
      }
    };
    for(const [a,b] of this.fastLanes||[]) lane(a,b,true);
    for(const [a,b] of s.lanes) lane(a,b);
    for (const w of this.known) {
      const p=coords[w.id],r=this.size(w);
      if (p.x < -100 || p.x>width+100 || p.y< -100 || p.y>height+100) continue;
      const color=w.owner < 0 ? BIOMES[w.type].color : FACTIONS[w.owner].color;
      const visible = w.owner>=0 || surveyed(s,w.id) || isGate(w,0);
      if (visible) {
        c.fillStyle='#081529';circle(c,p.x,p.y,r*.97);c.fill();
        glow(c,p.x,p.y,r*1.6,color,.32);
      } else {
        glow(c,p.x,p.y,r*1.2,'#9dbdf0',.28);
      }
      if (w.home !== -1 && cam.z>.48) {
        c.strokeStyle=color+'45';c.lineWidth=1;
        c.save();c.translate(p.x,p.y);c.rotate(-.36);
        c.beginPath();c.ellipse(0,0,r*1.85,r*.77,0,0,TAU);c.stroke();
        const a=phase*.23+w.id;
        c.fillStyle=color;circle(c,Math.cos(a)*r*1.85,Math.sin(a)*r*.77,2);c.fill();
        c.restore();
      }
    }
    if(this.moving) {
      const { stops,ship,time }=this.moving;
      const legs=stops.length-1;
      const progress=clamp((now-time)/(legs===1?640:370),0,legs);
      const i=Math.min(legs-1,Math.floor(progress)),t=progress-i;
      const a=coords[stops[i]],b=coords[stops[i+1]];
      const x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;
      c.save();c.translate(x,y);c.rotate(Math.atan2(b.y-a.y,b.x-a.x));
      glow(c,-21,0,22,aqua,.6);
      hull(c,ship,50,dpr);c.restore();
      if(progress>=legs) this.moving=null;
    }
  }
  destroy() {
    this.observer.disconnect();cancelAnimationFrame(this.frame);
  }
}
