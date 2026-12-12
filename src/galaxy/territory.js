// A clipped Voronoi diagram groups neighboring colonies at strategic zoom.
// Only charted worlds contribute. Ownership is per system, never per lane.
const radius=203, sides=40;
function cut(polygon,nx,ny,bound) {
  const next=[];
  let a=polygon.at(-1);
  let da=a.x*nx+a.y*ny-bound;
  for(const b of polygon) {
    const db=b.x*nx+b.y*ny-bound;
    if((da<0)!==(db<0)) {
      const t=da/(da-db);
      next.push({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)});
    }
    if(db<=0) next.push(b);
    a=b;da=db;
  }
  return next;
}

export function territories(worlds) {
  const base=Array.from({length:sides},(_,i)=>{
    const angle=Math.PI*2*i/sides;
    return {x:Math.cos(angle)*radius,y:Math.sin(angle)*radius};
  });
  return worlds.filter(w=>w.owner>=0).map(w=>{
    let shape=base;
    const seams=[];
    for(const other of worlds) {
      if(other===w) continue;
      const dx=other.x-w.x,dy=other.y-w.y,d=Math.hypot(dx,dy);
      if(!d || d>=radius*2) continue;
      const nx=dx/d,ny=dy/d;
      const internal=w.owner===other.owner;
      const bound=d/2-(internal?0:6);
      shape=cut(shape,nx,ny,bound);
      if(internal) seams.push({nx,ny,bound});
    }
    // Adjacent worlds of the same empire share one unmarked boundary.
    const vertices=shape.map((v,i)=>{
      const a=shape[(i+shape.length-1)%shape.length];
      const shared=seams.some(n=>Math.abs(n.nx*(a.x+v.x)+n.ny*(a.y+v.y)-2*n.bound)<.001);
      return {x:v.x+w.x,y:v.y+w.y,shared};
    });
    return {id:w.id,owner:w.owner,vertices};
  });
}

export function drawTerritories(c,regions,colors,opacity=1) {
  c.save();
  for(const {owner,vertices} of regions) {
    if(!vertices.length) continue;
    c.beginPath();
    c.moveTo(vertices.at(-1).x,vertices.at(-1).y);
    for(const p of vertices) c.lineTo(p.x,p.y);
    c.fillStyle=colors[owner].color;
    c.globalAlpha=opacity*.128;c.fill();
    c.beginPath();
    c.moveTo(vertices.at(-1).x,vertices.at(-1).y);
    for(const p of vertices) {
      if(p.shared)c.moveTo(p.x,p.y);
      else c.lineTo(p.x,p.y);
    }
    c.strokeStyle=colors[owner].color;
    c.globalAlpha=opacity*.56;c.stroke();
  }
  c.restore();
}
