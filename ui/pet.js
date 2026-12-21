import {seat,destination,pushDistance,initiative,platforms,seatAt,dropTarget} from './pet-desktop.js';
import {strokes,trace,errorLabel,label} from './pet-ideas.js';
import {t, themes} from './pet-shared.js';
import {clamp, throwSpeed, advance, layout,display,boundsFor,walkTarget,deliveryPlan,deliveryStep} from './pet-motion.js';
import {sketch} from './pet-sketch.js';

const $ = id => document.getElementById(id);
const call = (method,...args) => window.__TAURI__.core.invoke('call',{method,args});
const local = key => t(state?.lang || 'en',key);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const plush=$('plush'), card=$('card'), message=$('message'), historyBox=$('history');
let screens=[],ledges=[],delivery=null;
const p={screen:0,x:0,y:0,vx:0,vy:0};
const panels={
  none:[0,0], chat:[344,316,'#182b3f'], bubble:[286,104,'#e7f3fc'], paper:[266,238,'#fff9ed']
};
let state,area,bounds,drag,mode='none',theme,hideTimer,roamTimer,idleTimer,spinTimer;
let flight=null,perched=null,tracking=false,welcomed=false,artwork=null;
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
      const next=await call('pet_frame',...frame);
      if(next && next.versao>=state.versao){
        state=next;
        ledges=[];
      }
    }
  }catch{
    lastFrame='';
    if(!document.hidden)$('answer').textContent=local('unavailable');
  }finally{moving=false;}
}

function paint(){
  const size=state.config.size;
  const [w,h,color]=panels[mode];
  const box=layout(p,area,size,[w,h],state.stage,!!delivery);
  box.frame.push(p.screen,state.topology);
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

function setScreen(index){
  p.screen=index;
  area=screens[index];
  bounds=boundsFor(screens,index,state.config.size,state.stage);
}
function apply(data,reset=false){
  if(!data?.area || (state && data.versao<state.versao))return;
  const before=state;
  const onFloor=!before || p.y>=bounds.floor-1;
  state=data;
  screens=data.stage?[display({x:0,y:0,w:Math.min(352,data.area.width),h:Math.min(480,data.area.height),scale:1})]:data.screens.map(display);
  const size=state.config.size;
  setScreen(data.stage?0:data.screen);
  if(reset||data.pausa||!data.config.perch){ledges=[];delivery=null;}
  if(reset||data.pausa||state.config.size!==before?.config.size||!state.config.perch&&perched){land();perched=null;}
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
  if(anim || drag || state.pausa || (!delivery && (perched || mode!=='none')))return;
  if(delivery){anim=requestAnimationFrame(step);return;}
  if(!flight&&!p.vx&&!p.vy&&(!state.config.gravity||p.y===bounds.floor))return;
  lastTime=performance.now();
  anim=requestAnimationFrame(step);
}
function step(now){
  anim=0;
  const dt=clamp((now-lastTime)/1000,.001,.05);
  lastTime=now;
  if(drag||state.pausa)return;
  if(delivery){
    delivery.time+=dt;
    const q=deliveryStep(delivery,screens,state.config.size,panels.paper[1]);
    setScreen(q.screen);p.x=q.x;p.y=q.y;
    if(q.carrying && mode!=='paper')show('paper',32000);
    if(q.done)delivery=null;
    paint();wake();return;
  }
  if(mode!=='none'||perched)return;
  if(flight){
    flight.time+=dt;
    const {time,x,y,toX,toY,apex,rise,glide,place}=flight;
    const t=Math.min(1,time/(rise+glide));
    if(flight.walk){
      p.vx=(toX-x)/(rise+glide);
      const impact=advance(p,dt,bounds,false);
      if(p.screen!==screens.indexOf(area))setScreen(p.screen);
      if(impact||t>=1){p.vx=0;land();}
      paint();wake();return;
    }
    p.x=x+(toX-x)*(.5-.5*Math.cos(t*Math.PI));
    if(time<rise){
      const f=time/rise;
      p.y=y+(apex-y)*f*f*(3-2*f);
    }else{
      if(plush.dataset.air!=='glide')plush.dataset.air='glide';
      const f=Math.min(1,(time-rise)/glide);
      p.y=apex+(toY-apex)*(f-Math.sin(f*2*Math.PI)/(2*Math.PI)*.58);
      p.x=clamp(p.x+Math.sin(f*Math.PI*3)*Math.sin(f*Math.PI)*22,0,bounds.right);
    }
    if(t>=1){p.y=toY;perched=flight.place;land();if(perched)setTimeout(()=>bump(place),500)}
    paint();wake();return;
  }
  const impact=advance(p,dt,bounds,state.config.gravity,ledges);
  if(p.screen!==screens.indexOf(area))setScreen(p.screen);
  if(p.landed){perched=seatAt(p.landed,p.x);p.landed=null;}
  if(impact && !reduced.matches){
    $('body').animate([{scale:'1 1'},{scale:'1.09 .88'},{scale:'1 1'}],{duration:170});
  }
  paint();
  wake();
}
function land(){
  flight=null;delete plush.dataset.air;delete plush.dataset.walk;
}
function fly(place=null){
  if(state.pausa||drag)return;
  show('none');
  perched=null;
  const direction=p.x>bounds.right/2?-1:1;
  const toX=place?.x??clamp(p.x+direction*(170+Math.random()*310),0,bounds.right);
  const toY=place?.y??bounds.floor;
  p.vx=p.vy=0;
  if(reduced.matches){p.x=toX;p.y=toY;land();perched=place;paint();if(place?.manualPush)bump(place);return}
  const apex=Math.max(bounds.top,Math.min(toY,p.y)-Math.min(bounds.floor*.48,140+Math.random()*180));
  flight={time:0,x:p.x,y:p.y,toX,toY,place,apex,rise:.78+Math.abs(p.y-apex)/640,glide:1.1+(toY-apex)/310};
  plush.dataset.air='rise';
  wake();
}
async function surfaces(){
  const index=p.screen;
  const list=await call('pet_surfaces',index,state.topology);
  if(index!==p.screen||!state.config.perch)return [];
  ledges=platforms(list,area,state.config.size,index);
  return list;
}
function walk(){
  const target=walkTarget(p.x,0,bounds.right);
  const side=target>p.x?1:-1;
  const cross=screens.some(s=>s!==area&&(side>0?s.left===area.right:s.right===area.left)
    && area.y+area.h<=s.y+s.h&&area.y+area.h>=s.y+state.config.size*s.scale);
  const toX=cross&&Math.random()<.35?(side>0?bounds.right+200:-200):target;
  flight={walk:true,time:0,x:p.x,toX,rise:Math.abs(toX-p.x)/166,glide:.1};
  plush.dataset.walk='yes';wake();
}
async function visit(manual=false,push=false){
  const usable=state.windows&&state.config.perch&&!state.stage;
  const choices=usable?await surfaces().catch(()=>[]):[];
  if(state.pausa||drag||(!manual&&(mode!=='none'||busy||anim||!state.config.andar)))return;
  const target=destination(push?choices.filter(x=>x.movable):choices,area,state.config.size,perched?.id);
  if(push&&!target){speak(local('noWindow'));return;}
  if(!manual&&!perched&&p.y>=bounds.floor-1&&Math.random()<(target?.36:.75)){walk();return;}
  if(target)target.manualPush=push;
  fly(target||null);
}
async function followWindow(){
  if(!perched||drag||state.pausa||tracking)return;
  const place=perched;
  tracking=true;
  try{
    const list=await surfaces();
    if(drag||perched!==place||state.pausa)return;
    const next=seat(list.find(it=>it.id===place.id),area,state.config.size,place.fraction);
    if(!next){perched=null;if(mode==='none')fly();return}
    perched=next;
    if(p.x!==next.x||p.y!==next.y){p.x=next.x;p.y=next.y;paint()}
  }catch{perched=null;wake()}finally{tracking=false}
}
async function bump(place){
  if(state.nudge&&perched?.id===place.id&&mode==='none'&&!drag&&!state.pausa&&(place.manualPush||Math.random()<.45)){
    const shift=pushDistance(perched,area.width);
    const moved=shift&&await call('pet_nudge',perched.id,shift,state.versao).catch(()=>0);
    if(place.manualPush&&!moved)speak(local('noWindow'));
    else followWindow();
  }
}
function deliver(){
  if(reduced.matches||state.stage||state.pausa){show('paper',32000);return;}
  show('none');land();perched=null;p.vx=p.vy=0;
  delivery=deliveryPlan(p,screens,state.config.size,panels.paper);
  lastTime=performance.now();wake();
}
function paintIdea(idea){
  const paths=strokes(idea.lines);
  if(!paths.length)return;
  artwork=idea;theme=null;
  $('caption').textContent=idea.text;
  $('caption').title=idea.text;
  deliver();
  trace($('drawing'),paths,reduced.matches);
}
function onIdea(idea){
  if(!idea?.text)return;
  answer=idea.text;$('answer').textContent=answer;
  if(idea.lines){artwork=idea;$('draw').title=label(state.lang,'againArt');}
  if(drag||state.pausa||dismissed||message.value.trim()&&message.value.trim()!==question)return;
  if(idea.lines)paintIdea(idea);
  else if(mode!=='chat')speak(idea.text,20000);
}
async function surprise(first=false,manual=false){
  if(state.pausa||busy||drag||(!manual&&(mode!=='none'||anim)))return;
  const kind=manual?'talk':initiative(state,first);
  if(state.config.ai){
    try{await call('pet_think',{kind,text:'',auto:true});return}
    catch(e){if(e==='busy')return;}
  }
  if(kind==='draw'||kind==='sketch')draw();else greet();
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
  if(state.config.andar&&!reduced.matches){
    const wander=()=>{
      visit().catch(()=>{});
      roamTimer=setTimeout(wander,4400+Math.random()*4600);
    };
    roamTimer=setTimeout(wander,1200+Math.random()*1700);
  }
  if(state.config.ritmo!=='quieta'){
    const next=()=>{
      if(!state?.ativo||state.pausa)return;
      const first=!welcomed;
      if(!drag&&!busy&&mode==='none'&&!anim){welcomed=true;surprise(first).catch(()=>{});}
      idleTimer=setTimeout(next,welcomed?(state.config.ritmo==='curiosa'?155000:69000)*(1+Math.random()*.45):8500);
    };
    idleTimer=setTimeout(next,welcomed?75000:4600);
  }
}

function show(next,ttl=0){
  clearTimeout(hideTimer);
  if(next!=='paper')delivery=null;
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
  $('caption').title='';$('caption').textContent=local(theme);
  deliver();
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
  if(kind==='troca'){artwork=null;clearHistory();show('none');return;}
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
  dismissed=false;
  pending=text;
  available();
  try{
    if(!await call('pet_send',text))throw Error();
    if(message.value.trim()===text)message.value='';
  }catch(e){
    pending='';own=false;
    $('answer').textContent=label(state.lang,errorLabel(e))||local('failed');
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
$('draw').onclick=()=>{if(artwork)paintIdea(artwork);else draw()};
$('replay').onclick=()=>!theme&&artwork?paintIdea(artwork):draw(theme);
$('next').onclick=()=>draw();
$('fly').onclick=()=>visit(true);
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
  delivery=null;land();
  if(state.windows&&state.config.perch)surfaces().catch(()=>{});
  if(state.nudge)call('pet_stop_nudge').catch(()=>{});
  plush.setPointerCapture(e.pointerId);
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
  if(!drag.moved){perched=null;drag.moved=true;show('none');}
  p.x=clamp(drag.x+dx,0,bounds.right);
  p.y=clamp(drag.y+dy,bounds.top,bounds.floor);
  paint();
};
plush.onpointerup=e=>{
  if(!drag || e.pointerId!==drag.id)return;
  const {points,moved}=drag;
  drag=null;
  if(!moved){if(mode==='chat')dismiss();else openChat();return;}
  if(!state.pausa)[p.vx,p.vy]=throwSpeed(points,performance.now(),area.scale);
  const edge=dropTarget(ledges,p);
  if(edge&&state.config.perch&&Math.hypot(p.vx,p.vy)<220){
    perched=seatAt(edge,p.x);p.vx=p.vy=0;p.y=edge.y;paint();
  }
  wake();
};
plush.onlostpointercapture=()=>{if(drag){drag=null;wake();}};

function control({state:data,action,theme}){
  if(!data?.ativo)return;
  apply(data,action==='monitor');
  if(action==='visitar'||action==='push')visit(true,action==='push');
  if(action==='rabiscar')draw(theme);
  if(action==='demonstrar')spin();
  if(action==='puxar')surprise(false,true);
}
async function init(){
  const {event}=window.__TAURI__;
  await event.listen('pet-control',e=>control(e.payload));
  await event.listen('pet-idea',e=>onIdea(e.payload));
  await event.listen('pet-thinking',e=>{
    const img=$('body').querySelector('img');
    clearTimeout(spinTimer);
    img.src=e.payload?'osage-costas.png':'osage.png';
    $('thinking').hidden=!e.payload;
  });
  setInterval(followWindow,350);
  await event.listen('pet-chat',e=>chatEvent(e.payload));
  const palette=value=>document.body.dataset.tema=value;
  await event.listen('pet-palette',e=>palette(e.payload));
  palette(await call('pet_palette'));
  apply(await call('pet_ready'));
  available();
  reduced.addEventListener('change',schedule);
  // Re-evaluate work area and scale after display changes. No global input polling.
  setInterval(async()=>{
    if(drag||anim||moving)return;
    const data=await call('pet_screen').catch(()=>null);
    if(data && (data.versao!==state.versao || data.area.width!==state.area.width ||
        data.area.height!==state.area.height || data.topology!==state.topology))apply(data,true);
  },10000);
}
init().catch(()=>call('pet_close').catch(()=>{}));
