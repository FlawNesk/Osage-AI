import {t} from './pet-shared.js';
export {trace} from './pet-sketch.js';

const labels={
  look:['Comment on screen','Comentar pantalla','画面にひとこと','Comentar tela'],
  sketchScreen:['Sketch screen','Dibujar pantalla','画面を描く','Desenhar tela'],
  sharing:['These buttons send the selected screen to your model.','Estos botones envían la pantalla elegida al modelo.','このボタンで選択中の画面をモデルに送信します。','Esses botões enviam a tela escolhida ao modelo.'],
  offline:['Offline. Using a local preview.','Sin conexión. Vista previa local.','オフラインのためローカルで表示します。','Sem conexão. Usando uma prévia local.'],
  drawing:['Make a drawing first.','Haz un dibujo primero.','先に絵を描いてください。','Faça um desenho primeiro.'],
  noModel:['Offline. Connect a model in Settings.','Sin conexión. Conecta un modelo en Ajustes.','オフラインです。設定でモデルを接続してください。','Offline. Conecte um modelo nas Preferências.'],
  wait:['The chat is busy. Try again shortly.','El chat está ocupado. Inténtalo en un momento.','会話中です。少し待ってからお試しください。','O chat está ocupado. Tente daqui a pouco.'],
  vision:['Check screen access and choose a model with vision.','Revisa el permiso de pantalla y elige un modelo con visión.','画面の許可を確認し、画像対応モデルを選んでください。','Confira o acesso à tela e escolha um modelo com visão.'],
  model:['Check the selected model in Settings.','Revisa el modelo en Ajustes.','設定で選択したモデルを確認してください。','Confira o modelo selecionado nas Preferências.'],
  permission:['Check permissions in Desktop companion.','Revisa los permisos de la compañera de escritorio.','デスクトップの仲間の許可を確認してください。','Confira as permissões em Companhia no desktop.'],
  againArt:['View sketch','Ver dibujo','絵を見る','Ver desenho']
};
export function label(lang,key){
  if(['unavailable','auth','rate','rejected'].includes(key)){
    const translated=t(lang,key);
    return translated===key?t(lang,'failed'):translated;
  }
  const values=labels[key];
  return values?.[['en','es','ja','pt-BR'].indexOf(lang)] || values?.[0];
}

export function errorLabel(error){
  switch(error){
    case 'drawing':return 'drawing';
    case 'busy':return 'wait';
    case 'offline':return 'noModel';
    case 'unavailable':case 'auth':case 'rate':case 'rejected':
    case 'model':case 'vision':case 'permission':return error;
    default:return 'failed';
  }
}

// Keep this numeric drawing language and its budgets in sync with imagination.rs.
const inside=(x,y)=>x>=0&&x<=200&&y>=0&&y<=138;
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const pair=point=>point.join(' ');

// Interpolate knots with cubic Hermite splines. Short adjacent spans limit
// each tangent to prevent loops around tightly spaced details. Bound opposite
// handles together to keep the join smooth even at the page edges.
function smooth(points,closed){
  const knots=points.filter((p,i)=>!i||distance(p,points[i-1]));
  if(closed&&!distance(knots[0],knots.at(-1)))knots.pop();
  const n=knots.length;
  const handles=knots.map(([x,y],i)=>{
    const before=knots[i-1]??knots[closed?n-1:0];
    const after=knots[i+1]??knots[closed?0:n-1];
    const a=distance(before,knots[i]), b=distance(after,knots[i]);
    if(!a||!b)return [before,after].map(p=>[(2*x+p[0])/3,(2*y+p[1])/3]);
    const dx=after[0]-before[0], dy=after[1]-before[1];
    const scale=Math.min(Math.min(a,b)/(3*(a+b)),
      dx?Math.min(x,200-x)/Math.abs(dx):1,dy?Math.min(y,138-y)/Math.abs(dy):1);
    return [[x-dx*scale,y-dy*scale],[x+dx*scale,y+dy*scale]];
  });
  let d='M'+pair(knots[0]);
  for(let i=1;i<n+Number(closed);i++){
    const j=i%n;
    d+='C'+pair(handles[i-1][1])+' '+pair(handles[j][0])+' '+pair(knots[j]);
  }
  return d+(closed?'Z':'');
}

function pathThrough(kind,points){
  const n=points.length, first=points[0];
  if(n<2||n>96||points.some(([x,y])=>!inside(x,y)))return null;
  const other=points.find(p=>distance(first,p)>0);
  if(!other)return null;
  const closed=kind==='poly'||kind==='loop';
  if(closed&&!points.some(([x,y])=>
    (x-first[0])*(other[1]-first[1])!==(y-first[1])*(other[0]-first[0])))return null;
  // A DOM-free estimate. trace measures the final path in the browser.
  let length=closed?distance(first,points.at(-1)):0;
  for(let i=1;i<n;i++)length+=distance(points[i-1],points[i]);
  if(kind==='curve'||kind==='loop')return n>=3?{d:smooth(points,closed),length}:null;
  let op;
  if(kind==='line'||kind==='poly')op='L';
  else if(kind==='quad'&&n>=3&&n%2===1)op='Q';
  else if(kind==='cubic'&&n>=4&&n%3===1)op='C';
  else return null;
  const d='M'+pair(first)+op+points.slice(1).map(pair).join(op==='L'?'L':' ')+(closed?'Z':'');
  return {d,length};
}

function oval([x,y,rx,ry,tilt=0]){
  if(rx<.5||ry<.5||Math.abs(tilt)>180)return null;
  const rad=tilt*Math.PI/180, c=Math.cos(rad), s=Math.sin(rad);
  const dx=Math.hypot(rx*c,ry*s), dy=Math.hypot(ry*c,rx*s);
  if(!inside(x-dx,y-dy)||!inside(x+dx,y+dy))return null;
  const start=pair([x-rx*c,y-rx*s]), end=pair([x+rx*c,y+rx*s]);
  const arc='A'+rx+' '+ry+' '+tilt+' 1 0 ';
  const length=Math.PI*(3*(rx+ry)-Math.sqrt((3*rx+ry)*(rx+3*ry)));
  return {d:'M'+start+arc+end+arc+start+'Z',length};
}

function box([x,y,w,h,r=0]){
  if(w<1||h<1||r<0||2*r>Math.min(w,h)||!inside(x,y)||!inside(x+w,y+h))return null;
  const right=x+w, bottom=y+h;
  const corner=r?'A'+r+' '+r+' 0 0 1 ':'L';
  const d='M'+pair([x+r,y])+'H'+(right-r)+corner+pair([right,y+r])+
    'V'+(bottom-r)+corner+pair([right-r,bottom])+'H'+(x+r)+corner+pair([x,bottom-r])+
    'V'+(y+r)+corner+pair([x+r,y])+'Z';
  return {d,length:2*(w+h)+(2*Math.PI-8)*r};
}

function shape(line){
  if(!line||typeof line!=='object'||!Object.hasOwn(line,'kind')||!Object.hasOwn(line,'p')||
    Object.keys(line).some(key=>!['kind','p','fill','width'].includes(key)))return null;
  const {kind,p,width=2,fill='none'}=line;
  if(!Array.isArray(p)||p.length>192||!Number.isFinite(width)||width<.75||width>4||
    !['none','paper','shade','ink','accent'].includes(fill)||
    (fill!=='none'&&!['loop','poly','box','oval','dot'].includes(kind)))return null;
  for(const number of p)if(!Number.isFinite(number))return null;
  let path, cost=2;
  if(kind==='oval'||kind==='box'){
    if(p.length!==4&&p.length!==5)return null;
    path=kind==='oval'?oval(p):box(p);
  }else if(kind==='dot'){
    if(p.length!==3)return null;
    path=oval([...p,p[2]]);
  }else{
    if(p.length%2)return null;
    const points=[];
    for(let i=0;i<p.length;i+=2)points.push([p[i],p[i+1]]);
    cost=points.length;
    path=pathThrough(kind,points);
  }
  if(!path)return null;
  const dot=kind==='dot';
  return {path:{...path,width,fill:dot&&fill==='none'?'ink':fill,dot},cost};
}

// Reject the entire drawing if a layer is invalid. Dropping layers would
// also change edit indices. Preserve sharp corners in older polylines.
export function strokes(lines){
  if(!Array.isArray(lines)||!lines.length||lines.length>48)return [];
  const paths=[];
  let count=0;
  for(const line of lines){
    if(Array.isArray(line)){
      if(line.length>96)return [];
      for(const pt of line){
        if(!Array.isArray(pt)||pt.length!==2||!Number.isFinite(pt[0])||!Number.isFinite(pt[1]))return [];
      }
      const path=pathThrough('line',line);
      if(!path)return [];
      count+=line.length;
      paths.push(path);
    }else{
      const item=shape(line);
      if(!item)return [];
      count+=item.cost;
      paths.push(item.path);
    }
    if(count>320)return [];
  }
  return paths;
}
