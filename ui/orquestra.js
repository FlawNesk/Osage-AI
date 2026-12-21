/* Só os níveis e as pistas musicais chegam à interface. O áudio fica no Rust. */
(()=>{
  const textos={
    ligar:['Start Orchestra','Activar Orquesta','オーケストラを開始','Ligar Orquestra'],
    desligar:['Stop Orchestra','Desactivar Orquesta','オーケストラを停止','Desligar Orquestra'],
    saida:['Default audio output','Salida de audio predeterminada','既定の音声出力','Saída de áudio padrão'],
    aviso:[
      'Reacts to everything on the default audio output, including games and notifications. Local analysis only. No microphone or recording.',
      'Reacciona a todo el audio de la salida predeterminada, incluidos juegos y notificaciones. Análisis local, sin micrófono ni grabación.',
      'ゲームや通知を含む、既定の音声出力のすべての音に反応します。端末内で解析し、マイクの使用や録音はしません。',
      'Reage a todo o som da saída padrão, inclusive jogos e notificações. Análise local, sem microfone e sem gravação.'
    ],
    windows:[
      'Cannot monitor the default Windows output. Check your playback device and try again.',
      'No se puede acceder a la salida predeterminada de Windows. Comprueba el dispositivo de reproducción e inténtalo de nuevo.',
      'Windows の既定の出力にアクセスできません。再生デバイスを確認して再試行してください。',
      'Saída de som indisponível. Confira a saída padrão do Windows e ligue a Orquestra de novo.'
    ],
    parec:[
      'Install parec (pulseaudio-utils) to monitor the default output.',
      'Instala parec (pulseaudio-utils) para analizar la salida predeterminada.',
      '既定の音声出力を解析するには parec（pulseaudio-utils）をインストールしてください。',
      'Instale o parec (pulseaudio-utils) para analisar a saída de áudio padrão.'
    ],
    linux:[
      'Cannot monitor the default output. Check PulseAudio or PipeWire-Pulse and try again.',
      'No se puede acceder a la salida predeterminada. Comprueba PulseAudio o PipeWire-Pulse e inténtalo de nuevo.',
      '既定の出力にアクセスできません。PulseAudio または PipeWire-Pulse を確認して再試行してください。',
      'Não foi possível acessar a saída padrão. Confira o PulseAudio ou PipeWire-Pulse e tente de novo.'
    ]
  };
  const texto=chave=>textos[chave][({en:0,es:1,ja:2,'pt-BR':3})[document.documentElement.lang]??0];
  const traduzir=s=>window.osageLocale?.t(s)??s;
  const porId=id=>document.getElementById(id);
  const chat=!!porId('feed'), inicio=!!porId('inicio');
  const reduzir=matchMedia('(prefers-reduced-motion: reduce)');
  const parado=()=>reduzir.matches||document.body.dataset.efeitos==='false';
  const seletor=chat?'#abrir-atividade':'#preferencias';
  const botao=document.createElement('button');
  botao.id='orquestra';
  botao.disabled=true;
  botao.setAttribute('aria-label',traduzir('Modo Orquestra'));
  botao.setAttribute('aria-pressed','false');
  botao.innerHTML='<svg width="17" height="18" viewBox="0 0 18 18" aria-hidden="true"><g fill="currentColor">'+
    [5,11,16,9,5].map((h,i)=>'<rect x="'+(i*3.5+1)+'" y="'+(9-h/2)+'" width="2" height="'+h+'" rx="1"/>').join('')+
    '</g></svg><span>Orquestra</span><b></b>';
  document.querySelector(seletor).before(botao);
  const nome=botao.querySelector('b'), icone=botao.querySelector('g');
  const compacto=matchMedia('(max-width:620px)');
  const campo=document.createElement('div');
  campo.className='controle-musica';
  campo.innerHTML='<label class="campo"><span>Modo Orquestra</span><input type="checkbox" disabled></label>'+
    '<small></small>';
  const opcao=campo.querySelector('input');
  document.querySelector('[data-pagina="Efeitos"]').prepend(campo);
  const erro=document.createElement('div');
  erro.id='erro-musica';erro.hidden=true;
  erro.innerHTML='<span role="alert"></span><button aria-label="Fechar aviso">×</button>';
  erro.lastElementChild.onclick=()=>erro.hidden=true;
  document.body.append(erro);
  const palco=document.createElement('div');
  palco.id='palco-musical';palco.hidden=true;
  palco.setAttribute('aria-hidden','true');
  palco.innerHTML='<canvas></canvas><div class="companhia-musical"></div>'+
    '<div class="maestrina"><img alt=""><i class="batuta"></i></div>';
  if(inicio) document.querySelector('.portrait').append(palco);
  else document.querySelector(chat?'.compose':'#entrada').before(palco);
  const cidade=document.querySelector('.atmosfera');
  const luz=document.createElement('div');
  luz.className='luz-musical';cidade.append(luz);
  // A chuva usa o relógio do palco. O mesmo pingo continua sua trajetória
  // quando o ritmo muda, e as ondas nas poças nascem nos ataques do bumbo.
  const chuva=document.createElement('canvas');
  chuva.className='chuva-musical';chuva.setAttribute('aria-hidden','true');
  cidade.append(chuva);
  const agua=chuva.getContext('2d');
  const gotas=[],ondas=[];
  let reflexo=-Infinity,velocidade=0,passoFundo=31,carga=0;
  const camadas=[.13,.37,.63,.88];
  function chover(dt){
    const escala=Math.min(.81,1344/innerWidth,810/innerHeight);
    const w=Math.round(innerWidth*escala),h=Math.round(innerHeight*escala);
    if(!w||!h) return;
    if(chuva.width!==w||chuva.height!==h){
      chuva.width=w;chuva.height=h;
      gotas.length=ondas.length=0;
    }
    const tema=document.body.dataset.tema==='chuva';
    const {energia,acento,voo,picos}=ritmo;
    const quantidade=Math.min(400,Math.round(w*h/(tema?2380:4800)));
    while(gotas.length<quantidade) gotas.push({x:Math.random()*w,y:Math.random()*h,z:camadas[gotas.length%4]+(Math.random()-.5)*.21});
    agua.clearRect(0,0,w,h);
    velocidade=transicao(velocidade,.19+.21*energia+.49*acento,28,125,dt);
    const vento=.20+ritmo.balanco*.045;
    const alongar=1+.8*acento+.42*picos.pratos;
    agua.strokeStyle=cor;agua.lineCap='round';
    // Quatro traçados por quadro em vez de uma mudança de pincel por gota.
    for(let c=0;c<4;c++){
      agua.globalAlpha=(.12+.42*camadas[c]+.20*acento+.20*picos.pratos)*(tema?1:.76);
      agua.lineWidth=.48+camadas[c]*.7;
      agua.beginPath();
      for(let i=c;i<quantidade;i+=4){
        const g=gotas[i],dy=(.52+g.z)*velocidade*dt;
        g.y+=dy;g.x-=dy*vento;
        if(g.y>h+40){g.y=-35;g.x=Math.random()*w;}
        if(g.x<0) g.x+=w;
        const len=(5+g.z*13)*alongar;
        agua.moveTo(g.x,g.y);agua.lineTo(g.x+len*vento,g.y-len);
      }
      agua.stroke();
    }
    agua.beginPath();agua.fillStyle='#e0f5ff';
    for(let i=3;i<quantidade;i+=4){
      const g=gotas[i];agua.rect(g.x-.7,g.y-1,1.5,2+acento*2);
    }
    agua.fill();
    if(voo>.05){
      agua.beginPath();agua.globalAlpha=voo*.7;agua.fillStyle='#fff1c9';
      for(let i=0;i<quantidade;i+=4) agua.rect(w-gotas[i].x,h-gotas[i].y,1.7,1.7);
      agua.fill();
    }
    if(ritmo.ultimoGrave!==reflexo&&picos.bumbo>.18){
      reflexo=ritmo.ultimoGrave;
      for(const lado of [0,1]){
        ondas.push({x:(lado+(lado?-1:1)*(.035+.21*Math.random()))*w,
          y:(.64+.34*Math.random())*h,idade:0,forca:picos.bumbo});
      }
    }
    for(let i=ondas.length-1;i>=0;i--){
      const o=ondas[i],f=(o.idade+=dt)/580;
      if(f>=1){ondas.splice(i,1);continue;}
      agua.globalAlpha=(1-f)*(.23+.6*o.forca);agua.lineWidth=1;
      const raio=3+36*Math.sqrt(f);
      agua.beginPath();agua.ellipse(o.x,o.y,raio,raio*.17,0,0,2*Math.PI);agua.stroke();
    }
    agua.globalAlpha=1;
  }
  const foco=document.querySelector(chat?'.compose':inicio?'#iniciar-agora':'.entrada .campo');
  const tela=palco.querySelector('canvas'),ctx=tela.getContext('2d');
  const centro=palco.querySelector('.maestrina'),batuta=palco.querySelector('.batuta');
  const ala=palco.querySelector('.companhia-musical');
  const original=document.querySelector(chat?'.pet':'#sprite');
  const logo=document.querySelector('.wordmark .mark');
  const lampadas=[...document.querySelectorAll('.rede ellipse')];
  const feed=document.querySelector(chat?'#feed':'#log');
  const boasVindas=chat?porId('empty'):null;
  const retrato=boasVindas?.querySelector('.paper');
  let ultimaAltura=0;
  function saltarRetrato(){
    if(!retrato) return;
    let y=0;
    if(!emRepouso&&!boasVindas.hidden&&!retrato.hidden){
      const p=ritmo.picos;
      const grave=Math.max(p.bumbo,ritmo.articulacao.baixo*.42,p.caixa*.23);
      const forca=ritmo.rajada?9:14;
      y=grave*forca+ritmo.voo*(4+1.6*Math.sin(ritmo.fase*1.65));
      y=Math.round(y*10)/10;
    }
    if(y===ultimaAltura) return;
    ultimaAltura=y;
    // A projeção é independente. Só deslocar a camada pronta na composição.
    retrato.style.transform=y?'translate3d(0,'+(-y)+'px,0)':'';
  }
  let ligada=false,ultima='',versao=0,consulta=0,quadro=0,origem='',artistas=[],emRepouso=true;
  let dados={},largura=0,altura=0,cor='',gradiente,tempoTela=0;
  let brilho;
  let ritmo=new RitmoOrquestra(),ultimaNota=-Infinity,ultimoSom=-Infinity;
  const papeis=[['bumbo','baixo'],['melodia','voz'],['caixa','pratos'],['esquerda','direita']];
  const barras=new Float32Array(32),notas=[];
  function soltarNota(papel,t){
    const artista=artistas.find(a=>a.papel===papel);
    if(!artista||notas.length>=3||altura<60||t-ultimaNota<260) return;
    ultimaNota=t;
    notas.push({x:parseFloat(artista.ator.style.left)/100,lado:artista.lado,idade:0,simbolo:papel==='voz'?'♫':'♪'});
  }
  const limitar=(v,min,max)=>Math.min(max,Math.max(min,v));
  const transicao=(v,alvo,ataque,volta,dt)=>v+(alvo-v)*(1-Math.exp(-dt/(alvo>v?ataque:volta)));

  function tamanho(){
    if(!ligada) return;
    const escala=Math.min(2,devicePixelRatio);
    largura=tela.clientWidth;altura=tela.clientHeight;
    if(!largura||!altura) return;
    tela.width=Math.round(largura*escala);tela.height=Math.round(altura*escala);
    ctx.setTransform(escala,0,0,escala,0,0);
    cor=getComputedStyle(document.body).getPropertyValue('--acento').trim()||'#c5deef';
    brilho=ctx.createRadialGradient(largura*.5,altura,0,largura*.5,altura,altura*2.1);
    brilho.addColorStop(0,'#f9daa0');brilho.addColorStop(1,'transparent');
    gradiente=ctx.createLinearGradient(0,altura,0,0);
    gradiente.addColorStop(0,cor);gradiente.addColorStop(.6,cor);gradiente.addColorStop(1,'#ffdcac');
    espectro();
  }
  function espectro(dt=0){
    if(!gradiente||!largura) return;
    ctx.clearRect(0,0,largura,altura);
    const n=Math.max(18,Math.round(largura/11)),passo=largura/(2*n);
    const alto=altura*(inicio?.84:.82);
    ctx.fillStyle=gradiente;
    for(let i=0;i<n;i++){
      const f=i/n,indice=f*30;
      const k=Math.floor(indice);
      const nivel=barras[k]+(barras[k+1]-barras[k])*(indice-k);
      const vizinhos=(barras[Math.max(0,k-1)]+barras[k+1])*.5;
      const valor=.73*nivel+.27*vizinhos;
      const afastamento=largura*.5-(i+.5)*passo;
      const ganho=.43+.57*Math.sin(Math.PI*f);
      const h=2+Math.min(alto,alto*valor*1.5)*ganho;
      const espessura=Math.min(3.2,passo*.52);
      const x=largura*.5-afastamento-espessura/2;
      const outro=largura-x-espessura;
      ctx.globalAlpha=.19+valor*.36;
      ctx.fillRect(x,altura-h,espessura,h);
      ctx.fillRect(outro,altura-h,espessura,h);
      if(h>7){
        ctx.globalAlpha=.45+valor*.5;
        ctx.fillRect(x,altura-h-2,espessura,1.5);
        ctx.fillRect(outro,altura-h-2,espessura,1.5);
      }
    }
    if(ritmo.voo>.03){
      ctx.fillStyle=brilho;ctx.globalAlpha=.31*ritmo.voo;
      ctx.fillRect(0,0,largura,altura);
      ctx.fillStyle='#ffedc3';
      for(let i=0;i<24;i++){
        const f=(ritmo.fase*.075+i*.37)%1;
        ctx.globalAlpha=ritmo.voo*.76*Math.sin(f*Math.PI);
        ctx.fillRect((i+.5)*largura/24+4*Math.sin(f*6+i),altura*(1-f),1.65,1.65);
      }
    }
    ctx.font='15px "Segoe UI Symbol",sans-serif';
    for(let i=notas.length-1;i>=0;i--){
      const nota=notas[i];
      nota.idade+=dt;
      const f=nota.idade/840;
      if(f>=1){notas.splice(i,1);continue;}
      ctx.globalAlpha=.82*Math.sin(Math.PI*f);
      ctx.fillStyle=nota.lado>0?'#ffdaa3':cor;
      ctx.fillText(nota.simbolo,nota.x*largura+nota.lado*Math.sin(f*4)*11,altura*(.72-.6*f));
    }
    ctx.globalAlpha=1;
  }
  function encontro(de,ator){
    if(!de||!de.width||parado()) return;
    const r=ator.getBoundingClientRect();
    const dx=de.left+de.width/2-r.left-r.width/2;
    const dy=de.bottom-r.bottom;
    // A posição de repouso também inclui a centralização de 50% do CSS.
    ator.animate([{translate:'calc(-50% + '+dx+'px) '+dy+'px',opacity:.64},{translate:'-50% 0px',opacity:1}],
      {duration:400,easing:'cubic-bezier(.2,.76,.24,1)'});
  }
  function juntar(anteriores=[],regente=null){
    ala.replaceChildren();artistas=[];
    if(!ligada) return;
    const turma=document.body.dataset.turma;
    centro.hidden=!origem;
    if(!origem) return;
    centro.firstChild.src=origem;
    encontro(regente,centro);
    if(turma==='solo') return;
    const pares=turma==='festa'?4:3;
    for(let i=0;i<pares;i++) for(const lado of [-1,1]){
      const ator=document.createElement('div');
      ator.className='musicista naipe-'+i;
      const img=document.createElement('img');img.src=origem;img.alt='';
      ator.append(img);
      ator.style.left=(50+lado*(15+i*26/(pares-1)))+'%';
      ala.append(ator);
      const papel=papeis[i][lado<0?0:1];
      ator.dataset.papel=papel;
      artistas.push({ator,lado,papel});
    }
    if(anteriores.length) artistas.forEach(({ator},j)=>encontro(anteriores[j%anteriores.length],ator));
  }
  function natural(){
    cancelAnimationFrame(quadro);quadro=tempoTela=0;
    if(emRepouso) return;
    ritmo=new RitmoOrquestra();
    emRepouso=true;
    cidade.classList.remove('com-som');
    saltarRetrato();
    notas.length=ondas.length=0;barras.fill(0);
    agua.clearRect(0,0,chuva.width,chuva.height);
    reflexo=-Infinity;velocidade=0;
    for(const obj of [centro,batuta,...artistas.map(a=>a.ator)]) obj.style.removeProperty('transform');
    luz.style.opacity='0';
    foco.style.removeProperty('--pulso-musical');
    for(const lampada of lampadas) lampada.style.removeProperty('opacity');
    logo?.style.removeProperty('rotate');
    for(const barra of icone.children) barra.style.removeProperty('scale');
    espectro();
  }
  function tocar(){
    quadro=0;
    if(!ligada||parado()||document.hidden) return;
    quadro=requestAnimationFrame(tocar);
    const t=performance.now();
    if(ritmo.ultimo===null||t-ritmo.ultimo>=14) desenhar(t);
  }
  function desenhar(t){
    if(emRepouso) cidade.classList.add('com-som');
    emRepouso=false;
    const {ativo,dt}=ritmo.avancar(t);
    if(ritmo.repouso){natural();return;}
    saltarRetrato();
    if(ritmo.notaPendente){
      if(ativo) soltarNota(ritmo.notaPendente,t);
      ritmo.notaPendente='';
    }
    const {acento,energia,balanco,frase,bandas,pistas}=ritmo;
    const escala=limitar(altura/90,.43,1.28);
    for(const {ator,lado,papel} of artistas){
      const {x,y,giro}=ritmo.pose(papel,lado);
      ator.style.transform='translate3d('+x.toFixed(2)+'px,'+(-y*escala).toFixed(2)+'px,0) rotate('+giro.toFixed(2)+'deg)';
    }
    const canto=pistas.canto*pistas.voz;
    const gesto=balanco*frase;
    centro.style.transform='translateY('+(-escala*(acento*6+frase*2+ritmo.voo*(21+3*Math.sin(ritmo.fase*1.65)))).toFixed(2)+'px) rotate('+(gesto*6-canto*4).toFixed(2)+'deg)';
    batuta.style.transform='rotate('+(-43+acento*53+gesto*19-canto*14).toFixed(2)+'deg)';
    // Atualizar a luz e o espectro à metade da taxa de poses.
    tempoTela+=dt;
    // Prioridade às poses. Com quadros lentos, reduzir apenas a pintura ambiente.
    carga+=.08*((dt>31?1:0)-carga);
    if(carga>.32) passoFundo=48;
    else if(carga<.12) passoFundo=31;
    if(tempoTela<passoFundo) return;
    for(let i=0;i<barras.length;i++) barras[i]=transicao(barras[i],ativo?dados.barras[i]:0,25,ativo?90:46,tempoTela);
    if(!document.body.classList.contains('wall-on')&&document.body.dataset.safe!=='true'){
      chover(tempoTela);
      luz.style.opacity=String(energia*.22+acento*.20+ritmo.voo*.2);
      if(document.body.dataset.cidade!=='false')
        for(const lampada of lampadas) lampada.style.opacity=String(.55+acento*.45);
    }
    foco.style.setProperty('--pulso-musical',(.12+acento*.50+frase*.15).toFixed(2));
    if(logo) logo.style.rotate=(gesto*8).toFixed(1)+'deg';
    for(let i=0;i<5;i++) icone.children[i].style.scale='1 '+(.33+1.04*bandas[i%3]).toFixed(2);
    espectro(tempoTela);
    tempoTela=0;
  }
  function quadroAtual(){
    if(document.hidden||parado()) natural();
    else if(dados.estado==='som'){
      if(!quadro) quadro=requestAnimationFrame(tocar);
      // Se o WebView atrasar o próximo desenho, deixar pronta a pose atual
      // com a medição recém-chegada, sem acumular quadros para reproduzir depois.
      const t=performance.now();
      if(ritmo.ultimo===null||t-ritmo.ultimo>38) desenhar(t);
    }
  }
  function ativar(v){
    if(ligada===v) return;
    const anteriores=v?[...document.querySelectorAll('.mini img')].map(img=>img.getBoundingClientRect()):[];
    const regente=v?original?.getBoundingClientRect():null;
    const noFim=feed&&feed.scrollHeight-feed.clientHeight-feed.scrollTop<42;
    ligada=v;
    document.body.dataset.orquestra=v?'ativa':'desligada';
    palco.hidden=!v;
    if(v){tamanho();juntar(anteriores,regente);}
    else{natural();juntar();centro.firstChild.removeAttribute('src');}
    if(noFim) feed.scrollTop=feed.scrollHeight;
  }
  function atualizarRotulos(d,agora,forcar=false){
    const on=ligada;
    if(d.estado==='erro'){
      erro.firstElementChild.textContent=Object.hasOwn(textos,d.codigo)?texto(d.codigo):traduzir(d.mensagem);
    }
    let estado='';
    if(d.estado==='som'){
      const faixa=d.bpm?(d.bpm<94?'Lento':d.bpm<134?'Moderado':'Rápido'):'';
      estado=faixa?faixa+' · '+d.bpm+' BPM':'Som ativo';
    }else if(d.estado==='silencio') estado=ultima&&agora-ultimoSom<450?ultima:'Aguardando som';
    else if(d.estado==='iniciando') estado='Conectando…';
    if(forcar||estado!==ultima||botao.disabled){
      ultima=estado;
      const curto=d.bpm?d.bpm+' BPM':d.estado==='som'?'Ativa':'Espera';
      nome.textContent=traduzir(on&&compacto.matches&&chat?curto:estado);
      const acao=on?texto('desligar')+' · '+traduzir(estado):texto('ligar')+' · '+texto('saida');
      botao.setAttribute('aria-label',acao);
      botao.setAttribute('aria-pressed',String(on));
      botao.title=acao+' · '+texto(on?'saida':'aviso');
      opcao.checked=on;
    }
  }
  function idioma(){
    campo.querySelector('small').textContent=texto('aviso');
    atualizarRotulos(dados,performance.now(),true);
  }
  idioma();
  document.addEventListener('osage-language',idioma);
  function mostrar(d,viagem=0){
    const agora=performance.now();
    dados=d;
    if(!document.hidden&&!parado()) ritmo.receber(d,agora,viagem);
    ativar(['iniciando','som','silencio'].includes(d.estado));
    if(d.estado==='erro') erro.hidden=false;
    if(d.estado==='som') ultimoSom=agora;
    atualizarRotulos(d,agora);
    if(ligada) quadroAtual();
  }
  function programar(id){
    if(!ligada||id!==versao||document.hidden) return;
    const silencio=dados.estado==='silencio'&&performance.now()-ultimoSom>1600;
    // With motion disabled only the status label needs updates.
    consulta=setTimeout(()=>consultar(id),parado()?500:silencio?96:24);
  }
  function falha(){
    mostrar({estado:'erro',mensagem:'Não foi possível acessar o som. Tente ligar a Orquestra de novo.'});
    window.osage?.api?.orquestra_definir(false).catch(()=>{});
  }
  async function consultar(id){
    try{
      const inicio=performance.now();
      const d=await osage.api.orquestra_estado();
      if(id!==versao) return;
      mostrar(d,(performance.now()-inicio)/2);programar(id);
    }catch{if(id===versao) falha();}
  }
  async function definir(v){
    const id=++versao;
    clearTimeout(consulta);
    botao.disabled=opcao.disabled=true;erro.hidden=true;
    // Preparar a companhia enquanto o dispositivo abre.
    if(v) mostrar({estado:'iniciando'});
    try{
      const d=await osage.api.orquestra_definir(v);
      if(id!==versao) return;
      mostrar(d);programar(id);
    }catch{if(id===versao) falha();}
    finally{botao.disabled=opcao.disabled=false;}
  }
  botao.onclick=()=>definir(!ligada);
  opcao.onchange=()=>definir(opcao.checked);
  painel.pronta.then(async()=>{
    if(!window.osage?.api?.orquestra_estado) return;
    await consultar(versao);
    botao.disabled=opcao.disabled=false;
  });
  document.addEventListener('pelucia',e=>{
    if(origem===e.detail) return;
    origem=e.detail;
    if(ligada) juntar();
  });
  new ResizeObserver(tamanho).observe(palco);
  new MutationObserver(()=>{
    if(ligada){tamanho();juntar();quadroAtual();}
  }).observe(document.body,{attributes:true,attributeFilter:['data-tema','data-efeitos','data-turma']});
  reduzir.addEventListener('change',quadroAtual);
  compacto.addEventListener('change',()=>atualizarRotulos(dados,performance.now(),true));
  document.addEventListener('visibilitychange',()=>{
    clearTimeout(consulta);
    if(document.hidden){if(ligada) natural();}
    else if(!botao.disabled) consultar(++versao);
  });
})();
