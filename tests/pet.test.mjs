import test from 'node:test';
import assert from 'node:assert/strict';
import {seat,destination,pushDistance,initiative} from '../ui/pet-desktop.js';
import {strokes} from '../ui/pet-ideas.js';
const area={width:1280,height:800};
const left={id:'a',x:-50,y:342,w:500,h:440,movable:true};
const right={id:'b',x:800,y:220,w:480,h:510,movable:true};
test('perch follows the visible top edge and changes window',()=>{
  assert.equal(seat({...left,y:78},area,108,.5),null);
  assert.equal(seat({...left,w:100},area,108,.5),null);
  assert.equal(seat(left,area,108,.5).y,234);
  const next=destination([left,right],area,108,'a');
  assert.equal(next.id,'b');
  assert.equal(next.y,112);
  assert.ok(next.x>=800&&next.x<=1172);
  assert.ok(pushDistance(next,1280)<0);
  assert.equal(pushDistance({...next,movable:false},1280),0);
  assert.equal(seat(null,area,108,.5),null);
});
test('an automatic screenshot needs two opt-ins and never happens for the first greeting',()=>{
  for(const ai of [false,true])for(const vision of [false,true]){
    const s={config:{rabiscar:true,ai},vision};
    assert.equal(initiative(s,true),'talk');
    if(!(ai&&vision))for(let i=0;i<50;i++)assert.ok(['draw','talk'].includes(initiative(s,false)));
  }
});
test('only bounded line segments become SVG paths',()=>{
  const valid=strokes([[[1,4],[4,8]]]);
  assert.deepEqual(valid,[{d:'M1 4L4 8',length:5}]);
  for(const bad of ['<script>',[[[0,0],[1,'x']]],[[[0,0],[244,88]]],[[[0,0],[NaN,44]]]])assert.deepEqual(strokes(bad),[]);
});
