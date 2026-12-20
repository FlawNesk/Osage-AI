import {clamp} from './pet-motion.js';

// Keep the same relative seat when a window moves or changes size. Work only
// with the visible part of the top edge, in logical monitor coordinates.
export function seat(surface, area, size, fraction){
  if(!surface || typeof surface.id!=='string' || !surface.id)return null;
  const {id,x,y,w,h,movable}=surface;
  if(![x,y,w,h].every(Number.isFinite) || h<=0 || y<size || y>=area.height)return null;
  const left=Math.max(0,x), right=Math.min(area.width,x+w);
  if(right-left<size)return null;
  return {id,x:left+(right-left-size)*fraction,y:y-size,fraction,
    movable:movable===true,left:x,right:x+w};
}

export function destination(surfaces,area,size,current){
  const fraction=.18+.64*Math.random();
  const places=surfaces.map(s=>seat(s,area,size,fraction)).filter(Boolean);
  const others=places.filter(s=>s.id!==current);
  const choices=others.length?others:places;
  return choices[Math.floor(Math.random()*choices.length)];
}

export function pushDistance(place,width){
  if(!place.movable)return 0;
  const roomLeft=place.left, roomRight=width-place.right;
  const room=Math.max(roomLeft,roomRight);
  if(room<20)return 0;
  return Math.floor(clamp(32+Math.random()*60,0,room))*(roomLeft>roomRight?-1:1);
}

// Automatic activity requires both initiative and a separate screen opt-in.
// The first greeting never needs a screenshot.
export function initiative({config,vision},first){
  const draw=!first && config.rabiscar && Math.random()<.4;
  const screen=!first && config.ai && vision===true && Math.random()<.42;
  return screen?(draw?'sketch':'look'):(draw?'draw':'talk');
}
