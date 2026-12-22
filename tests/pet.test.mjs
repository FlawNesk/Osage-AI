import test from 'node:test';
import assert from 'node:assert/strict';
import {seat,destination,pushDistance,initiative} from '../ui/pet-desktop.js';
import {strokes} from '../ui/pet-ideas.js';
import {companionError} from '../ui/pet-shared.js';
test('provider errors never suggest enabling screen access',()=>{
  for(const lang of ['en','pt-BR','ja','es']){
    for(const status of [401,402,403,413,429,503]){
      const msg=companionError(lang,'http:'+status);
      assert.ok(msg.includes('HTTP '+status));
      assert.notEqual(msg,companionError(lang,'permission'));
    }
    assert.ok(companionError(lang,'http:503:screening').includes('HTTP 503'));
    assert.notEqual(companionError(lang,'vision'),companionError(lang,'permission'));
    assert.ok(!companionError(lang,'http:403 secret').includes('secret'));
  }
});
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

import {advance,boundsFor,display,deliveryPlan,deliveryStep} from '../ui/pet-motion.js';
test('a throw crosses the seam and bounces at the outside edge',()=>{
  const pair=[-800,0].map(x=>display({x,y:0,w:800,h:600,scale:1}));
  const p={x:610,y:220,vx:3500,vy:0,screen:0};
  const bounds=boundsFor(pair,0,90);
  for(let i=0;i<6;i++)advance(p,.016,bounds,false);
  assert.equal(p.screen,1);
  assert.ok(p.vx>0);
  for(let i=0;i<20;i++)advance(p,.016,bounds,false);
  assert.ok(p.vx<0);
  const card=deliveryPlan(p,pair,90,[266,238]);
  card.time=card.approach;
  assert.equal(deliveryStep(card,pair,90,238).screen,0);
  card.time+=card.duration+.1;
  assert.equal(deliveryStep(card,pair,90,238).screen,1);
});
test('shape renderer accepts closed layers and rejects invalid fills',()=>{
  const oval={kind:'oval',p:[100,74,25,20],fill:'shade'};
  assert.equal(strokes([oval])[0].fill,'shade');
  assert.deepEqual(strokes([{...oval,fill:'url(test)'}]),[]);
});
