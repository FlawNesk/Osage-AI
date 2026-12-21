/* Mantém a pelúcia principal no ponto em que foi pega. Ao soltar, a velocidade
   recente se dissipa em vez de continuar até uma distância fixa. */
(() => {
  const pet=document.querySelector('.pet');
  if(!pet) return;
  const reduzido=matchMedia('(prefers-reduced-motion: reduce)');
  const suave=()=>!reduzido.matches && document.body.dataset.efeitos!=='false' &&
    document.body.dataset.inercia!=='false';
  let arraste=null, quadro=0;
  const limitar=(v,min,max)=>Math.max(min,Math.min(v,max));
  function mover(x,y){
    pet.classList.add('livre');
    const novoX=limitar(x,4,innerWidth-pet.offsetWidth-4);
    const novoY=limitar(y,4,innerHeight-pet.offsetHeight-4);
    pet.style.left=novoX+'px';
    pet.style.top=novoY+'px';
    return [novoX,novoY];
  }
  function parar(){
    cancelAnimationFrame(quadro);
    quadro=0;
    pet.classList.remove('deslizando');
    pet.style.removeProperty('rotate');
  }
  function voltar(){
    parar();
    arraste=null;
    pet.classList.remove('livre','arrastando');
    pet.style.removeProperty('left');
    pet.style.removeProperty('top');
  }
  function deslizar(vx,vy){
    const atrito=130;
    const velocidade=Math.hypot(vx,vy);
    if(!suave()||velocidade<.035) return;
    const fator=Math.min(1,.88/velocidade);
    vx*=fator;vy*=fator;
    let x=parseFloat(pet.style.left),y=parseFloat(pet.style.top);
    let anterior=performance.now();
    pet.classList.add('deslizando');
    function animar(agora){
      const dt=Math.max(0,agora-anterior);
      anterior=agora;
      const restante=Math.exp(-dt/atrito);
      const dx=x+vx*atrito*(1-restante),dy=y+vy*atrito*(1-restante);
      [x,y]=mover(dx,dy);
      vx=x===dx?vx*restante:0;
      vy=y===dy?vy*restante:0;
      pet.style.rotate=(vx*5)+'deg';
      if(Math.hypot(vx,vy)<.012||!suave()||pet.hidden) parar();
      else quadro=requestAnimationFrame(animar);
    }
    quadro=requestAnimationFrame(animar);
  }
  pet.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||arraste) return;
    parar();
    const r=pet.getBoundingClientRect();
    arraste={id:e.pointerId,ox:e.clientX-r.left,oy:e.clientY-r.top,
      x:e.clientX,y:e.clientY,t:e.timeStamp,vx:0,vy:0,moveu:false};
    pet.setPointerCapture(e.pointerId);
  });
  pet.addEventListener('pointermove',e=>{
    const a=arraste;
    if(!a||a.id!==e.pointerId) return;
    const dx=e.clientX-a.x,dy=e.clientY-a.y;
    if(!a.moveu&&Math.hypot(dx,dy)<3) return;
    const dt=Math.max(5,e.timeStamp-a.t);
    const peso=1-Math.exp(-dt/24);
    a.vx+=(dx/dt-a.vx)*peso;
    a.vy+=(dy/dt-a.vy)*peso;
    a.x=e.clientX;a.y=e.clientY;a.t=e.timeStamp;a.moveu=true;
    pet.classList.add('arrastando');
    mover(a.x-a.ox,a.y-a.oy);
    if(suave()) pet.style.rotate=limitar(a.vx*5,-7,7)+'deg';
  });
  function soltar(e){
    const a=arraste;
    if(!a||a.id!==e.pointerId) return;
    arraste=null;
    pet.classList.remove('arrastando');
    parar();
    if(a.moveu&&e.type==='pointerup'){
      const pausa=Math.exp(-Math.max(0,e.timeStamp-a.t)/45);
      deslizar(a.vx*pausa,a.vy*pausa);
    }
  }
  for(const tipo of ['pointerup','pointercancel','lostpointercapture']) pet.addEventListener(tipo,soltar);
  pet.addEventListener('dblclick',voltar);
  pet.addEventListener('keydown',e=>{
    if(e.key==='Home'){e.preventDefault();voltar();return;}
    const passo={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];
    if(!passo)return;
    e.preventDefault();
    parar();
    const r=pet.getBoundingClientRect();
    mover(r.left+passo[0],r.top+passo[1]);
  });
  function ajustar(){
    parar();
    if(pet.classList.contains('livre')&&!pet.hidden){
      const r=pet.getBoundingClientRect();
      mover(r.left,r.top);
    }
  }
  window.addEventListener('resize',ajustar);
  document.addEventListener('visibilitychange',parar);
  reduzido.addEventListener('change',parar);
  new MutationObserver(parar).observe(document.body,{attributes:true,attributeFilter:['data-efeitos','data-inercia','data-pelucia']});
  pet.addEventListener('load',ajustar);
})();

/* As miniaturas só ocupam as margens livres. A original continua arrastável. */
(()=>{
  const campo=document.querySelector('.compose')||document.querySelector('.entrada .campo');
  const palco=document.createElement('div');
  palco.id='miniaturas';palco.setAttribute('aria-hidden','true');
  document.body.append(palco);
  const menos=matchMedia('(prefers-reduced-motion: reduce)');
  const tipos=['passos','pulos','escalada','jato','corrida','saltos','voo'];
  let fonte='',agendado=0;
  let base=[];
  // A textura é desenhada como object-fit:contain alinhada embaixo. Para cada
  // coluna basta guardar o ponto opaco mais baixo, uma vez por PNG.
  async function medir(src){
    const img=new Image();
    img.src=src;
    const lado=96;
    const pontos=[];
    try {
      await img.decode();
      if(src!==fonte) return;
      const amostra=document.createElement('canvas');
      amostra.width=amostra.height=lado;
      const ctx=amostra.getContext('2d',{willReadFrequently:true});
      const k=lado/Math.max(img.naturalWidth,img.naturalHeight);
      const w=img.naturalWidth*k,h=img.naturalHeight*k;
      ctx.drawImage(img,(lado-w)/2,lado-h,w,h);
      const rgba=ctx.getImageData(0,0,lado,lado).data;
      for(let i=0;i<lado;i++){
        for(let j=lado-1;j>=0;j--){
          if(rgba[(j*lado+i)*4+3]<90) continue;
          pontos.push([(i+.5)/lado-.5,(j+1)/lado-1]);
          break;
        }
      }
    } catch { /* Se o navegador não permitir a leitura, usar a base da caixa. */ }
    if(src!==fonte) return;
    base=pontos;
    agendar();
  }
  function apoio(angulo){
    const a=angulo*Math.PI/180, s=Math.sin(a),c=Math.cos(a);
    let limite=-Infinity;
    for(const [x,y] of base) limite=Math.max(limite,x*s+y*c);
    return base.length?limite:0;
  }
  function miniatura(tipo,largura){
    const ator=document.createElement('div');
    ator.className='mini '+tipo;
    ator.style.width=largura+'px';
    const img=document.createElement('img');
    img.src=fonte;img.alt='';img.draggable=false;
    const corpo=document.createElement('div');
    corpo.append(img);
    if(tipo==='jato'||tipo==='voo'){
      for(const lado of ['esquerdo','direito']){
        const motor=document.createElement('i');
        motor.className='mochila '+lado;corpo.append(motor);
      }
    }
    ator.append(corpo);
    palco.append(ator);
    return ator;
  }
  // Sempre medir o texto visível. A caixa flexível no meio ocupa a faixa inteira.
  function pistas(caixa){
    const barra=document.querySelector('#barra-contexto:not([hidden])');
    if(!barra || innerHeight-caixa.bottom<42) return [];
    const [inicio,centro,fim]=barra.children;
    const trecho=document.createRange();
    trecho.selectNodeContents(centro);
    const texto=trecho.getBoundingClientRect();
    const meio=centro.getBoundingClientRect();
    if(!texto.width||texto.width>meio.width) return [];
    return [[inicio.getBoundingClientRect().right+7,texto.left-7],
            [texto.right+7,fim.getBoundingClientRect().left-7]];
  }
  // Web Animations do not follow CSS animation-play-state. Resume the same
  // paths without rebuilding hundreds of keyframes on each idle transition.
  const movimentos=[];
  function pausado(){return document.documentElement.hasAttribute('data-ambient-paused');}
  new MutationObserver(()=>{
    for(const movimento of movimentos) {
      if(pausado()) movimento.pause();
      else movimento.play();
    }
  }).observe(document.documentElement,{attributes:true,attributeFilter:['data-ambient-paused']});
  function posicionar(){
    agendado=0;
    for(const movimento of movimentos) movimento.cancel();
    movimentos.length=0;
    palco.replaceChildren();
    const pref=document.body.dataset;
    if(pref.orquestra==='ativa'||!fonte || pref.turma==='solo'||pref.pelucia==='oculta'||document.hidden||!campo) return;
    const festa=pref.turma==='festa';
    const quieto=menos.matches||pref.efeitos==='false';
    const caixa=campo.getBoundingClientRect();
    const painel=document.querySelector('#sessoes:not([hidden])');
    const esq=painel?painel.getBoundingClientRect().right:0;
    const log=document.querySelector('#atividade:not([hidden])');
    const dir=log&&innerWidth>=900?log.getBoundingClientRect().left:innerWidth;
    const altura=innerHeight, largura=dir-esq;
    const areaLivre=Math.min(caixa.left-esq,dir-caixa.right);
    const faixas=pistas(caixa);
    if(caixa.left<esq||caixa.right>dir) return;
    const msg=!!document.querySelector('.msg,.ln');
    const pi=Math.PI;
    if(largura<310||altura<400||log&&largura<560) return;
    const chao=altura;
    const max=festa?7:4;
    for(let n=0;n<max;n++){
      const tipo=tipos[n];
      let tam=[39,34,32,36,32,30,27][n];
      const pista=faixas[n===0?0:n===4?1:-1];
      const noRodape=pista && pista[1]-pista[0]>80 && areaLivre<115;
      if(noRodape) tam=Math.min(tam,32);
      else if(n!==1 && n!==5) tam=Math.min(tam,Math.floor(areaLivre-6));
      if(tam<21 || n>1 && (quieto||altura<525||largura<610)||n===5 && largura<720) continue;
      if(n===1 && (msg && (caixa.width<550||areaLivre<26) || !document.querySelector('.compose') && caixa.top<260)) continue;
      if(n===6 && areaLivre<75 || n===5 && msg && caixa.width<550) continue;
      const andar=miniatura(tipo,tam);
      const quadros=[];
      const duracao=[22000,8300,26500,20700,14600,4900,16300][n];
      const ciclo=quieto?1:120;
      for(let j=0;j<=ciclo;j++){
        const t=quieto?.06:j/ciclo;
        const vai=(1-Math.cos(2*pi*t))/2;
        const sentido=t<.5?1:-1;
        let x=0,y=chao,rot=0;
        if(n===0||n===4){
          const [de,ate]=noRodape?pista:n===0?[esq,caixa.left]:[caixa.right,dir];
          x=de+3+Math.max(0,ate-de-tam-6)*vai;
          const pulso=Math.sin(2*pi*t*(n===0?14:20));
          rot=pulso*(n===0?6:8);
          y=chao-tam*apoio(rot);
        }else if(n===1||n===5){
          const a=n===1?caixa.left+16:caixa.left+caixa.width*.46;
          x=a+vai*(n===1?Math.min(126,caixa.width*.25):Math.min(92,caixa.width*.16));
          const fase=(t*4)%1, salto=Math.max(0,Math.min(1,(fase-.15)/.59));
          y=caixa.top+2-4*salto*(1-salto)*(msg?12:n===5?20:33);
          rot=sentido*Math.sin(salto*pi)*12;
        }else if(n===2){
          const passo=Math.sin(pi*2*t*16);
          rot=90+passo*6;
          x=esq-tam*.5+tam*apoio(rot-90);
          const degrau=Math.sin(2*pi*t*32)/(2*pi*32);
          y=altura*(.51+.21*Math.cos(2*pi*(t-degrau)));
        }else{
          const onda=Math.sin(4*pi*t);
          x=n===3?dir-tam-6-(Math.max(0,dir-caixa.right-tam-20))*(.5+.44*onda):caixa.left-tam-5;
          y=(n===3?.56:.4)*altura+Math.sin(2*pi*t)*altura*(n===3?.29:.19)+5*onda;
          rot=onda*6;
        }
        quadros.push({transform:'translate3d('+x.toFixed(1)+'px,'+y.toFixed(1)+'px,0) rotate('+rot.toFixed(1)+'deg)'});
      }
      if(quieto) andar.style.transform=quadros[0].transform;
      else {
        const movimento=andar.animate(quadros,{duration:duracao,delay:-duracao*[.21,.05,.28,.67,.32,.74,.63][n],iterations:Infinity});
        movimentos.push(movimento);
        if(pausado()) movimento.pause();
      }
    }
  }
  function agendar(){
    if(!document.hidden&&!agendado) agendado=requestAnimationFrame(posicionar);
  }
  document.addEventListener('pelucia',e=>{
    fonte=e.detail;
    base=[];
    if(fonte) medir(fonte);
    else agendar();
  });
  const barra=document.getElementById('barra-contexto');
  if(barra) new MutationObserver(agendar).observe(barra,{childList:true,subtree:true,characterData:true});
  const feed=document.getElementById('feed');
  if(feed) feed.addEventListener('scroll',()=>{
    palco.classList.toggle('lendo',feed.scrollTop+feed.clientHeight<feed.scrollHeight-32);
  },{passive:true});
  const observador=new ResizeObserver(agendar);
  for(const alvo of [campo,document.querySelector('footer'),document.body]) if(alvo) observador.observe(alvo);
  new MutationObserver(agendar).observe(document.body,{attributes:true,attributeFilter:['data-turma','data-pelucia','data-efeitos','data-orquestra','class']});
  const vazio=document.querySelector('#empty');
  if(vazio) new MutationObserver(agendar).observe(vazio,{attributes:true,attributeFilter:['hidden']});
  menos.addEventListener('change',agendar);
  window.addEventListener('resize',agendar);
  document.addEventListener('visibilitychange',agendar);
})();
