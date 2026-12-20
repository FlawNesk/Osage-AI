/* Superfície da pelúcia local. Cada amostra guarda x, y, z e luminância.
   A projeção e o teste de profundidade só rodam quando a vista se move. */
const retrato3d=(()=>{
  const art=document.getElementById('art'),papel=art.parentElement;
  const vazio=document.getElementById('empty');
  const tela=document.createElement('canvas');
  tela.id='retrato-volume';tela.hidden=true;tela.tabIndex=0;
  tela.title='Arraste para girar · Clique duas vezes para voltar';
  tela.setAttribute('aria-label','Pelúcia da Osage em ASCII 3D. Use as setas para girar e Home para centralizar.');
  tela.setAttribute('role','img');art.after(tela);
  const ctx=tela.getContext('2d');
  const detalhe=document.createElement('canvas');
  const raster=detalhe.getContext('2d');
  const reduzir=matchMedia('(prefers-reduced-motion: reduce)');
  const mover=()=>!reduzir.matches&&document.body.dataset.efeitos!=='false';
  const visivel=()=>!tela.hidden&&!papel.hidden&&!vazio.hidden&&!document.hidden;
  const selecionado=()=>document.body.dataset.retrato==='volume';
  const limitar=(v,m)=>Math.max(-m,Math.min(m,v));
  const passoX=4,passoY=7;
  let modelo,promessa,dim=0,nx,ny,profundidade,tons,amostras,atlas,imagem,pixels;
  let yaw=0,pitch=0,alvoX=0,alvoY=0,baseX=0,baseY=0;
  let captura=null,quadro=0,anterior=0;
  let cursorX,cursorY;

  function carregar(){
    if(!promessa) promessa=new Promise(resolve=>{
      const pacote=document.createElement('script');
      pacote.onload=()=>{
        try{
          const bytes=atob(window.pontosOsage);
          if(bytes.length%4||bytes.length<4000) throw Error();
          modelo=new Uint8Array(bytes.length);
          for(let i=0;i<bytes.length;i++) modelo[i]=bytes.charCodeAt(i);
        }catch{modelo=null;}
        delete window.pontosOsage;
        pacote.remove();resolve();
      };
      pacote.onerror=()=>{pacote.remove();resolve();};
      pacote.src='osage-pontos.js';document.head.append(pacote);
    });
    return promessa;
  }

  // As células pequenas preservam detalhes da expressão. Rasterizar a paleta
  // uma vez e compor toda a grade em memória, com uma única cópia por pose.
  function criarAtlas(){
    const simbolos='.:;i!=+xco*X%#@M';
    const folha=document.createElement('canvas');
    folha.width=passoX;folha.height=passoY;
    const tinta=folha.getContext('2d',{willReadFrequently:true});
    tinta.font='bold '+(passoY*1.1)+'px Consolas,monospace';
    tinta.textAlign='center';tinta.textBaseline='middle';
    return Array.from(simbolos,(caractere,i)=>{
      const f=i/15;
      tinta.clearRect(0,0,passoX,passoY);
      tinta.fillStyle=i<4?'rgba(4,14,28,.64)':i>10?'rgba(229,245,255,.22)':'rgba(10,26,39,.24)';
      tinta.fillRect(0,0,passoX,passoY);
      tinta.fillStyle='rgb('+Math.round(71+210*f)+','+Math.round(96+188*f)+','+Math.round(127+165*f)+')';
      tinta.fillText(caractere,passoX*.5,passoY*.53,passoX);
      const rgba=tinta.getImageData(0,0,passoX,passoY).data;
      // Pré-filtrar só as 16 letras. Na redução, um traço fino não deve
      // sumir inteiro entre duas linhas de pixels do monitor.
      const suave=new Uint8ClampedArray(rgba.length);
      const linha=passoX*4;
      for(let k=0;k<rgba.length;k+=4){
        const a=(k+rgba.length-linha)%rgba.length,b=(k+linha)%rgba.length;
        const soma=rgba[a+3]+3*rgba[k+3]+rgba[b+3];
        suave[k+3]=soma/5;
        for(let c=0;c<3;c++) suave[k+c]=(rgba[a+c]*rgba[a+3]+3*rgba[k+c]*rgba[k+3]+rgba[b+c]*rgba[b+3])/soma;
      }
      return new Uint32Array(suave.buffer);
    });
  }
  function redimensionar(){
    if(!visivel()||!modelo) return;
    const d=Math.min(tela.clientWidth,tela.clientHeight);
    const resolucao=Math.round(d*Math.min(devicePixelRatio,2));
    if(!d||(dim===d&&tela.width===resolucao)) return;
    dim=d;
    ny=Math.max(64,Math.min(127,Math.round(d/2.38)));
    nx=Math.round(ny*passoY/passoX);
    detalhe.width=nx*passoX;detalhe.height=ny*passoY;
    // Filtrar os traços antes da apresentação, em vez de deixar o compositor
    // descartar linhas inteiras de um caractere em escalas fracionárias.
    tela.width=tela.height=resolucao;
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    profundidade=new Float32Array(nx*ny);
    tons=new Uint16Array(nx*ny);
    amostras=new Uint8Array(nx*ny);
    imagem=raster.createImageData(detalhe.width,detalhe.height);
    pixels=new Uint32Array(imagem.data.buffer);
    if(!atlas) atlas=criarAtlas();
    desenhar();
  }

  function desenhar(){
    if(!visivel()||!dim||!modelo) return;
    const c=Math.cos(yaw),s=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
    const sx=(nx-4)/252,sy=(ny-2)/252;
    profundidade.fill(-999);pixels.fill(0);
    for(let p=0;p<modelo.length;p+=4){
      const x=modelo[p]-120,y=modelo[p+1]-121,z=modelo[p+2]-120;
      const frente=z*c-x*s;
      const u=Math.floor(nx*.5+(x*c+z*s)*sx);
      const v=Math.floor(ny*.5+(y*cp-frente*sp)*sy);
      if(u<0||u>=nx||v<0||v>=ny) continue;
      const i=v*nx+u,dist=frente*cp+y*sp,diferenca=dist-profundidade[i];
      if(diferenca>1.8){
        tons[i]=modelo[p+3];amostras[i]=1;
      }else if(diferenca>=-1.8){
        tons[i]+=modelo[p+3];amostras[i]++;
      }
      if(diferenca>0) profundidade[i]=dist;
    }
    const largura=nx*passoX;
    for(let j=0;j<ny;j++) for(let i=j*nx;i<(j+1)*nx;i++){
      const z=profundidade[i];
      const l=profundidade[i-1],r=profundidade[i+1];
      const cima=profundidade[i-nx],baixo=profundidade[i+nx];
      let cinza;
      if(z<Math.min(l,r)-16&&Math.abs(l-r)<12){
        cinza=(tons[i-1]/amostras[i-1]+tons[i+1]/amostras[i+1])*.5;
      }else if(z<-900) continue;
      else cinza=tons[i]/amostras[i];
      const borda=l<-900||r<-900||cima<-900||baixo<-900;
      const luz=borda?3.6:limitar(((r-l||0)+(baixo-cima||0))*.19,1.3);
      const tom=Math.max(0,Math.min(15,Math.round((cinza-22)*.085+luz)));
      const glifo=atlas[tom];
      let pos=(j*passoY*nx+i%nx)*passoX;
      for(let k=0;k<glifo.length;k+=4,pos+=largura){
        pixels[pos]=glifo[k];pixels[pos+1]=glifo[k+1];pixels[pos+2]=glifo[k+2];pixels[pos+3]=glifo[k+3];
      }
    }
    raster.putImageData(imagem,0,0);
    ctx.globalCompositeOperation='copy';
    ctx.drawImage(detalhe,0,0,tela.width,tela.height);
  }
  function passo(agora){
    quadro=0;
    if(!visivel())return;
    const dt=agora-anterior;
    if(dt>=23){
      anterior=agora;
      const k=1-Math.exp(-Math.min(dt,70)/(captura?38:103));
      yaw+=(alvoX-yaw)*k;pitch+=(alvoY-pitch)*k;
      desenhar();
    }
    if(Math.abs(yaw-alvoX)+Math.abs(pitch-alvoY)>.002) quadro=requestAnimationFrame(passo);
  }
  function mirar(x,y){
    alvoX=x;alvoY=limitar(y,.36);
    if(Math.abs(yaw-alvoX)+Math.abs(pitch-alvoY)<=.002) return;
    if(!mover()){
      yaw=alvoX;pitch=alvoY;desenhar();
    }else if(!quadro&&visivel()){
      anterior=performance.now()-24;quadro=requestAnimationFrame(passo);
    }
  }
  function centralizar(){
    baseX=baseY=0;mirar(0,0);
  }
  tela.addEventListener('pointerdown',e=>{
    if(e.button!==0||captura)return;
    captura={id:e.pointerId,x:e.clientX,y:e.clientY,h:dim||220,inicioX:yaw,inicioY:pitch};
    tela.setPointerCapture(e.pointerId);
  });
  tela.addEventListener('pointermove',e=>{
    if(captura&&e.pointerId===captura.id){
      baseX=captura.inicioX+(e.clientX-captura.x)*5/captura.h;
      baseY=limitar(captura.inicioY-(e.clientY-captura.y)*1.5/captura.h,.36);
      mirar(baseX,baseY);
    }else if(!captura&&mover()&&document.body.dataset.paralaxe!=='false'){
      // Durante um salto, offsetY muda até com o cursor parado na janela.
      // A paralaxe só responde ao deslocamento real do ponteiro.
      if(cursorX===e.clientX&&cursorY===e.clientY) return;
      cursorX=e.clientX;cursorY=e.clientY;
      mirar(baseX+(e.offsetX/tela.clientWidth-.5)*.74,baseY-(e.offsetY/tela.clientHeight-.5)*.42);
    }
  });
  tela.addEventListener('lostpointercapture',()=>{captura=null;mirar(baseX,baseY)});
  tela.addEventListener('pointerleave',()=>{
    cursorX=cursorY=undefined;
    if(!captura) mirar(baseX,baseY);
  });
  tela.addEventListener('dblclick',centralizar);
  tela.addEventListener('keydown',e=>{
    if(e.key==='Home') centralizar();
    else if(e.key==='ArrowLeft'||e.key==='ArrowRight') baseX+=e.key==='ArrowLeft'?-.28:.28;
    else if(e.key==='ArrowUp'||e.key==='ArrowDown') baseY=limitar(baseY+(e.key==='ArrowUp'?.1:-.1),.36);
    else return;
    e.preventDefault();mirar(baseX,baseY);
  });
  async function preparar(){
    if(selecionado()) await carregar();
    const ativo=selecionado()&&!!modelo;
    tela.hidden=!ativo;
    papel.classList.toggle('em-volume',ativo);
    if(ativo) art.setAttribute('aria-hidden','true');
    else art.removeAttribute('aria-hidden');
    if(visivel()) redimensionar();
  }
  new ResizeObserver(redimensionar).observe(papel);
  window.addEventListener('resize',redimensionar);
  new MutationObserver(preparar).observe(document.body,{attributes:true,attributeFilter:['data-retrato']});
  document.addEventListener('visibilitychange',()=>{if(visivel())redimensionar()});
  return {preparar};
})();
