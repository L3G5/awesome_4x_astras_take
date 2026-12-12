import { randomSource } from '../campaign/atlas.js';

export const TAU = 2*Math.PI;
const source = name => {
  const img = new Image();
  const local=document.getElementById('sheet-'+name)?.textContent;
  img.src = local || new URL('art/'+name+'.webp',document.baseURI).href;
  if(local) document.documentElement.style.setProperty('--sheet-'+name,'url('+local+')');
  img.decoding = 'async';
  return img;
};
const worlds = source('worlds'), ships = source('ships');
const sheets = new Map();
const nextSize = value=>value <= 48 ? 64 : value <= 100 ? 128 : value <= 208 ? 256 : 512;
const hulls = ['scout','frigate','cruiser','carrier','colony','warden'];

export function surface(w,h=w) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  return canvas;
}

function cell(sheet,id,size,tint) {
  if (!sheet.complete || !sheet.naturalWidth) return null;
  const key = (sheet === ships ? 's':'p')+id+'-'+size+'-'+tint;
  if (sheets.has(key)) return sheets.get(key);
  const canvas = surface(size);
  const c = canvas.getContext('2d');
  c.imageSmoothingQuality = 'high';
  c.drawImage(sheet,(id%3)*512,Math.floor(id/3)*512,512,512,0,0,size,size);
  if (tint) {
    c.globalCompositeOperation='source-atop';
    c.fillStyle = tint;
    c.fillRect(0,0,size,size);
  }
  sheets.set(key,canvas);
  return canvas;
}

export function glow(c,x,y,r,color,power = 1) {
  const grad = c.createRadialGradient(x,y,0,x,y,r);
  grad.addColorStop(0,color);grad.addColorStop(1,color.slice(0,7)+'00');
  const alpha = c.globalAlpha;
  c.globalAlpha = alpha*power;
  c.fillStyle = grad;c.fillRect(x-r,y-r,r*2,r*2);
  c.globalAlpha = alpha;
}
export function circle(c,x,y,r) {
  c.beginPath(); c.arc(x,y,r,0,TAU);
}
export function world(c,id,x,y,r,scale=1) {
  const d = r*2.23;
  const img = cell(worlds,id,nextSize(d*scale),null);
  if (img) c.drawImage(img,x-d/2,y-d/2,d,d);
  else { c.fillStyle = '#436788'; circle(c,x,y,r); c.fill(); }
}
export function hull(c,type,d,scale=1,tint=null) {
  const img = cell(ships,hulls.indexOf(type),nextSize(d*scale),tint);
  const width = d*(type === 'scout' ? 1.15 : 1);
  if (img) c.drawImage(img,-width*.5,-width*.49,width,width);
  else {
    c.fillStyle = '#a2c8de';
    c.beginPath(); c.moveTo(d*.5,0);c.lineTo(-d*.4,d*.22);c.lineTo(-d*.4,-d*.22);c.fill();
  }
}

export function starLayer(width,height,seed = 'reach') {
  const sky = surface(width,height);
  const c = sky.getContext('2d');
  const rng = randomSource(seed);
  for (let i=0;i<width*height/1800;i++) {
    const x = rng()*width, y = rng()*height;
    const radius = .25+rng()**6*1.12;
    const color = ['#afdcff','#87b6fc','#ffffff','#f5dabb'][Math.floor(rng()*4)];
    c.globalAlpha = .22+rng()*.62;
    if (radius>1.1) glow(c,x,y,radius*5,color,.25);
    c.fillStyle=color;circle(c,x,y,radius);c.fill();
  }
  return sky;
}

// Generate faceted, relief-shaded rock sprites once per field. Their rim
// follows the same radius as collision and occlusion in the tactical board.
export function asteroid(seed) {
  const canvas = surface(300);
  const c = canvas.getContext('2d');
  const rng = randomSource('rock'+seed);
  c.translate(150,150);
  const center = { x:(rng()-.5)*43,y:(rng()-.5)*43,z:116 };
  const edges = 16;
  const mesh = [[center]];
  for (let layer=1;layer<=4;layer++) {
    mesh.push(Array.from({length:edges},(_,i)=>{
      const a = (i+.32*(layer%2)+(rng()-.5)*.36)*TAU/edges;
      const r = 30*layer+(rng()-.5)*21;
      return { x:Math.cos(a)*r,y:Math.sin(a)*r,z:Math.sqrt(Math.max(0,126**2-r*r))+(rng()-.5)*30-12 };
    }));
  }
  function face(a,b,d) {
    const ax = a.x-b.x, ay = a.y-b.y, az = a.z-b.z;
    const dx = d.x-b.x, dy = d.y-b.y, dz = d.z-b.z;
    const x = ay*dz-az*dy, y = az*dx-ax*dz, z = ax*dy-ay*dx;
    const light = (x*-.56+y*-.7+z*.38)*Math.sign(z)/Math.max(1,Math.hypot(x,y,z));
    const k = Math.round(35+Math.max(0,light)*115+rng()*15);
    c.fillStyle = c.strokeStyle = `rgb(${k},${k+4},${k+11})`;
    c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.lineTo(d.x,d.y);c.closePath();c.fill();c.stroke();
  }
  for (let layer=1;layer<mesh.length;layer++) {
    for (let j=0;j<edges;j++) {
      const lower = mesh[layer-1], upper = mesh[layer], k = (j+1)%edges;
      face(lower[j%lower.length],upper[j],upper[k]);
      if (layer>1) face(lower[j],lower[k],upper[k]);
    }
  }
  c.globalCompositeOperation = 'source-atop';
  for (let i=0;i<4700;i++) {
    c.fillStyle = rng()<.5?'#0b13222a':'#d7d8e215';
    c.fillRect(rng()*260-130,rng()*260-130,rng()*5+1,rng()*5+1);
  }
  const shadow = c.createLinearGradient(-90,-90,82,70);
  shadow.addColorStop(0,'#fed5a720');shadow.addColorStop(.5,'#394a5f30');shadow.addColorStop(1,'#030615bd');
  c.fillStyle=shadow;c.fillRect(-150,-150,300,300);
  return canvas;
}
