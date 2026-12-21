// A pose is the top left in local CSS pixels. Only cross-display calculations
// use physical desktop coordinates (including negative origins).
export const clamp = (v,min,max)=>Math.max(min,Math.min(v,max));
export const ease = t=>t*t*(3-2*t);
const mix = (a,b,t)=>a+(b-a)*t;

export function throwSpeed(points,now,scale=1){
  const recent=points.filter(p=>now-p.time<=125);
  if(recent.length<2 || now-recent.at(-1).time>90)return [0,0];
  const a=recent[0], b=recent.at(-1);
  const dt=Math.max(18,now-a.time)/1000;
  const vx=(b.x-a.x)/dt, vy=(b.y-a.y)/dt;
  const gain=Math.min(1.25,9400/Math.max(1,Math.hypot(vx,vy)*scale));
  return [vx*gain,vy*gain];
}

// Work rectangles and full monitor edges are distinct. A taskbar can occupy
// a shared edge without turning that seam into an outside wall.
export function display(raw){
  const {x,y,w,h,scale}=raw;
  return {...raw,width:w/scale,height:h/scale,
    left:raw.left??x,top:raw.top??y,right:raw.right??x+w,bottom:raw.bottom??y+h};
}
export function boundsFor(screens,screen,size,stage=false){
  const a=screens[screen];
  return {screens,size,right:Math.max(0,a.width-size),
    floor:Math.max(0,a.height-size),top:stage?24:0};
}
export function desktopPoint(p,a,size){
  return {x:a.x+(p.x+size/2)*a.scale,y:a.y+(p.y+size)*a.scale};
}
export function localPoint(x,y,a,size){
  return {x:(x-a.x)/a.scale-size/2,y:(y-a.y)/a.scale-size};
}
export function nearest(screens,x,y){
  let best=0,distance=Infinity;
  screens.forEach((s,i)=>{
    const d=Math.hypot(x-clamp(x,s.left,s.right),y-clamp(y,s.top,s.bottom));
    if(d<distance){best=i;distance=d;}
  });
  return best;
}

function neighbor(screens,a,size,side,cross){
  return screens.findIndex(b=>{
    if(b===a || b.width<size || b.height<size)return false;
    const half=size*b.scale/2;
    if(side==='left'||side==='right'){
      return (side==='left'?a.left===b.right:a.right===b.left)
        && cross>=b.y+2*half && cross<=b.y+b.h;
    }
    return (side==='top'?a.top===b.bottom:a.bottom===b.top)
      && cross>=b.x+half && cross<=b.x+b.w-half;
  });
}

// Substeps cap travel at six physical pixels. Transfer the feet and momentum
// through a seam without restarting the throw or scaling its speed twice.
export function advance(p,dt,bounds,gravity,ledges=[]){
  const {screens,size}=bounds;
  let a=screens[p.screen];
  let {x,y}=desktopPoint(p,a,size);
  let vx=p.vx*a.scale, vy=p.vy*a.scale;
  const n=Math.max(1,Math.ceil(dt*Math.max(240,Math.abs(vx),Math.abs(vy)+2350*dt)/6));
  const h=dt/n;
  let hit=false,ground=false;
  for(let i=0;i<n;i++){
    x+=vx*h;
    const r=size*a.scale/2;
    const right=x>a.x+a.w-r;
    if(x<a.x+r || right){
      const next=neighbor(screens,a,size,right?'right':'left',y);
      if(next>=0){
        if(right?x>=a.right:x<a.left)a=screens[p.screen=next];
      }else{
        x=clamp(x,a.x+r,a.x+a.w-r);
        if((vx>0)===right){hit ||= Math.abs(vx)>210;vx*=-.76;}
      }
    }
    const prev=y;
    if(gravity)vy+=2350*h;
    y+=vy*h;
    ground=false;
    const height=size*a.scale;
    const top=a.y+bounds.top*a.scale+height, floor=a.y+a.h;
    // Only land from above. A fast horizontal toss should clear a ledge.
    if(gravity && vy>=0 && Math.abs(vx)<850*a.scale && ledges.length){
      const localX=(x-a.x)/a.scale-size/2;
      const ledge=ledges.find(s=>s.screen===p.screen && localX>=s.min && localX<=s.max
        && prev<=s.feet && y>=s.feet);
      if(ledge){
        p.landed=ledge;
        y=ledge.feet;vx=vy=0;
        hit ||= y-prev>2;
        break;
      }
    }
    const down=y>=floor;
    if(y<top || down){
      const next=neighbor(screens,a,size,down?'bottom':'top',x);
      if(next>=0){
        // Switch DPI when the sprite's center crosses the horizontal seam.
        if(down?y-height/2>=a.bottom:y-height/2<a.top){
          const center=y-height/2;
          a=screens[p.screen=next];
          y=center+size*a.scale/2;
        }
      }else{
        y=clamp(y,top,floor);
        if(gravity && down && vy>=0 && vy<155){vy=0;ground=true;}
        else if((vy>0)===down){
          hit ||= Math.abs(vy)>210;
          vy*=-.71;vx*=.94;
        }
      }
    }
    vx*=Math.exp(-h*(gravity?(ground?2.15:.26):1.55));
    if(!gravity)vy*=Math.exp(-h*1.55);
  }
  if((!gravity || ground) && Math.hypot(vx,vy)<16)vx=vy=0;
  Object.assign(p,localPoint(x,y,a,size),{vx:vx/a.scale,vy:vy/a.scale});
  return hit;
}

export function layout(p,area,size,panel,stage,carrying=false){
  const [pw,ph]=panel;
  const w=Math.min(area.width,Math.max(size,pw)), h=Math.min(area.height,size+ph);
  const below=!carrying && p.y<ph && area.height-p.y-size>=ph;
  const free=!stage && (!pw || carrying);
  let x=p.x+(size-w)/2, y=p.y-(below?0:h-size);
  if(!free){
    x=clamp(x,0,area.width-w);
    y=clamp(y,stage?24:0,area.height-h);
  }
  const left=free?(w-size)/2:clamp(p.x-x,0,w-size);
  const top=free?h-size:clamp(p.y-y,0,h-size);
  return {
    frame:stage?[0,0,area.width,area.height]:[x,y,w,h],
    left:left+(stage?x:0),top:top+(stage?y:0),
    panelLeft:stage?x:0,panelTop:(below?size:0)+(stage?y:0),
    tail:clamp(left+size/2,24,w-24),below
  };
}

// Walk a bounded distance along a floor or the exposed part of a window.
export function walkTarget(x,min,max,random=Math.random){
  const sign=x>(min+max)/2?-1:1;
  return clamp(x+sign*(95+random()*215),min,max);
}

// The pickup and destination use physical feet. Approach with a hop, then
// carry the sheet overhead. A single-screen delivery starts beyond the bezel.
export function deliveryPlan(p,screens,size,[width,height]){
  const home=screens[p.screen], start=desktopPoint(p,home,size);
  const others=screens.filter(s=>s!==home && s.width>=width && s.height>=height+size);
  const gap=s=>Math.hypot(Math.max(0,s.left-home.right,home.left-s.right),
    Math.max(0,s.top-home.bottom,home.top-s.bottom));
  const source=others.sort((a,b)=>gap(a)-gap(b))[0];
  const fromLeft=source?source.left+source.right<home.left+home.right:p.x+size/2<home.width/2;
  const inset=(s,offset)=>Math.min(s.w/2,(width/2+offset)*s.scale);
  const end={x:home.x+(fromLeft?inset(home,32):home.w-inset(home,32)),y:home.y+home.h};
  const pickup=source?{
    x:source.x+(fromLeft?source.w-inset(source,128):inset(source,128)),
    y:source.y+source.h
  }:{
    x:fromLeft?home.left-width*home.scale/2:home.right+width*home.scale/2,y:end.y
  };
  const approach=clamp(.36+Math.hypot(start.x-pickup.x,start.y-pickup.y)/1550,.4,1.4);
  const duration=source?clamp(1.1+Math.hypot(end.x-pickup.x,end.y-pickup.y)/1300,1.45,3):1.85;
  return {start,pickup,end,approach,duration,solo:!source,time:0};
}
export function deliveryStep(plan,screens,size,height){
  const {start,pickup,end,approach,duration,time,solo}=plan;
  const carrying=time>=approach;
  const [a,b]=carrying?[pickup,end]:[start,pickup];
  const t=clamp(carrying?(time-approach)/duration:time/approach,0,1);
  const f=carrying&&solo?.38*ease(Math.min(1,t/.39))+.62*ease(Math.max(0,(t-.46)/.54)):ease(t);
  const x=mix(a.x,b.x,f),y=mix(a.y,b.y,f)-(carrying?12:110)*Math.sin(Math.PI*t);
  const screen=nearest(screens,x,y-(size+(carrying?height:0))/2);
  const area=screens[screen];
  const pose=localPoint(x,y,area,size);
  pose.y=clamp(pose.y,carrying?height:0,area.height-size);
  return {...pose,screen,carrying,done:carrying&&t===1};
}
