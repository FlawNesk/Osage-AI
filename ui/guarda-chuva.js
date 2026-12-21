/* Superfície de oito gomos, projetada numa grade de caracteres com teste de profundidade. */
(() => {
  const fundo=document.querySelector('.atmosfera');
  if(!fundo) return;
  const canvas=document.createElement('canvas');
  canvas.id='guarda-chuva';
  canvas.setAttribute('aria-hidden','true');
  fundo.append(canvas);
  const ctx=canvas.getContext('2d');
  const reduzido=matchMedia('(prefers-reduced-motion: reduce)');
  let colunas,linhas,profundidade,caracteres;
  const escala=' .:;-~=+*#%@';
  const pontos=[];
  const {sin,cos,PI}=Math;

  function ponto(x,y,z,cor,brilho=0) {
    pontos.push({x,y,z,cor,brilho});
  }

  function construir() {
    // As pontas descem mais que o meio de cada gomo e a lona curva entre as costuras.
    for(let gomo=0;gomo<8;gomo++) {
      for(let j=0;j<=44;j++) {
        const v=j/44, arco=sin(v*PI);
        const angulo=(gomo+v)*PI/4;
        for(let i=0;i<=70;i++) {
          const u=i/70, r=sin(1.35*u)*(1-.045*arco*u);
          const altura=-.90+.89*(1-cos(1.35*u))-.095*arco*u**4;
          const costura=j===0 || j===44;
          const borda=i===70;
          const valor=costura || borda ? 10 : 3.2+2.5*arco+1.4*(1-u)+(gomo%2)*.75;
          ponto(r*cos(angulo),altura,r*sin(angulo),valor,costura || borda ? 0 : 1);
        }
      }
      const t=gomo*PI/4;
      ponto(cos(t),-.18,sin(t),11);
    }
    function tubo(x,y,largura) {
      for(let a=0;a<12;a++) {
        const t=a*PI/6;
        ponto(x+cos(t)*largura,y,sin(t)*largura,cos(t)<0?11:8);
      }
    }
    for(let y=-1.08;y<.82;y+=.008) tubo(0,y,y<-.9?.021:.018);
    for(let i=0;i<=90;i++) {
      const a=i*PI/90;
      tubo(.148*(cos(a)-1),.815+.15*sin(a),.032);
    }
    for(let y=.74;y<.83;y+=.009) tubo(-.296,y,.032);
  }

  let x=0,y=0, alvoX=0,alvoY=0;
  let tarefa=0, anterior=0;
  const permitido=()=>document.body.dataset.efeitos!=='false' && document.body.dataset.paralaxe!=='false' && !reduzido.matches;
  let pronto=false;
  const visivel=()=>!document.hidden && !document.body.classList.contains('wall-on') &&
    document.body.dataset.guarda_chuva!=='false' && document.body.dataset.safe!=='true';
  function desenhar() {
    const guinada=.16+x*.77, inclinacao=-.17+y*.46, giro=-.34+x*.46;
    const ca=cos(guinada),sa=sin(guinada), cb=cos(inclinacao),sb=sin(inclinacao);
    const cc=cos(giro),sc=sin(giro);
    profundidade.fill(-Infinity);
    caracteres.fill(0);
    for(const p of pontos) {
      const px=ca*p.x+sa*p.z, pz=ca*p.z-sa*p.x;
      const py=cb*p.y-sb*pz, z=sb*p.y+cb*pz;
      const perspectiva=4.7/(4.7-z);
      const coluna=Math.round((.5+.04*x+(cc*px-sc*py)*perspectiva*.388)*colunas);
      const linha=Math.round((.505+.035*y+(sc*px+cc*py)*perspectiva*.388)*linhas);
      if(coluna<0 || coluna>=colunas || linha<0 || linha>=linhas) continue;
      const indice=linha*colunas+coluna;
      const altura=z+(p.brilho===0 ? .055 : 0);
      if(altura<=profundidade[indice]) continue;
      profundidade[indice]=altura;
      const luz=p.brilho*(1.8*z-2.8*px-.8);
      caracteres[indice]=Math.max(1,Math.min(11,Math.round(p.cor+luz)));
    }
    const lado=canvas.width;
    const passoX=lado/colunas,passoY=lado/linhas;
    ctx.clearRect(0,0,lado,lado);
    ctx.font='600 '+(passoY*1.04)+'px Consolas,monospace';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.fillStyle='#c3dfef';
    for(let indice=0;indice<caracteres.length;indice++) {
      const tom=caracteres[indice];
      if(!tom) continue;
      ctx.globalAlpha=.34+.06*tom;
      ctx.fillText(escala[tom],(indice%colunas+.5)*passoX,(Math.floor(indice/colunas)+.5)*passoY);
    }
  }

  function mover(agora) {
    tarefa=0;
    if(!pronto || !visivel() || !permitido()) return;
    const passo=agora-anterior;
    if(passo>=32) {
      anterior=agora;
      const k=1-Math.exp(-Math.min(55,passo)/118);
      x+=(alvoX-x)*k;
      y+=(alvoY-y)*k;
      desenhar();
    }
    if(Math.abs(alvoX-x)+Math.abs(alvoY-y)>.002) tarefa=requestAnimationFrame(mover);
  }
  function apontar(a,b) {
    if(!pronto || !visivel() || !permitido()) return;
    if(a===alvoX && b===alvoY) return;
    alvoX=a;alvoY=b;
    if(!tarefa) tarefa=requestAnimationFrame(mover);
  }
  function atualizar() {
    if(tarefa) cancelAnimationFrame(tarefa);
    tarefa=0;
    // ResizeObserver also reports display:none (wallpaper or compact launcher).
    const largura=visivel()?canvas.clientWidth:0;
    if(!largura) {
      pronto=false;
      x=y=alvoX=alvoY=0;
      return;
    }
    const lado=Math.min(1152,Math.round(largura*2));
    if(!pontos.length) construir();
    if(canvas.width!==lado || !colunas) {
      canvas.width=canvas.height=lado;
      colunas=Math.max(38,Math.round(largura/4.5));
      linhas=Math.round(colunas*.62);
      profundidade=new Float32Array(colunas*linhas);
      caracteres=new Uint8Array(colunas*linhas);
    }
    else if(pronto && x===0 && y===0 && !alvoX && !alvoY) return;
    pronto=true;
    if(!permitido()) x=y=alvoX=alvoY=0;
    desenhar();
  }
  window.addEventListener('pointermove',e=>apontar(e.clientX/innerWidth*2-1,e.clientY/innerHeight*2-1),{passive:true});
  document.documentElement.addEventListener('pointerleave',()=>apontar(0,0));
  document.addEventListener('visibilitychange',atualizar);
  reduzido.addEventListener('change',atualizar);
  new MutationObserver(atualizar).observe(document.body,{attributes:true,attributeFilter:['data-efeitos','data-guarda_chuva','data-paralaxe']});
  new ResizeObserver(atualizar).observe(canvas);
})();
