/* Interações visuais locais. Nenhum dos elementos decorativos recebe cliques. */
(()=>{
  const reduzir=matchMedia('(prefers-reduced-motion: reduce)');
  const ativo=()=>!document.hidden&&!reduzir.matches&&document.body.dataset.efeitos!=='false';
  const amostra=document.getElementById('amostra-trilha');
  const camada=document.createElement('div');
  camada.id='rastro';
  camada.setAttribute('aria-hidden','true');
  document.body.append(camada);
  const estilos={
    bruma:{passo:6,vida:430},
    estrelas:{passo:18,vida:580},
    chuva:{passo:13,vida:480},
    fita:{passo:3,vida:270},
    ascii:{passo:19,vida:520}
  };
  let ultimo=null,pendente=null,tarefa=0;
  function limpar(){
    cancelAnimationFrame(tarefa);
    ultimo=pendente=null;tarefa=0;
    camada.replaceChildren();
    amostra.querySelectorAll('.particula').forEach(p=>p.remove());
  }
  function emitir(alvo,tipo,x,y,dx,dy){
    const p=document.createElement('i');
    p.className='particula trilha-'+tipo;
    p.setAttribute('aria-hidden','true');
    p.style.left=x+'px';p.style.top=y+'px';
    const ruido=Math.random()-.5;
    let inicio='scale(.8)',fim='translateY(-8px) scale(2)',opacidade=.65;
    if(tipo==='fita'){
      p.style.width=(Math.hypot(dx,dy)+1)+'px';
      p.style.rotate=Math.atan2(dy,dx)+'rad';
      inicio='scaleY(1)';fim='scaleY(.1)';
    }else if(tipo==='estrelas'){
      inicio='rotate(0deg) scale('+(1+ruido*.8)+')';
      fim='translate('+ruido*34+'px,-22px) rotate(75deg) scale(.1)';
      opacidade=.95;
    }else if(tipo==='chuva'){
      inicio='rotate(15deg) scaleY(.5)';
      fim='translate(-13px,'+(46+ruido*28)+'px) rotate(15deg) scaleY(1.6)';
    }else if(tipo==='ascii'){
      p.textContent='.:+*~%/=x'[Math.floor(Math.random()*9)];
      inicio='scale(1.1)';fim='translate('+ruido*26+'px,-24px) scale(.6)';
    }else opacidade=.32;
    if(alvo.childElementCount>=55) alvo.querySelector('.particula')?.remove();
    alvo.append(p);
    const anim=p.animate([{opacity:opacidade,transform:inicio},{opacity:0,transform:fim}],
      {duration:estilos[tipo].vida,easing:tipo==='fita'?'ease-out':'ease-in-out'});
    anim.onfinish=()=>p.remove();
  }
  function tracar(){
    tarefa=0;
    const atual=pendente;
    if(!atual||!ativo()) return;
    const {x,y,alvo,tipo,t}=atual;
    if(!ultimo||ultimo.alvo!==alvo||t-ultimo.t>110){
      ultimo=atual;
      if(tipo!=='fita') emitir(alvo,tipo,x,y,0,0);
      return;
    }
    const dx=x-ultimo.x,dy=y-ultimo.y,d=Math.hypot(dx,dy);
    if(d<estilos[tipo].passo) return;
    if(tipo==='fita') emitir(alvo,tipo,ultimo.x,ultimo.y,dx,dy);
    else {
      const n=Math.min(6,Math.floor(d/estilos[tipo].passo));
      for(let i=1;i<=n;i++) emitir(alvo,tipo,ultimo.x+dx*i/n,ultimo.y+dy*i/n,0,0);
    }
    ultimo=atual;
  }
  window.addEventListener('pointermove',e=>{
    const tipo=document.body.dataset.trilha;
    if(!estilos[tipo]||!ativo()||e.pointerType==='touch') return;
    const previa=e.target instanceof Node&&amostra.contains(e.target);
    if(!previa&&(document.querySelector('dialog[open]')||e.target.closest?.('input,textarea,[contenteditable=true]'))){
      ultimo=pendente=null;return;
    }
    const r=previa?amostra.getBoundingClientRect():null;
    pendente={tipo,alvo:previa?amostra:camada,t:e.timeStamp,x:e.clientX-(r?.left||0),y:e.clientY-(r?.top||0)};
    if(!tarefa) tarefa=requestAnimationFrame(tracar);
  },{passive:true});

  // Abrir um espaço só na parte que reage ao ponteiro. O resto continua
  // sendo o texto original, inclusive na seleção e durante a abertura.
  const arte=document.querySelector('#art,#arte-bloco');
  let pintura=null,ctx=null,linhas=null,ret=null,quadro=0,anterior=0;
  let x=0,y=0,raio=0,destino=null;
  function retirar(){
    cancelAnimationFrame(quadro);
    quadro=anterior=raio=0;
    destino=linhas=ret=null;
    pintura?.remove();
    pintura=ctx=null;
    if(!arte) return;
    arte.classList.remove('repelindo');
    for(const v of ['--ima-x','--ima-y','--ima-r']) arte.style.removeProperty(v);
  }
  function preparar(r){
    ret=r;
    linhas=arte.id==='art'?arte.textContent.split('\n'):Array.from(arte.querySelectorAll('.l'),l=>l.textContent);
    const escala=Math.min(3,Math.max(2,devicePixelRatio));
    const pai=arte.parentElement.getBoundingClientRect();
    pintura=document.createElement('canvas');
    pintura.className='caracteres-soltos';
    pintura.setAttribute('aria-hidden','true');
    pintura.width=Math.ceil(escala*r.width);
    pintura.height=Math.ceil(escala*r.height);
    Object.assign(pintura.style,{left:r.left-pai.left+'px',top:r.top-pai.top+'px',width:r.width+'px',height:r.height+'px'});
    ctx=pintura.getContext('2d');
    ctx.scale(escala,escala);
    const estilo=getComputedStyle(arte);
    ctx.font=estilo.fontWeight+' '+estilo.fontSize+' '+estilo.fontFamily;
    ctx.fillStyle=estilo.color;
    ctx.textAlign='center';ctx.textBaseline='middle';
    arte.parentElement.append(pintura);
    arte.classList.add('repelindo');
  }
  function desenhar(){
    const w=ret.width,h=ret.height;
    const altura=h/linhas.length,largura=w/Math.max(...linhas.map(l=>l.length));
    ctx.clearRect(0,0,w,h);
    const inicio=Math.max(0,Math.floor((y-raio)/altura)),fim=Math.min(linhas.length,Math.ceil((y+raio)/altura));
    const esquerda=Math.max(0,Math.floor((x-raio)/largura)),direita=Math.ceil((x+raio)/largura);
    for(let i=inicio;i<fim;i++){
      for(let j=esquerda;j<Math.min(direita,linhas[i].length);j++){
        const c=linhas[i][j];
        if(c===' ') continue;
        const dx=(j+.5)*largura-x,dy=(i+.5)*altura-y;
        const d=Math.hypot(dx,dy);
        if(d>=raio||d<.01) continue;
        const f=d/raio;
        const distancia=d+raio*.50*(1-f)**1.55;
        ctx.globalAlpha=Math.min(1,(1-f)*3.4)*(.62+.38*f);
        ctx.fillText(c,x+dx*distancia/d,y+dy*distancia/d);
      }
    }
    arte.style.setProperty('--ima-x',x+'px');
    arte.style.setProperty('--ima-y',y+'px');
    arte.style.setProperty('--ima-r',raio+'px');
  }
  function animar(t){
    quadro=0;
    const dt=anterior?Math.max(1,t-anterior):16;
    anterior=t;
    const k=1-Math.exp(-dt/45);
    const alvo=destino?Math.min(88,ret.height*.245,ret.width*.19):0;
    raio+=(alvo-raio)*(1-Math.exp(-dt/67));
    if(!destino&&raio<.7){retirar();return;}
    if(destino){x+=(destino.x-x)*k;y+=(destino.y-y)*k;}
    const abrindo=arte.classList.contains('reveal');
    pintura.style.clipPath=abrindo?getComputedStyle(arte).clipPath:'none';
    desenhar();
    if(!destino||abrindo||Math.abs(alvo-raio)>.2||Math.hypot(destino.x-x,destino.y-y)>.2) agendar();
    else anterior=0;
  }
  function agendar(){if(!quadro) quadro=requestAnimationFrame(animar);}
  function sair(){
    destino=null;
    if(pintura) agendar();
  }
  if(arte){
    arte.addEventListener('pointermove',e=>{
      if(!ativo()||document.body.dataset.repulsao!=='true'||e.pointerType==='touch'||
         document.getElementById('pular')||!arte.hasChildNodes()) return;
      const r=arte.getBoundingClientRect();
      if(!r.width||!r.height) return;
      destino={x:e.clientX-r.left,y:e.clientY-r.top};
      if(!pintura){x=destino.x;y=destino.y;preparar(r);}
      agendar();
    },{passive:true});
    arte.addEventListener('pointerleave',sair);
    arte.addEventListener('pointercancel',sair);
    new ResizeObserver(retirar).observe(arte);
    window.addEventListener('scroll',retirar,true);
  }
  function desligar(){limpar();retirar();}
  document.documentElement.addEventListener('pointerleave',desligar);
  document.addEventListener('visibilitychange',desligar);
  window.addEventListener('resize',desligar);
  window.addEventListener('blur',desligar);
  reduzir.addEventListener('change',desligar);
  new MutationObserver(desligar).observe(document.body,{attributes:true,
    attributeFilter:['data-trilha','data-efeitos','data-repulsao','class']});
})();
