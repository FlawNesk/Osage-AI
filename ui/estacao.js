/* A ilustração é construída uma vez. Só os planos inteiros se movem. */
(()=>{
  const fundo=document.querySelector('.atmosfera');
  if(!fundo) return;
  const inicio=!!document.querySelector('.portrait');
  const terminal=!!document.querySelector('#arte-bloco');
  document.body.classList.add(inicio?'entrada-osage':terminal?'diagnostico-osage':'chat-osage');
  const cena=document.createElement('div');
  cena.className='estacao';
  fundo.prepend(cena);
  let semente=37;
  const sorte=()=>((semente=semente*16807%2147483647)/2147483647);
  function camada(classe,conteudo){
    return '<svg class="'+classe+'" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true">'+conteudo+'</svg>';
  }
  function predios(y,altura,cor,vidros){
    let desenho='';
    for(let x=-5;x<1440;){
      const w=19+Math.floor(sorte()*62), top=Math.round(y-altura*(.22+.78*sorte()));
      desenho+='<path fill="'+cor+'" d="M'+x+' '+top+'h'+w+'V910H'+x+'Z"/>';
      if(sorte()<.64) desenho+='<rect x="'+(x+5)+'" y="'+(top-6)+'" width="'+(w*.43)+'" height="7" fill="'+cor+'"/>';
      if(sorte()<.32) desenho+='<path stroke="'+cor+'" stroke-width="2" d="M'+(x+11)+' '+top+'v-23m-6 4h12m-6-4v-6"/>';
      if(vidros) for(let v=top+9;v<y;v+=13){
        for(let u=x+6;u<x+w-9;u+=11){
          if(sorte()>.28) continue;
          desenho+='<rect x="'+u+'" y="'+v+'" width="'+(sorte()<.45?7:4)+'" height="4" opacity="'+(.13+sorte()*.56).toFixed(2)+'" fill="'+(sorte()<.37?'#f8cc99':'#bbd4de')+'"/>';
        }
      }
      x+=w-1;
    }
    return desenho;
  }
  const longe=camada('distancia',predios(595,161,'var(--bairro)',false)+
    '<path d="M0 522L220 466L253 472L295 458L480 526L707 471L786 480L962 544L1181 502L1250 462L1440 429V900H0Z" fill="var(--bairro)" opacity=".6"/>'+
    predios(649,146,'var(--torre)',true));
  function vagao(x){
    let v='<g transform="translate('+x+' 0)"><rect y="0" width="158" height="37" rx="5" fill="#273947"/><rect y="4" width="158" height="2" fill="#91a6b2"/><rect y="26" width="158" height="3" fill="#cb8a74"/>';
    for(let i=0;i<12;i++){
      const porta=[2,6,10].includes(i);
      const dx=i*12.5+5;
      if(porta) v+='<rect x="'+dx+'" y="7" width="10" height="27" fill="#122536"/>';
      v+='<rect x="'+(dx+1)+'" y="10" width="'+(porta?7:9)+'" height="11" rx=".8" fill="'+(sorte()<.3?'#c5c4b1':'#f6d7a4')+'" opacity="'+(.42+sorte()*.53).toFixed(2)+'"/>';
    }
    return v+'<path d="M16 39h31m58 0h31" stroke="#0d1a23" stroke-width="5"/></g>';
  }
  const ponte=camada('ponte','<g transform="translate(0 557)"><g class="trem">'+[0,160,320,480].map(vagao).join('')+
    '<circle cx="636" cy="24" r="2" fill="#ffdfac"/><circle cx="2" cy="24" r="1.8" fill="#e59179"/></g></g>'+
    '<path d="M0 606H1440" stroke="#10212c" stroke-width="18"/><path d="M0 599H1440" stroke="#71818a" stroke-width="2"/>'+
    Array.from({length:8},(_,i)=>'<path fill="#132634" d="M'+(i*205-31)+' 614h70l-20 18v110h-30V632Z"/>').join('')+
    predios(770,142,'var(--telhado)',true));
  const poste=`<g fill="#101c29">
    <path d="M0 0H9L18 870H-9Z"/>
    <path stroke="#101c29" fill="none" stroke-width="4" d="M-42 27H42m-61 35h48m-69 32h74m-44 54h24M-33 28L2 51L36 28M-36 94L1 112L34 94M8 144L86 187H112M3 184L76 183"/>
    <path stroke="#101c29" stroke-width="6" d="M-39 28V17m18 11V15m41 13V15m18 13V15M-37 95V83m25 12V85m40 11V82"/>
    <path fill="none" stroke="#1a2832" stroke-width="2" d="M-36 95Q-15 180 18 121t0 47M32 93Q64 169 -19 190L-9 124M-10 226q-28 41 14 51"/>
    <rect x="-25" y="107" width="20" height="37" rx="5"/><rect x="10" y="86" width="13" height="40" rx="2"/>
    <rect x="-4" y="209" width="19" height="42" rx="2"/><path stroke="#56606a" stroke-width="2" d="M-22 109h13m-13 4h13m-13 25h13"/>
    <path d="M72 185L87 179H118L125 188H72Z"/>
    <ellipse cx="99" cy="191" rx="73" ry="68" fill="url(#luz-poste)"/><path stroke="#ffe4bb" stroke-width="3" d="M80 188H116"/>
    <path fill="#c88773" d="M-5 276H14V281H-5Z"/>
  </g>`;
  const perto=camada('rede',`<defs><radialGradient id="luz-poste"><stop stop-color="#feb579" stop-opacity=".58"/><stop offset=".38" stop-color="#e69c74" stop-opacity=".13"/><stop offset="1" stop-color="#dfa271" stop-opacity="0"/></radialGradient></defs>
    <g class="fios" fill="none" stroke="#152534" stroke-width="1.8">
    <path d="M-12 55Q83 142 124 130 Q448 458 1480 42M-8 98Q53 142 150 127 Q570 462 1490 63M-8 194Q33 198 122 192Q385 410 741 310"/>
    <path d="M-5 258Q115 220 185 197Q460 481 1434 106M-24 188Q150 273 195 126Q388 320 854 308" stroke-width="3.1"/>
    <path d="M1030 6 Q1182 254 1306 292 Q1380 305 1480 125M1080 -40Q1208 223 1342 297Q1417 280 1462 188M1134 -16Q1199 151 1279 288Q1414 372 1465 321"/>
    <path d="M-50 329Q45 389 157 272Q382 591 1293 340Q1360 351 1470 281" stroke-width="3.5"/>
    <path d="M-9 366Q42 412 154 263Q340 584 1283 339" stroke-width=".9"/>
    </g>
    <g transform="translate(160 109) rotate(3)">${poste}</g><g transform="translate(1310 270) scale(-.78 .78)">${poste}</g>
    <g fill="#101c29"><path d="M0 569l72-30 114 37h-12v150H0ZM1200 642l133-60 112 24v126h-223v-88z"/>
    <rect y="674" width="1440" height="235"/></g>
    <g fill="none" stroke="#0a121d" stroke-width="5"><path d="M0 681H1440M0 786H1440M0 816H1440"/>
    ${Array.from({length:25},(_,i)=>'<path d="M'+i*60+' 681v135"/>').join('')}</g>`);
  cena.innerHTML='<div class="claridade"></div><div class="nevoa"></div>'+longe+ponte+perto+'<div class="vinheta"></div>';
  const reduzir=matchMedia('(prefers-reduced-motion:reduce)');
  const palco=document.querySelector('.stage');
  const coberta=()=>document.body.classList.contains('wall-on');
  function permitir(){return !document.hidden && (palco||!coberta()) && document.body.dataset.cidade!=='false' &&
    document.body.dataset.efeitos!=='false' && document.body.dataset.paralaxe!=='false' && !reduzir.matches;}
  let raf=0, x=0,y=0;
  function mover(){
    raf=0;
    const ativo=permitir();
    const dx=ativo?x:0,dy=ativo?y:0;
    // The foreground plush still follows the pointer over a custom wallpaper.
    if(!coberta()){
      cena.style.setProperty('--mx',dx+'px');
      cena.style.setProperty('--my',dy+'px');
    }
    if(palco) palco.style.translate=(-.53*dx)+'px '+(-.55*dy)+'px';
  }
  function centro(){
    if(raf) cancelAnimationFrame(raf);
    x=y=0;mover();
  }
  document.addEventListener('pointermove',e=>{
    if(!permitir()) return;
    x=(.5-e.clientX/innerWidth)*34;
    y=(.5-e.clientY/innerHeight)*19;
    if(!raf) raf=requestAnimationFrame(mover);
  },{passive:true});
  document.documentElement.addEventListener('pointerleave',centro);
  document.addEventListener('visibilitychange',centro);
  reduzir.addEventListener('change',centro);
  new MutationObserver(centro).observe(document.body,{attributes:true,attributeFilter:['data-efeitos','data-paralaxe','data-cidade']});
})();

/* Pictogramas lineares compartilhados entre as três janelas. */
(()=>{
  const formas={
    'alternar-sessoes':'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM9 4v16',
    'voltar-launcher':'M10 5l-7 7 7 7M4 12h16',
    buscar:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0Zm-2 5 5 5',
    'abrir-atividade':'M1.5 12h5L10 4l4.5 16 3-8h5',
    'nova-sessao':'M5 12h14M12 5v14',
    'novo-ambiente':'M3 19V5h7l2 3h9v11H3ZM4 12h16',
    'modelo-chat':'M3 8l9-5 9 5-9 5-9-5Zm0 4 9 5 9-5M3 16l9 5 9-5',
    anexar:'M19 10 10 19a5 5 0 1 1-7-7l10-9a3.6 3.6 0 0 1 5 5L8 17a2 2 0 0 1-3-3l9-8',
    send:'M12 20V4m-7 7 7-7 7 7',
    preferencias:'M3 7h6m4 0h8M3 17h10m4 0h4M9 7a2 2 0 1 1 4 0 2 2 0 1 1-4 0Zm4 10a2 2 0 1 1 4 0 2 2 0 1 1-4 0Z'
  };
  formas.configurar=formas.preferencias;
  formas['abrir-projeto']=formas['novo-ambiente'];
  for(const [id,d] of Object.entries(formas)){
    const b=document.getElementById(id);
    if(!b || document.querySelector('#arte-bloco')&&id!=='preferencias') continue;
    const ico=document.createElementNS('http://www.w3.org/2000/svg','svg');
    const tam=id==='send'?20:id==='preferencias'?18:16;
    for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:tam,height:tam,fill:'none',stroke:'currentColor',
      'stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'icone-osage'})) ico.setAttribute(k,v);
    const p=document.createElementNS(ico.namespaceURI,'path');
    p.setAttribute('d',d);ico.append(p);
    const texto=b.textContent.trim();
    b.replaceChildren(ico);
    if(!['buscar','send','preferencias'].includes(id)){
      const span=document.createElement('span');
      span.className='ico-texto';span.textContent=texto;
      b.append(span);
      b.setAttribute('aria-label',texto);
    }
  }
})();
