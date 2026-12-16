import { BattleResolution } from './resolution.js';
import { clamp, prefs } from '../ui/common.js';
import { TAU, asteroid, starLayer, hull, world, glow, circle } from '../ui/art.js';
import { BIOMES } from '../campaign/catalog.js';
import { WIDTH, HEIGHT, DEPLOY_ZONE } from '../../work/helm/helm.js';

const blue = '#70e6ff', red = '#ff8277', gold = '#ffc782';
const tint = unit => unit.side ? red : blue;
const scaleHull = {scout:3.6,frigate:4.1,cruiser:4.3,carrier:4.4,colony:4};
const engines = {scout:[0],frigate:[-.063,.063],cruiser:[-.125,0,.125],carrier:[-.15,0,.15],colony:[-.075,.075],warden:[-.122,0,.122]};
const lives = {shot:.2,hit:.34,ability:.45};
const screenDistance = (a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

export class Board {
  constructor(canvas,sim,config,handlers) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d');
    this.sim = sim;
    this.config = config;
    this.fx = [];
    this.smoke = new Map();
    this.resolution=new BattleResolution();
    this.dpr = 1; this.w = 0; this.h = 0;
    this.pointers = new Map();
    this.rocks = sim.rocks.map((r,i)=>asteroid(i));
    this.trails = sim.ships.map(()=>[]);
    this.radii = new Float32Array(sim.ships.length);
    this.drag = null;
    this.shake = 0;
    this.home();
    this.resize();
    this.observer = new ResizeObserver(()=>this.resize());
    this.observer.observe(canvas);
    this.handlers = handlers;
    this.controls();
  }
  home() { this.dirty=true; this.zoom = 1; this.cx = WIDTH/2; this.cy = HEIGHT/2; }
  frameAction() {
    const units=this.sim.ships.filter(u=>u.alive);
    if(!units.length || !this.scale) return;
    const bounds=key=>{
      const values=units.map(u=>u[key]);
      return [Math.min(...values),Math.max(...values)];
    };
    const [x1,x2]=bounds('x'),[y1,y2]=bounds('y');
    const xScale=(this.tall?this.h:this.w)/(x2-x1+330);
    const yScale=(this.tall?this.w:this.h)/(y2-y1+310);
    this.zoom=clamp(Math.min(xScale,yScale)/this.base,1,2.1);
    this.cx=(x1+x2)/2;
    this.cy=(y1+y2)/2;
    this.constrain();
  }
  setResolution(ratio) {
    this.dpr=ratio;
    this.canvas.width=Math.round(this.w*ratio);
    this.canvas.height=Math.round(this.h*ratio);
  }
  resize() {
    const box = this.canvas.getBoundingClientRect();
    this.w = box.width; this.h = box.height;
    if (!this.w || !this.h) return;
    this.maximum = Math.min(2,window.devicePixelRatio || 1);
    this.setResolution(this.maximum);
    this.tall = this.h > this.w;
    const pad = this.w<530 ? 7 : 12;
    const above = this.tall ? 35 : pad;
    this.base = this.tall ? Math.min((this.h-above)/WIDTH,(this.w-pad)/HEIGHT) : Math.min((this.w-pad)/WIDTH,(this.h-pad)/HEIGHT);
    this.stars = starLayer(this.w*this.dpr,this.h*this.dpr,this.config.seed);
    this.constrain();
  }
  get scale() { return this.base*this.zoom; }
  constrain() {
    this.dirty=true;
    const left = Math.min(WIDTH/2,(this.tall ? this.h : this.w)/2/this.scale);
    const above = Math.min(HEIGHT/2,(this.tall ? this.w : this.h)/2/this.scale);
    this.cx = clamp(this.cx,left,WIDTH-left);
    this.cy = clamp(this.cy,above,HEIGHT-above);
  }
  screen(p) {
    const x = (p.x-this.cx)*this.scale, y = (p.y-this.cy)*this.scale;
    return { x:this.w/2+(this.tall ? y : x),y:this.h/2+(this.tall ? -x : y) };
  }
  point(pos) {
    const x = (pos.x-this.w/2)/this.scale, y = (pos.y-this.h/2)/this.scale;
    return { x:this.cx+(this.tall ? -y : x),y:this.cy+(this.tall ? x : y) };
  }
  magnify(factor,pos = {x:this.w/2,y:this.h/2}) {
    const old = this.point(pos);
    this.zoom = clamp(this.zoom*factor,1,3.6);
    const after = this.point(pos);
    this.cx += old.x-after.x; this.cy += old.y-after.y;
    this.constrain();
  }
  pan(dx,dy) {
    this.cx -= (this.tall ? -dy : dx)/this.scale;
    this.cy -= (this.tall ? dx : dy)/this.scale;
    this.constrain();
  }
  reveal(unit) {
    if (!unit) return;
    const screen = this.screen(unit);
    if (screen.x<35 || screen.y<35 || screen.x>this.w-35 || screen.y>this.h-35) {
      this.cx = unit.x;this.cy = unit.y;this.constrain();
    }
  }
  // Keep keyboard positions in battlefield coordinates across rotations and
  // zoom. World X points up on a portrait display.
  steer(dx,dy,fine,spin=0) {
    if(this.drag || this.pinch) return;
    // An arrow can arrive after CSS layout but before ResizeObserver.
    if(Math.abs(this.w-this.canvas.clientWidth)>=1 || Math.abs(this.h-this.canvas.clientHeight)>=1) this.resize();
    const deploying=this.handlers.aim()==='deploy';
    const step=fine?10:50;
    const pin=this.pin??{x:deploying?DEPLOY_ZONE/2:this.cx,y:this.cy};
    pin.x=clamp(pin.x+(this.tall?-dy:dx)*step,20,(deploying?DEPLOY_ZONE:WIDTH)-20);
    pin.y=clamp(pin.y+(this.tall?dx:dy)*step,20,HEIGHT-20);
    if(spin) pin.heading=((pin.heading||0)+spin*Math.PI/(fine?36:8))%TAU;
    this.pin=pin;
    this.pointer=null;this.hover=null;
    this.canvas.focus({preventScroll:true});
    this.reveal(pin);
    this.dirty=true;
  }
  releasePin() {
    if(!this.pin) return;
    this.pin=null;this.dirty=true;
    this.handlers.onRelease?.();
  }
  hit(pos,touch) {
    let picked = null, nearest = Infinity;
    for (const unit of this.sim.ships.filter(u=>u.alive)) {
      const d = screenDistance(pos,this.screen(unit));
      if (d<Math.max(touch ? 23 : 15,unit.r*this.scale*1.7) && d<nearest) { nearest=d;picked=unit; }
    }
    return picked;
  }
  radarBounds() {
    const scale = this.w<600 ? .058 : .083;
    const width=(this.tall?HEIGHT:WIDTH)*scale,height=(this.tall?WIDTH:HEIGHT)*scale;
    const compact=this.h<390 && this.w>this.h;
    const top=Math.max(12,this.h-height-(compact?58:12));
    return {left:12,top,width,height,scale};
  }
  overRadar(p) {
    if (this.zoom<=1.12) return false;
    const {left,top,width,height}=this.radarBounds();
    return p.x>=left && p.x<=left+width && p.y>=top && p.y<=top+height;
  }
  jumpRadar(p) {
    const {left,top,scale}=this.radarBounds();
    const x=(p.x-left)/scale,y=(p.y-top)/scale;
    this.cx=this.tall?WIDTH-y:x;
    this.cy=this.tall?x:y;
    this.constrain();
  }
  controls() {
    const canvas = this.canvas;
    for(const type of ['pointerdown','pointerup','pointermove','pointerleave','pointercancel']) {
      canvas.addEventListener(type,()=>{this.dirty=true;},{passive:true});
    }
    const client = event=>{
      const b = canvas.getBoundingClientRect();
      return { x:event.clientX-b.left,y:event.clientY-b.top };
    };
    canvas.oncontextmenu = e=>e.preventDefault();
    canvas.onwheel = e=>{
      e.preventDefault(); this.magnify(Math.exp(-e.deltaY*.0014),client(e));
    };
    canvas.onpointerdown = event=>{
      this.releasePin();
      event.preventDefault();
      const p = client(event), touch = event.pointerType !== 'mouse';
      canvas.setPointerCapture(event.pointerId);
      this.pointers.set(event.pointerId,p);
      if (this.pointers.size >= 2) { this.drag = null; this.pinch = true;return; }
      if(this.overRadar(p)) {
        this.drag={radar:true,pos:p};
        this.jumpRadar(p);
        return;
      }
      this.drag = { start:p,pos:p,unit:this.hit(p,touch),button:event.button,touch,
        shift:event.shiftKey,additive:event.shiftKey || event.ctrlKey || event.metaKey, moved:false };
    };
    canvas.onpointermove = event=>{
      this.releasePin();
      const p = client(event), old = this.pointers.get(event.pointerId);
      if (!old) {
        this.pointer = event.pointerType==='mouse'?p:null;
        this.hover = event.pointerType === 'mouse' && !this.overRadar(p) ? this.hit(p,false) : null;
        canvas.style.cursor = this.overRadar(p) ? 'move' : this.hover ? 'pointer' : 'crosshair';
        return;
      }
      this.pointers.set(event.pointerId,p);
      if (this.pinch) {
        const other = [...this.pointers].find(([id])=>id!==event.pointerId)?.[1];
        if (other) {
          this.magnify(screenDistance(p,other)/Math.max(1,screenDistance(old,other)),{x:(old.x+other.x)/2,y:(old.y+other.y)/2});
          this.pan((p.x-old.x)/2,(p.y-old.y)/2);
        }
        return;
      }
      if (!this.drag) return;
      const d = this.drag;
      if (d.radar) {this.jumpRadar(p);return;}
      d.pos = p;
      // A thumb can shift while lifting. Require a deliberate drag to
      // redirect ships, especially when the whole fleet starts selected.
      const threshold=d.touch ? (d.unit && !d.unit.side ? 22 : 11) : 5;
      if (screenDistance(p,d.start) > threshold) d.moved = true;
      if (d.moved && (d.button === 1 || (d.touch && !d.unit && !this.handlers.aim()))) {
        d.panning = true;
        this.pan(p.x-old.x,p.y-old.y);
      }
    };
    canvas.onpointerup = event=>{
      const d = this.drag;
      this.pointers.delete(event.pointerId);
      if (!this.pointers.size) this.pinch = false;
      this.drag = null;
      if (!d || d.radar || d.panning || d.button === 1) return;
      const p = client(event), start = this.point(d.start), end = this.point(p);
      const aim=this.handlers.aim(), append=d.shift || event.shiftKey;
      if (d.moved && d.button === 2) {
        this.handlers.ground(start,Math.atan2(end.y-start.y,end.x-start.x),append);
      } else if ((aim==='move'||aim==='attackMove'||aim==='deploy') && (!d.moved || d.touch)) {
        // Explicit movement keeps the current selection even near a hull.
        this.handlers.ground(end,undefined,append);
      } else if (d.moved && d.touch) {
        if (aim) {
          const target=this.hit(p,true);
          if (target) this.handlers.tap(target,false,false);
          else this.handlers.ground(end);
        } else if (d.unit?.alive && !d.unit.side) {
          const single=this.dragOverride(d);
          if(single) this.handlers.select([single.id]);
          this.handlers.ground(end);
        }
      } else if (d.moved) {
        const x = Math.min(start.x,end.x), y = Math.min(start.y,end.y);
        const ids = this.sim.ships.filter(u=>!u.side && u.alive && u.x>=x && u.y>=y &&
          u.x<=Math.max(start.x,end.x) && u.y<=Math.max(start.y,end.y)).map(u=>u.id);
        if (ids.length) this.handlers.select(ids,d.additive);
      } else if (d.unit?.alive) this.handlers.tap(d.unit,d.additive,d.button===2,append);
      else this.handlers.ground(end,undefined,append);
    };
    canvas.onpointercancel = e=>{
      this.pointers.delete(e.pointerId);this.drag=null;if (!this.pointers.size) this.pinch=false;
    };
    canvas.onpointerleave = ()=>{ this.hover = null;this.pointer=null; };
  }
  // A direct drag on an unselected friendly takes over that individual on
  // release. Until then preview the same temporary choice without changing
  // the actual selection, so a pinch or pointer cancellation is harmless.
  dragOverride(d=this.drag) {
    if (!d?.moved || !d.touch || d.button===2 || d.panning || !this.handlers.preview ||
        this.handlers.aim() || !d.unit?.alive || d.unit.side || this.handlers.selected(d.unit.id)) return null;
    return d.unit;
  }
  update(events) {
    for (const event of events) {
      if (event.type === 'destroy' && prefs.shake && !prefs.reduced) this.shake = 4;
      const fx={...event,life:lives[event.type] ?? 1.6};
      if(event.type==='hit') {
        const source=this.sim.ships[event.source];
        fx.angle=Math.atan2(source.y-event.y,source.x-event.x);
      }
      this.fx.push(fx);
    }
    this.fx = this.fx.filter(f=>f.time + f.life > this.sim.time).slice(-360);
    for (const unit of this.sim.ships) {
      const trail = this.trails[unit.id];
      if (unit.alive && (!trail.length || screenDistance(unit,trail.at(-1)) >= 8)) trail.push({x:unit.x,y:unit.y,t:this.sim.time});
      while (trail.length && this.sim.time - trail[0].t > .95) trail.shift();
    }
  }
  render(now,selected,aim,moving=false) {
    if (!this.w || !this.h) return;
    const ratio=this.resolution.sample(now,moving,this.maximum,prefs.resolution);
    if(ratio!==this.dpr) this.setResolution(ratio);
    const { c,w,h,dpr,scale:sc } = this;
    const single=this.dragOverride();
    if(single) selected=new Set([single.id]);
    this.detail=selected.size>0 && selected.size<=6 &&
      (selected.size===1 || this.sim.ships.some(u=>u.alive && !u.side && !selected.has(u.id)));
    this.dirty=false;
    this.now = prefs.reduced ? 0 : now*.001;
    c.setTransform(dpr,0,0,dpr,0,0);
    c.clearRect(0,0,w,h);
    c.drawImage(this.stars,0,0,w,h);
    const radius = Math.max(w,h)*.29;
    const px = w-.35*radius - (this.cx-800)*.055, py = h+radius*.29-(this.cy-500)*.05;
    c.globalAlpha = .26;
    glow(c,px,py,radius*1.3,BIOMES[this.config.biome].color);
    world(c,this.config.biome,px,py,radius,dpr);
    c.globalAlpha = 1;
    c.save();c.translate(w/2,h/2);
    if (this.shake>.1 && !prefs.reduced) {
      c.translate(Math.sin(now*.08)*this.shake,Math.cos(now*.11)*this.shake);
      this.shake *= .84;
    }
    if (this.tall) c.rotate(-Math.PI/2);
    c.scale(sc,sc);c.translate(-this.cx,-this.cy);
    const k = 1/sc;
    c.lineWidth = k*.55;
    c.strokeStyle = '#afceea15';c.beginPath();
    for (let x=0;x<=WIDTH;x+=100) { c.moveTo(x,0);c.lineTo(x,HEIGHT); }
    for (let y=0;y<=HEIGHT;y+=100) { c.moveTo(0,y);c.lineTo(WIDTH,y); }
    c.stroke();
    c.strokeStyle='#8da7c142';c.lineWidth=k;
    c.setLineDash([5*k,9*k]);c.strokeRect(0,0,WIDTH,HEIGHT);c.setLineDash([]);
    if(aim==='deploy') {
      const zone=c.createLinearGradient(0,0,DEPLOY_ZONE,0);
      zone.addColorStop(0,'#52cfec12');zone.addColorStop(1,'#52cfec45');
      c.fillStyle=zone;c.fillRect(0,0,DEPLOY_ZONE,HEIGHT);
      c.strokeStyle=blue;c.lineWidth=k*1.4;c.setLineDash([6*k,5*k]);
      c.strokeRect(0,0,DEPLOY_ZONE,HEIGHT);
      c.setLineDash([]);
    }
    for (const [i,rock] of this.sim.rocks.entries()) {
      const {x,y,r} = rock;
      glow(c,x+r*.2,y+r*.3,r*1.7,'#00030b',.94);
      c.drawImage(this.rocks[i],x-r*1.2,y-r*1.2,r*2.4,r*2.4);
    }
    for (const [i,p] of this.sim.points.entries()) this.relay(p,i,k);
    if (this.hover?.alive || selected.size === 1) {
      const u = this.hover?.alive ? this.hover : this.sim.ships[[...selected][0]];
      if (u?.alive) {
        c.lineWidth=k;c.strokeStyle=tint(u)+'55';c.fillStyle=tint(u)+'08';
        c.setLineDash([7*k,7*k]);circle(c,u.x,u.y,u.range);c.fill();c.stroke();c.setLineDash([]);
      }
    }
    for (const u of this.sim.ships) {
      if (!u.alive) continue;
      const trail = this.trails[u.id];
      if (trail.length >= 2 && !prefs.reduced) {
        c.lineCap = 'round';
        for (let i=1;i<trail.length;i++) {
          const f = 1-(this.sim.time-trail[i].t)/.95;
          c.strokeStyle = tint(u);c.globalAlpha = f*f*.3;
          c.lineWidth = Math.max(.25,u.r*f*.29);
          c.beginPath();c.moveTo(trail[i-1].x,trail[i-1].y);c.lineTo(trail[i].x,trail[i].y);c.stroke();
        }
        c.globalAlpha=1;
      }
      if ((this.config.duel || !u.side) && u.order !== 'auto' && u.order !== 'hold') this.path(u,k,selected.has(u.id));
    }
    this.waypoints(selected,k);
    // Draw the inspected ship on top. Nearby ships use shield and hull
    // arcs so one crew's health bars cannot settle on a neighbor's deck.
    const top=this.hover?.alive?this.hover:selected.size===1?this.sim.ships[selected.values().next().value]:null;
    for (const u of this.sim.ships) if (u.alive && u!==top) this.unit(u,k,selected.has(u.id));
    if(top?.alive) this.unit(top,k,selected.has(top.id),true);
    this.plan(aim,k,selected,!!single);
    for (const effect of this.fx) this.effect(effect,k);
    if (this.detail) this.brackets(selected,k);
    c.restore();
    const mark=this.handlers.lesson?.();
    if(mark) this.pointerMark(mark);
    this.cursor();
    if (this.zoom>1.12) this.radar();
    if (this.pin) this.pinMark();
  }
  // A small wing needs a consistent mark above bright impacts and body bars.
  // Keep the brackets upright when the phone rotates the play field.
  brackets(selected,k) {
    const c=this.c;
    c.save();
    c.lineJoin='round';c.lineCap='round';
    for (const id of selected) {
      const u=this.sim.ships[id];
      if(!u?.alive) continue;
      const x=Math.max(7,this.radii[id]/k+2), h=clamp(x*.41,2.8,10);
      c.save();c.translate(u.x,u.y);
      if (this.tall) c.rotate(Math.PI/2);
      c.scale(k,k);c.beginPath();
      for(const side of [-1,1]) {
        c.moveTo(side*(x-2.5),-h-2);c.lineTo(side*x,-h);
        c.lineTo(side*x,h);c.lineTo(side*(x-2.5),h+2);
      }
      c.strokeStyle='#031020';c.lineWidth=4.3;c.stroke();
      c.strokeStyle=u.side?'#ffe6db':'#caffff';c.lineWidth=2;c.stroke();
      c.restore();
    }
    c.restore();
  }
  pointerMark(mark) {
    const {x,y}=this.screen(mark);
    const c=this.c;
    const radius=Math.max(17,mark.r*this.scale*(mark.id==null ? .86:1.7))+4+1.5*Math.cos(4*this.now);
    c.save();c.translate(x,y);
    c.lineJoin='round';
    for(let i=0;i<4;i++) {
      c.rotate(Math.PI/2);
      c.beginPath();
      c.moveTo(-5,-radius-6);c.lineTo(0,-radius);c.lineTo(5,-radius-6);
      c.strokeStyle='#060e1e';c.lineWidth=4;c.stroke();
      c.strokeStyle=gold;c.lineWidth=2.4;c.stroke();
    }
    c.restore();
  }
  waypoints(selected,k) {
    if(!this.handlers.route || !selected.size) return;
    const edges=new Map(), c=this.c;
    // Flight slots are assigned at dispatch. Connect formation centers
    // for future legs and draw a shared leg just once for each group.
    for (const id of selected) {
      const u=this.sim.ships[id];
      if(!u?.alive) continue;
      let prev=null;
      for (const [i,leg] of this.handlers.route(id).entries()) {
        const end=leg.command==='focus'?this.sim.ships[leg.target]:leg;
        if(!end || end.alive===false) break;
        if(!edges.has(leg))edges.set(leg,{links:new Map(),end,index:i+1});
        const edge=edges.get(leg);
        edge.index=Math.max(edge.index,i+1);
        if(!edge.links.has(prev))edge.links.set(prev,{x:0,y:0,n:0});
        const origin=edge.links.get(prev);
        const start=prev || (u.order==='hold'?u:{x:u.tx,y:u.ty});
        origin.x+=start.x;origin.y+=start.y;origin.n++;
        prev=end;
      }
    }
    if(!edges.size)return;
    c.save();
    c.lineWidth=1.7*k;
    for (const [leg,{links,end}] of edges) {
      c.strokeStyle=leg.command==='focus'?red:gold;
      c.setLineDash([3*k,5*k]);c.lineDashOffset=-this.now*10*k;
      for(const start of links.values()) {
        const x=start.x/start.n,y=start.y/start.n;
        c.beginPath();c.moveTo(x,y);c.lineTo(end.x,end.y);c.stroke();
        c.setLineDash([]);
        if(Math.hypot(x-end.x,y-end.y)>30*k){
          c.save();c.translate(x*.45+end.x*.55,y*.45+end.y*.55);
          c.rotate(Math.atan2(end.y-y,end.x-x));
          c.beginPath();c.moveTo(-4*k,-4*k);c.lineTo(k,0);c.lineTo(-4*k,4*k);c.stroke();
          c.restore();
        }
        c.setLineDash([3*k,5*k]);
      }
    }
    c.setLineDash([]);
    for (const [leg,{end,index}] of edges) {
      const radius=9*k, focused=leg.command==='focus', color=focused?red:gold;
      c.save();c.translate(end.x,end.y);
      if (this.tall) c.rotate(Math.PI/2);
      if(focused || this.sim.points.some(p=>screenDistance(end,p)<15*k)) c.translate(17*k,-18*k);
      c.lineWidth=1.3*k;
      c.fillStyle='#0b1724';c.strokeStyle=color;
      circle(c,0,0,radius);c.fill();c.stroke();
      c.fillStyle=color;c.font=`600 ${11*k}px Space, sans-serif`;
      c.textAlign='center';c.textBaseline='middle';c.fillText(String(index),0,.5*k);
      c.restore();
    }
    c.restore();
  }
  plan(aim,k,recipients,override) {
    const d=this.drag,c=this.c;
    if (!this.handlers.preview || d?.radar || d?.panning || this.pinch) return;
    const facing=d?.button===2 && d.moved;
    const gesture=d?.touch && d.moved;
    if(d?.moved && !facing && (!gesture || (!aim && (!d.unit?.alive || d.unit.side)))) return;
    if (!facing && !gesture && !this.pin && !['move','attackMove','deploy'].includes(aim)) return;
    const anchor=facing?d.start:d?.pos || this.pointer;
    if(!this.pin && (!anchor || this.overRadar(anchor))) return;
    const from=this.pin || this.point(anchor);
    const to=facing && this.point(d.pos);
    const heading=facing?Math.atan2(to.y-from.y,to.x-from.x):this.pin?.heading;
    const slots=this.handlers.preview(from,heading,recipients);
    const append=!override && (d?.shift || this.handlers.queueing?.()) && aim!=='deploy';
    const color=aim==='attackMove'||append?gold:blue;
    c.save();c.strokeStyle=color;c.lineWidth=k;
    for (const slot of slots) {
      const u=this.sim.ships[slot.id];
      c.globalAlpha=.48;c.setLineDash([4*k,5*k]);
      const end=append ? this.handlers.route?.(u.id).at(-1):null;
      const from=end?.command==='focus'?this.sim.ships[end.target]:end || (append && ['move','attackMove','regroup'].includes(u.order)?{x:u.tx,y:u.ty}:u);
      c.beginPath();c.moveTo(from.x,from.y);c.lineTo(slot.x,slot.y);c.stroke();
      c.globalAlpha=1;c.setLineDash([]);
      c.save();c.translate(slot.x,slot.y);c.rotate(slot.heading);
      const r=Math.max(u.r*1.2,6*k);
      c.beginPath();c.moveTo(r,0);c.lineTo(-r*.8,-r*.73);
      c.lineTo(-r*.42,0);c.lineTo(-r*.8,r*.73);c.closePath();
      c.fillStyle=color+'63';c.fill();c.stroke();
      c.restore();
    }
    if (!slots.length && aim==='deploy') {
      c.strokeStyle=red;circle(c,from.x,from.y,10*k);c.stroke();
      c.beginPath();c.moveTo(from.x-7*k,from.y+7*k);c.lineTo(from.x+7*k,from.y-7*k);c.stroke();
    }
    c.restore();
  }
  relay(p,index,k) {
    const c = this.c, color = p.owner < 0 ? gold : p.owner ? red : blue;
    c.save();c.translate(p.x,p.y);
    if (this.tall) c.rotate(Math.PI/2);
    glow(c,0,0,p.r*1.33,color,.15);
    c.fillStyle = color+'0e'; c.strokeStyle = color+'99';c.lineWidth=k;
    circle(c,0,0,p.r);c.fill();c.stroke();
    c.setLineDash([3*k,6*k]);circle(c,0,0,p.r-7*k);c.stroke();c.setLineDash([]);
    if (p.progress) {
      c.strokeStyle=p.progress<0 ? red:blue;c.lineWidth=3*k;
      c.beginPath();c.arc(0,0,p.r,-TAU*.25,TAU*(Math.abs(p.progress)-.25));c.stroke();
    }
    c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';
    c.font=`600 ${Math.min(37,16*k)}px Space`;
    c.fillText(String.fromCharCode(65+index),0,0);
    c.rotate(Math.PI/4);c.strokeStyle=color;c.lineWidth=k;
    const r = Math.min(27,13*k);c.strokeRect(-r,-r,2*r,2*r);
    c.rotate(this.now*.04);
    for (let i=0;i<4;i++) { c.rotate(Math.PI/2);c.fillRect(-3*k,p.r-1.5*k,6*k,3*k); }
    c.restore();
  }
  path(u,k,selected) {
    const c = this.c;
    const dest = u.focus >= 0 ? this.sim.ships[u.focus] : {x:u.tx,y:u.ty};
    if (!dest || screenDistance(dest,u)<10) return;
    const color = ['focus','attackMove'].includes(u.order) ? red : u.order==='retreat' ? gold : blue;
    c.save();c.globalAlpha = selected ? .84 : .35;
    c.strokeStyle=color;c.lineWidth=1.4*k;c.setLineDash([6*k,5*k]);c.lineDashOffset=-this.now*14*k;
    c.beginPath();c.moveTo(u.x,u.y);c.lineTo(dest.x,dest.y);c.stroke();c.setLineDash([]);
    if(selected && this.detail && u.focus<0 && screenDistance(u,dest)>18*k) {
      // Point into the assigned slot along the route, keeping the same
      // footprint as the formation preview on compact screens.
      c.translate(dest.x,dest.y);c.rotate(Math.atan2(dest.y-u.y,dest.x-u.x));
      const r=clamp(u.r/k*.62,5.7,9)*k;
      c.lineJoin='round';c.globalAlpha=1;
      c.beginPath();c.moveTo(r,0);c.lineTo(-.78*r,-.74*r);
      c.lineTo(-.36*r,0);c.lineTo(-.78*r,.74*r);c.closePath();
      c.fillStyle='#081626';c.fill();
      c.lineWidth=3.5*k;c.strokeStyle='#041020';c.stroke();
      c.lineWidth=1.6*k;c.strokeStyle=color;c.stroke();
    } else {
      circle(c,dest.x,dest.y,(u.focus>=0 ? 14:4)*k);c.stroke();
    }
    c.restore();
  }
  unit(u,k,selected,inspected=false) {
    const c = this.c, color = tint(u);
    const dense=this.sim.ships.length>15 && this.scale<.42;
    const minSize=(u.type==='scout'?23:29)*(dense?.71:1);
    const nominal=Math.max(u.r*scaleHull[u.type],minSize*k);
    let room=Infinity;
    for (const v of this.sim.ships) {
      if(v===u || !v.alive)continue;
      const dx=u.x-v.x,dy=u.y-v.y;
      const weight=2*u.r/(u.r+v.r);
      room=Math.min(room,(dx*dx+dy*dy)*weight*weight);
    }
    room=Math.sqrt(room);
    const crowded=room<nominal+14*k || dense && this.h<320;
    const d=inspected?nominal:clamp(room*.85,nominal*.68,nominal);
    const vessel = u.owner===4 && u.type==='frigate' ? 'warden':u.type;
    const r = d*.55;
    this.radii[u.id]=r;
    c.save();c.translate(u.x,u.y);
    glow(c,0,0,r*1.7,'#030814',.85);
    if (u.abilityDuration > 0) {
      const range = ['carrier','colony'].includes(u.type) ? 200 : r*1.06;
      c.fillStyle=color+'15';c.strokeStyle=gold+'bc';c.lineWidth=k;
      circle(c,0,0,range);c.fill();c.stroke();
      if (range===200) {
        c.strokeStyle=gold+'66';circle(c,0,0,r*1.12+Math.sin(this.now*5)*3);c.stroke();
      }
    }
    c.save(); c.rotate(u.heading);
    const lit = selected || u === this.hover;
    if (selected && this.detail && crowded && !inspected) {
      c.fillStyle=color+'29';circle(c,0,0,r);c.fill();
    }
    if (lit && (!crowded || inspected)) {
      c.lineWidth=k*1.2;c.strokeStyle=color;
      c.fillStyle=color+'13';circle(c,0,0,r);c.fill();
      for (let i=0;i<4;i++) {
        c.beginPath();c.arc(0,0,r,i*Math.PI*.5+.14,(i+1)*Math.PI*.5-.14);c.stroke();
      }
    }
    const throttle = Math.min(1,Math.hypot(u.vx,u.vy)/Math.max(1,u.speed));
    const length = d*(.08 + throttle*(.39 + .04*Math.sin(this.now*25+u.id)));
    const rear = -d*.44;
    c.globalCompositeOperation='lighter';
    for (const offset of engines[vessel]) {
      const y = d*offset, grad = c.createLinearGradient(rear,y,rear-length,y);
      grad.addColorStop(0,'#ecffff');grad.addColorStop(.31,color);grad.addColorStop(1,color+'00');
      c.fillStyle=grad;
      c.beginPath();c.moveTo(rear,y-d*.05);c.lineTo(rear-length*.97,y);c.lineTo(rear,y+d*.05);c.fill();
      glow(c,rear,y,length*.46+2,color,.5);
    }
    c.globalCompositeOperation='source-over';
    hull(c,vessel,d,this.scale*this.dpr,u.side && vessel !== 'warden' ? '#e5463d6e' : null);
    c.fillStyle=color;
    if(!crowded || inspected) {
      c.beginPath();c.moveTo(r+5*k,0);c.lineTo(r-1*k,-3*k);c.lineTo(r-1*k,3*k);c.fill();
    }
    c.restore();
    if (this.tall) c.rotate(Math.PI/2);
    c.scale(k,k);
    if(crowded && !inspected) {
      const radius=Math.max(5.5,r/k);
      const arc=(start,fraction,tint)=>{
        c.lineCap='round';
        c.beginPath();c.arc(0,0,radius,start,start+Math.PI*.8);
        c.strokeStyle='#020a13d4';c.lineWidth=3;c.stroke();
        if(fraction<=0)return;
        c.beginPath();c.arc(0,0,radius,start,start+Math.PI*.8*fraction);
        c.strokeStyle=tint;c.lineWidth=selected ? 2:1.5;c.stroke();
      };
      arc(1.1*Math.PI,u.shield/Math.max(1,u.maxShield),u.side?'#ffd2b1':'#95d1ff');
      arc(.1*Math.PI,u.hp/u.maxHp,u.hp/u.maxHp<.3?gold:color);
      if((selected && !this.detail) || u.side) {
        c.fillStyle=color;
        const y=-(radius+1);
        if(u.side) {
          c.beginPath();c.moveTo(0,y-1);c.lineTo(3,y-5);c.lineTo(-3,y-5);c.fill();
        } else c.fillRect(-2,y-3,4,2);
      }
      c.restore();return;
    }
    const size = Math.max(dense?13:22,Math.min(50,d/k*.78));
    const top = Math.round(r/k)+(dense?2:6);
    c.fillStyle='#030912e0';c.fillRect(-size/2-2,top-1,size+4,8);
    c.fillStyle='#344557';c.fillRect(-size/2,top,size,2);c.fillRect(-size/2,top+3,size,3);
    c.fillStyle='#96cdff';c.fillRect(-size/2,top,size*u.shield/Math.max(1,u.maxShield),2);
    c.fillStyle=u.hp/u.maxHp < .3 ? gold : color;c.fillRect(-size/2,top+3,size*u.hp/u.maxHp,3);
    if (u.side) {
      c.beginPath();c.moveTo(0,-top-2);c.lineTo(-4,-top-7);c.lineTo(4,-top-7);c.fill();
    }
    if (u === this.hover) {
      c.font='500 12px DM';c.textBaseline='middle';c.textAlign='center';
      const text = u.name+'  ·  '+Math.ceil(u.hp)+'/'+u.maxHp+' hull · '+Math.ceil(u.shield)+' shield';
      const width=Math.min(c.measureText(text).width,this.w-32);
      const p=this.screen(u);
      const x=clamp(p.x,width/2+12,this.w-width/2-12)-p.x, y=p.y<top+68 ? top+24 : -top-22;
      c.fillStyle='#040b15f0';c.fillRect(x-width/2-7,y-12,width+14,24);
      c.fillStyle=color;c.fillText(text,x,y,width);
    }
    c.restore();
  }
  effect(v,k) {
    const c = this.c, elapsed = this.sim.time-v.time, t = clamp(elapsed/v.life,0,1);
    const color = v.side ? '#ff7451' : '#54ddff';
    c.save();c.globalCompositeOperation='lighter';
    c.globalAlpha = 1-t;
    if (v.type === 'shot') {
      const len = Math.min(1,t*3.3+.22);
      const x = v.x+(v.tx-v.x)*len, y = v.y+(v.ty-v.y)*len;
      const gradient = c.createLinearGradient(v.x,v.y,x,y);
      gradient.addColorStop(0,color+'58'); gradient.addColorStop(.8,color);gradient.addColorStop(1,'#ffffff');
      c.lineWidth=2.2*k;c.strokeStyle=gradient;
      c.beginPath();c.moveTo(v.x,v.y);c.lineTo(x,y);c.stroke();
      c.strokeStyle=color+'35';c.lineWidth=7*k;c.stroke();
      glow(c,x,y,8*k,color,.7);
    } else if (v.type === 'hit') {
      // React on the side of the hull facing the incoming pulse. Avoid
      // painting an expanding disk over the entire cluster.
      const radius=clamp(this.radii[v.target]*.78,5*k,21*k);
      const offset=prefs.reduced?0:5*t*k;
      c.translate(v.x,v.y);c.rotate(v.angle);
      glow(c,radius,0,radius*.8+4*k,color,.65);
      c.strokeStyle=color;c.lineWidth=2*k;
      c.beginPath();c.arc(0,0,radius+offset,-.87,.87);c.stroke();
      if(!prefs.reduced) {
        c.lineWidth=k;c.strokeStyle='#fff2df';c.beginPath();
        for (const i of [-1,1]) {
          c.moveTo(radius+offset,i*(k+offset));
          c.lineTo(radius+offset+2*k,i*(5*k+offset*2));
        }
        c.stroke();
      }
    } else if (v.type === 'ability') {
      // A short accent follows the hull. Keep the persistent support radius.
      const u=this.sim.ships[v.source];
      if (u.alive) {
        const radius=this.radii[u.id]+(prefs.reduced ? 5 : 4+12*t)*k;
        c.strokeStyle=gold;c.lineWidth=2*k;
        for(let i=0;i<3;i++) {
          const a=TAU*i/3;
          c.beginPath();c.arc(u.x,u.y,radius,a-.32,a+.32);c.stroke();
        }
      }
    } else if (v.type === 'destroy') {
      const r = 96*(1-Math.pow(1-t,4));
      glow(c,v.x,v.y,15+r,'#ff6629',1-t);glow(c,v.x,v.y,8+r*.53,'#ffe0a3',1-t);
      c.strokeStyle='#ffae72'+(t<.35 ? 'ab' : '35');c.lineWidth=1.4*k;
      circle(c,v.x,v.y,5+r*1.14);c.stroke();
      for (let i=0;i<26;i++) {
        const a=i*2.4+v.source, rr=r*(.26+(i*13%17)/17)*1.36;
        c.fillStyle=i%3 ? '#ffb859':'#fff5ce';
        c.fillRect(v.x+Math.cos(a)*rr,v.y+Math.sin(a)*rr,k*2,k*2);
      }
    } else {
      c.strokeStyle = color;
      c.lineWidth=2*k;circle(c,v.x,v.y,17+81*Math.sqrt(t));c.stroke();
    }
    c.restore();
  }
  pinMark() {
    const {x,y}=this.screen(this.pin);
    const c=this.c;
    c.save();c.translate(x,y);
    c.strokeStyle='#07131fe6';c.lineWidth=4;
    c.beginPath();c.arc(0,0,10,0,TAU);
    for(let i=0;i<4;i++) {
      c.moveTo(5,0);c.lineTo(17,0);c.rotate(Math.PI/2);
    }
    c.stroke();c.lineWidth=1.5;c.strokeStyle=gold;c.stroke();
    if(this.pin.heading!=null) {
      c.rotate(this.pin.heading-(this.tall?Math.PI/2:0));
      c.beginPath();c.moveTo(26,0);c.lineTo(16,-5);c.lineTo(16,5);
      c.fillStyle=gold;c.fill();
    }
    c.restore();
  }
  cursor() {
    const c = this.c, d=this.drag;
    if (!d?.moved || d.panning) return;
    const {start:a,pos:b} = d;
    c.fillStyle='#75e6ff21';c.strokeStyle=blue;c.lineWidth=1.2;
    if (d.button === 2 || d.touch) {
      const ang = Math.atan2(b.y-a.y,b.x-a.x);
      c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();
      c.save();c.translate(b.x,b.y);c.rotate(ang);c.beginPath();
      c.moveTo(-12,6);c.lineTo(0,0);c.lineTo(-12,-6);c.stroke();c.restore();
      circle(c,a.x,a.y,8);c.stroke();
    } else {
      c.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);c.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);
    }
  }
  radar() {
    const { c,w,h,tall } = this;
    const {left,top,width,height,scale}=this.radarBounds();
    c.save();c.translate(left,top);c.fillStyle='#030a14bf';c.fillRect(0,0,width,height);
    c.strokeStyle='#92b2ca58';c.lineWidth=1;c.strokeRect(0,0,width,height);
    const xy = p=>tall ? [p.y*scale,(WIDTH-p.x)*scale] : [p.x*scale,p.y*scale];
    for (const u of this.sim.ships.filter(u=>u.alive)) {
      const [x,y]=xy(u);c.fillStyle=tint(u);c.fillRect(x-1,y-1,3,3);
    }
    const [x,y]=xy({x:this.cx,y:this.cy}), rectW=Math.min(width,w/this.scale*scale),rectH=Math.min(height,h/this.scale*scale);
    c.strokeStyle='#bce9ff'; c.strokeRect(x-rectW/2,y-rectH/2,rectW,rectH);
    c.restore();
  }
  destroy() { this.observer.disconnect(); }
}
