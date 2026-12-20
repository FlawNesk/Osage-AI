import {t, themes, drawingRequest} from './pet-shared.js';
import {clamp, throwSpeed, advance, layout} from './pet-motion.js';
import {sketch} from './pet-sketch.js';

const $ = id => document.getElementById(id);
const call = (method,...args) => window.__TAURI__.core.invoke('call',{method,args});
const local = key => t(state?.lang || 'en',key);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const plush=$('plush'), card=$('card'), message=$('message'), historyBox=$('history');
const p={x:0,y:0,vx:0,vy:0};
const panels={
  none:[0,0], chat:[344,316,'#182b3f'], bubble:[286,104,'#e7f3fc'], paper:[266,238,'#fff9ed']
};
let state,area,bounds,drag,mode='none',theme,hideTimer,roamTimer,idleTimer,spinTimer;
let flight=null;
let pendingFrame,lastFrame='',moving=false,anim=0,lastTime=0;
let busy=false,own=false,pending='',answer='',question='',dismissed=false;
const random=list=>list[Math.floor(Math.random()*list.length)];

function translate(){
  document.documentElement.lang=state.lang;
  for(const node of document.querySelectorAll('[data-t]')) node.textContent=local(node.dataset.t);
  for(const node of document.querySelectorAll('[data-label]')){
    node.title=local(node.dataset.label);
    node.setAttribute('aria-label',node.title);
  }
  message.placeholder=local('prompt');
  message.setAttribute('aria-label',message.placeholder);
  plush.title=local('tip');
  $('pause').textContent=local(state.pausa?'resume':'pause');
  if(theme)$('caption').textContent=local(theme);
  if(!answer)$('answer').textContent=local(busy?'busy':'hello');
}

// At most one native move is pending, even when a compositor stalls.
async function flush(){
  if(moving)return;
  moving=true;
  try{
    while(pendingFrame){
      const frame=pendingFrame;
      pendingFrame=null;
      await call('pet_frame',...frame);
    }
  }catch{
    lastFrame='';
    if(!document.hidden)$('answer').textContent=local('unavailable');
  }finally{moving=false;}
}

function paint(){
  const size=state.config.size;
  const [w,h,color]=panels[mode];
  const box=layout(p,area,size,[w,h],state.stage);
  const place=(node,x,y,width,height)=>Object.assign(node.style,{
    left:x+'px',top:y+'px',width:width+'px',height:height+'px'
  });
  place(plush,box.left,box.top,size,size);
  plush.style.setProperty('--tilt',clamp(p.vx/55,-19,19)+'deg');
  plush.style.setProperty('--shadow',String(clamp(1-(bounds.floor-p.y)/80,0,1)));
  if(mode!=='none'){
    place(card,box.panelLeft,box.panelTop,Math.min(w,area.width),Math.min(h,area.height-size));
    card.classList.toggle('below',box.below);
    card.style.setProperty('--tail',box.tail+'px');
    card.style.setProperty('--surface',color);
  }
  if(lastFrame!==box.frame.join()){
    lastFrame=box.frame.join();
    pendingFrame=box.frame;
    flush();
  }
}

function apply(data,reset=false){
  if(!data?.area || (state && data.versao<state.versao))return;
  const before=state;
  const onFloor=!before || p.y>=bounds.floor-1;
  state=data;
  area=data.stage?{width:Math.min(352,data.area.width),height:Math.min(480,data.area.height)}:data.area;
  const size=state.config.size;
  bounds={right:area.width-size,floor:area.height-size,top:data.stage?24:0};
  if(reset||data.pausa||state.config.size!==before?.config.size)land();
  if(reset || !before){
    p.x=Math.max(0,bounds.right-104);
    p.y=bounds.floor;
    p.vx=p.vy=0;
    lastFrame='';
  }else{
    p.x=clamp(p.x,0,bounds.right);
    p.y=onFloor?bounds.floor:clamp(p.y,bounds.top,bounds.floor);
  }
  if(data.pausa)p.vx=p.vy=0;
  if(before?.config.mirror && !state.config.mirror && !own){
    if(mode==='bubble')show('none');
    clearHistory();
  }
  document.body.classList.toggle('paused',state.pausa);
  document.body.classList.toggle('stage',state.stage);
  $('grip').hidden=!state.stage;
  $('sleep').hidden=!state.pausa;
  $('fly').hidden=state.pausa;
  translate();
  paint();
  wake();
  if(!before || before.versao!==state.versao) schedule();
}

function wake(){
  if(anim || drag || state.pausa || mode!=='none')return;
  if(!flight&&!p.vx&&!p.vy&&(!state.config.gravity||p.y===bounds.floor))return;
  lastTime=performance.now();
  anim=requestAnimationFrame(step);
}
function step(now){
  anim=0;
  if(drag || state.pausa || mode!=='none')return;
  if(flight){
    flight.time+=clamp((now-lastTime)/1000,.001,.05);
    const {time,x,y,toX,apex,rise,glide}=flight;
    const t=Math.min(1,time/(rise+glide));
    p.x=x+(toX-x)*(.5-.5*Math.cos(t*Math.PI));
    if(time<rise){
      const f=time/rise;
      p.y=y+(apex-y)*f*f*(3-2*f);
    }else{
      if(plush.dataset.air!=='glide')plush.dataset.air='glide';
      const f=Math.min(1,(time-rise)/glide);
      p.y=apex+(bounds.floor-apex)*(f-Math.sin(f*2*Math.PI)/(2*Math.PI)*.58);
      p.x=clamp(p.x+Math.sin(f*Math.PI*3)*Math.sin(f*Math.PI)*22,0,bounds.right);
    }
    if(t>=1){p.y=bounds.floor;land()}
    paint();wake();return;
  }
  const impact=advance(p,clamp((now-lastTime)/1000,.001,.05),bounds,state.config.gravity);
  if(impact && !reduced.matches){
    $('body').animate([{scale:'1 1'},{scale:'1.09 .88'},{scale:'1 1'}],{duration:170});
  }
  paint();
  wake();
}
function land(){
  flight=null;
  delete plush.dataset.air;
}
function fly(){
  if(state.pausa||drag)return;
  show('none');
  const direction=p.x>bounds.right/2?-1:1;
  const toX=clamp(p.x+direction*(170+Math.random()*310),0,bounds.right);
  p.vx=p.vy=0;
  if(reduced.matches){p.x=toX;p.y=bounds.floor;land();paint();return}
  const apex=Math.max(bounds.top,p.y-Math.min(bounds.floor*.68,180+Math.random()*240));
  flight={time:0,x:p.x,y:p.y,toX,apex,rise:.76+Math.random()*.28,glide:Math.max(1.3,(bounds.floor-apex)/134)};
  plush.dataset.air='rise';
  wake();
}
function spin(){
  clearTimeout(spinTimer);
  const img=$('body').querySelector('img');
  img.src='osage.gif';
  spinTimer=setTimeout(()=>img.src='osage.png',1650);
}
function schedule(){
  clearTimeout(roamTimer);
  clearTimeout(idleTimer);
  if(state.pausa)return;
  if(state.config.andar && !reduced.matches){
    const wander=()=>{
      if(mode==='none' && !drag && !busy && !anim)fly();
      roamTimer=setTimeout(wander,12000+Math.random()*23000);
    };
    roamTimer=setTimeout(wander,8000+Math.random()*13000);
  }
  if(state.config.ritmo!=='quieta'){
    const surprise=()=>{
      if(!drag && !busy && mode==='none' && !anim){
        if(state.config.rabiscar && Math.random()<.4)draw();
        else greet();
      }
      idleTimer=setTimeout(surprise,interval());
    };
    const interval=()=>(state.config.ritmo==='curiosa'?240000:60000)*(1+Math.random());
    idleTimer=setTimeout(surprise,interval());
  }
}

function show(next,ttl=0){
  clearTimeout(hideTimer);
  if(mode==='paper' && next!=='paper')$('drawing').replaceChildren();
  mode=next;
  card.hidden=next==='none';
  for(const child of card.children)child.hidden=child.id!==next;
  if(next!=='none'){land();p.vx=p.vy=0;}
  paint();
  if(ttl)hideTimer=setTimeout(()=>show('none'),ttl);
  if(next==='none')wake();
}
function draw(key){
  theme=themes.includes(key)&&key!=='surprise'?key:random(themes.filter(k=>k!=='surprise' && k!==theme));
  $('caption').textContent=local(theme);
  show('paper',23000);
  sketch($('drawing'),theme,reduced.matches);
}
function speak(text,ttl=14000){
  const chars=Array.from(text.slice(0,240).replace(/\s+/g,' ').trim());
  const max=state.lang==='ja'?48:84;
  $('speech').textContent=chars.slice(0,max).join('')+(chars.length>max?'…':'');
  show('bubble',ttl);
}
function greet(){
  speak(local(random(['hello','song','wish','break','idea'])));
}
function openChat(){
  show('chat');
  historyBox.scrollTop=historyBox.scrollHeight;
  message.focus({preventScroll:true});
}
function clearHistory(){
  answer=question=pending='';
  own=false;
  $('question').hidden=true;
  $('question').textContent='';
  $('answer').textContent=local('hello');
}
function available(){
  $('send').disabled=busy || !!pending || !message.value.trim();
  $('thinking').hidden=!busy || (!own && !state.config.mirror);
}
function chatEvent({kind,text}){
  if(!state)return;
  if(kind==='troca'){clearHistory();show('none');return;}
  if(kind==='state'){
    busy=text==='busy';
    if(busy){
      dismissed=false;
      own=!!pending;
    }else{
      if(own || state.config.mirror){
        if(!answer && text==='error')answer=local('failed');
        if(answer && mode!=='chat' && !drag && !dismissed && (own || !state.pausa))speak(answer);
        $('answer').textContent=answer || local('hello');
      }
      pending='';
      own=false;
    }
    available();
    return;
  }
  if(typeof text!=='string')return;
  if(kind==='user'){
    own=!!pending && pending===text;
    if(!own && !state.config.mirror)return;
    answer='';
    question=text;
    $('question').textContent=question;
    $('question').hidden=false;
    $('answer').textContent=local('busy');
    available();
    return;
  }
  if((!own && !state.config.mirror) || !['delta','reply'].includes(kind))return;
  const follow=historyBox.scrollHeight-historyBox.scrollTop-historyBox.clientHeight<38;
  answer=kind==='delta'?answer+text:text;
  $('answer').textContent=answer;
  if(follow)historyBox.scrollTop=historyBox.scrollHeight;
}

async function send(){
  const text=message.value.trim();
  if(!text || busy || pending)return;
  const picture=drawingRequest(text);
  if(picture){message.value='';available();draw(picture);return;}
  pending=text;
  available();
  try{
    if(!await call('pet_send',text))throw Error();
    if(message.value.trim()===text)message.value='';
  }catch{
    pending='';own=false;
    $('answer').textContent=local('failed');
  }
  available();
  message.focus();
}
$('compose').onsubmit=e=>{e.preventDefault();send();};
message.oninput=available;
message.onkeydown=e=>{
  if(e.key==='Enter' && !e.shiftKey && !e.isComposing){e.preventDefault();send();}
};
$('speech').onclick=openChat;
$('draw').onclick=()=>draw();
$('replay').onclick=()=>draw(theme);
$('next').onclick=()=>draw();
$('fly').onclick=fly;
$('spin').onclick=spin;
$('pause').onclick=()=>call('pet_pause').then(data=>apply(data)).catch(()=>speak(local('unavailable')));
$('exit').onclick=()=>call('pet_close').catch(()=>speak(local('unavailable')));
$('grip').onpointerdown=()=>call('pet_drag').catch(()=>speak(local('unavailable')));
const dismiss=()=>{dismissed=true;show('none');plush.focus({preventScroll:true});};
for(const close of document.querySelectorAll('.close'))close.onclick=dismiss;
window.onkeydown=e=>{if(e.key==='Escape'&&!e.isComposing)dismiss();};
window.oncontextmenu=e=>{e.preventDefault();if(mode==='none')openChat();else dismiss();};
plush.onclick=e=>{if(!e.detail)openChat();};
plush.onpointerdown=e=>{
  if(e.button!==0 || drag || !state)return;
  land();plush.setPointerCapture(e.pointerId);
  p.vx=p.vy=0;
  drag={id:e.pointerId,startX:e.screenX,startY:e.screenY,x:p.x,y:p.y,moved:false,points:[]};
  sample(e);
};
function sample(e){
  drag.points.push({time:performance.now(),x:e.screenX,y:e.screenY});
  if(drag.points.length>100)drag.points.shift();
}
plush.onpointermove=e=>{
  if(!drag || e.pointerId!==drag.id)return;
  const dx=e.screenX-drag.startX,dy=e.screenY-drag.startY;
  sample(e);
  if(!drag.moved && Math.hypot(dx,dy)<5)return;
  if(!drag.moved){drag.moved=true;show('none');}
  p.x=clamp(drag.x+dx,0,bounds.right);
  p.y=clamp(drag.y+dy,bounds.top,bounds.floor);
  paint();
};
plush.onpointerup=e=>{
  if(!drag || e.pointerId!==drag.id)return;
  const {points,moved}=drag;
  drag=null;
  if(!moved){if(mode==='chat')dismiss();else openChat();return;}
  if(!state.pausa)[p.vx,p.vy]=throwSpeed(points,performance.now());
  wake();
};
plush.onlostpointercapture=()=>{if(drag){drag=null;wake();}};

function control({state:data,action,theme}){
  if(!data?.ativo)return;
  apply(data,action==='monitor');
  if(action==='visitar')fly();
  if(action==='rabiscar')draw(theme);
  if(action==='demonstrar')spin();
  if(action==='puxar')greet();
}
async function init(){
  const {event}=window.__TAURI__;
  await event.listen('pet-control',e=>control(e.payload));
  await event.listen('pet-chat',e=>chatEvent(e.payload));
  const palette=value=>document.body.dataset.tema=value;
  await event.listen('pet-palette',e=>palette(e.payload));
  palette(await call('pet_palette'));
  apply(await call('pet_ready'));
  available();
  reduced.addEventListener('change',schedule);
  // Re-evaluate work area and scale after display changes. No global input polling.
  setInterval(async()=>{
    if(drag)return;
    const data=await call('pet_screen').catch(()=>null);
    if(data && (data.versao!==state.versao || data.area.width!==state.area.width ||
        data.area.height!==state.area.height || data.scale!==state.scale))apply(data,true);
  },10000);
}
init().catch(()=>call('pet_close').catch(()=>{}));
