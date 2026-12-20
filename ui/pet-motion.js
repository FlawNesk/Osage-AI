// Coordinates are the upper left of the square containing the plush.
export const clamp = (v, min, max) => Math.max(min, Math.min(v,max));
export function throwSpeed(points, now) {
  const recent = points.filter(p=>now-p.time<=125);
  if (recent.length<2 || now-recent.at(-1).time>90) return [0,0];
  const a=recent[0], b=recent.at(-1);
  const dt=Math.max(18,now-a.time)/1000;
  const vx=(b.x-a.x)/dt, vy=(b.y-a.y)/dt;
  const gain=Math.min(1.2, 3600/Math.max(1, Math.hypot(vx,vy)));
  return [vx*gain,vy*gain];
}

export function advance(p,dt,bounds,gravity) {
  const {right,floor,top}=bounds;
  // Sub-step fast throws to keep collisions consistent on slower desktops.
  const n=Math.max(1,Math.ceil(dt*Math.max(240,Math.abs(p.vx),Math.abs(p.vy))/6));
  const h=dt/n;
  let hit=false;
  for(let i=0;i<n;i++){
    p.vy+=(gravity?2220:0)*h;
    p.x+=p.vx*h;
    p.y+=p.vy*h;
    if(p.x<0 || p.x>right){
      p.x=clamp(p.x,0,right);
      hit ||= Math.abs(p.vx)>210;
      p.vx*=-.73;
    }
    if(p.y<top || p.y>=floor){
      const down=p.y>=floor;
      p.y=clamp(p.y,top,floor);
      if(gravity && down && p.vy<155) p.vy=0;
      else {
        hit ||= Math.abs(p.vy)>210;
        p.vy*=-.64;
        p.vx*=.94;
      }
    }
    p.vx*=Math.exp(-h*(gravity?(p.y===floor?3:.31):1.55));
    if(!gravity) p.vy*=Math.exp(-h*1.55);
  }
  if((!gravity || p.y===floor) && Math.hypot(p.vx,p.vy)<16) p.vx=p.vy=0;
  return hit;
}

export function layout(p,area,size,panel,stage) {
  const [pw,ph]=panel;
  const below=p.y<ph && area.height-p.y-size>=ph;
  const w=Math.min(area.width,Math.max(size,pw)), h=Math.min(area.height,size+ph);
  const x=clamp(Math.round(p.x+(size-w)/2),0,area.width-w);
  const y=clamp(Math.round(p.y-(below?0:ph)),0,area.height-h);
  const left=clamp(Math.round(p.x)-x,0,w-size);
  const top=below?0:h-size;
  return {
    frame:stage?[0,0,area.width,area.height]:[x,y,w,h],
    left:left+(stage?x:0), top:top+(stage?y:0),
    panelLeft:(stage?x:0), panelTop:(below?size:0)+(stage?y:0),
    tail:clamp(left+size/2,24,w-24), below
  };
}
