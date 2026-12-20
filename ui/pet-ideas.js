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
  const values=labels[key];
  return values?.[['en','es','ja','pt-BR'].indexOf(lang)] || values?.[0];
}

export function errorLabel(error){
  switch(error){
    case 'drawing':return 'drawing';
    case 'busy':return 'wait';
    case 'offline':return 'noModel';
    case 'model':case 'vision':case 'permission':return error;
    default:return 'failed';
  }
}

// Only accept bounded numeric polylines. Model text is never SVG or CSS.
export function strokes(lines){
  if(!Array.isArray(lines) || lines.length>128)return [];
  const paths=[];
  let count=0;
  for(const line of lines){
    if(!Array.isArray(line) || line.length<2 || (count+=line.length)>4096)return [];
    let length=0, d='';
    for(const [i,point] of line.entries()){
      if(!Array.isArray(point) || point.length!==2)return [];
      const [x,y]=point;
      if(!Number.isFinite(x) || !Number.isFinite(y) || x<0 || x>200 || y<0 || y>138)return [];
      if(i)length+=Math.hypot(x-line[i-1][0],y-line[i-1][1]);
      d+=(i?'L':'M')+x+' '+y;
    }
    if(length>0)paths.push({d,length});
  }
  return paths;
}

export function trace(svg,paths,reduced){
  svg.replaceChildren();
  const total=paths.reduce((sum,item)=>sum+item.length,0);
  const speed=Math.min(5,4400/total);
  let delay=0;
  for(const {d,length} of paths){
    const path=document.createElementNS('http://www.w3.org/2000/svg','path');
    path.setAttribute('d',d);
    svg.append(path);
    if(reduced || !path.animate)continue;
    const duration=length*speed+900/paths.length;
    path.style.strokeDasharray=String(length+1);
    path.animate([{strokeDashoffset:String(length+1)},{strokeDashoffset:'0'}],
      {duration,delay,fill:'backwards'});
    delay+=duration;
  }
}
