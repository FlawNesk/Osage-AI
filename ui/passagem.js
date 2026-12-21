/* First run. Uses the same credential and provider selection as Settings. */
const boasVindas=(()=>{
  const $=s=>document.querySelector(s);
  const el=(tag,cls='')=>{const n=document.createElement(tag);n.className=cls;return n};
  const t=texto=>osageLocale.t(texto);
  const retrato=painel.pronta.then(()=>osage.api.imagem_pelucia('original')).catch(()=>'');
  const ilustrar=root=>retrato.then(src=>root.querySelectorAll('[data-om-img],#tour img').forEach(img=>{
    if(src)img.src=src;else img.hidden=true;
  }));
  const prefs=$('.preferencias');
  const icons={
    'Aparência':'M12 3a9 9 0 1 0 0 18c4 0-1-6 3-6h3c6 0 3-12-6-12 M7 12h1M10 8h1M15 8h1',
    'Fundo':'M3 4h18v16H3zM3 17l5-5 4 4 4-6 5 6M8 8h1',
    'Efeitos':'M10 4l2 6 6 2-6 2-2 6-2-6-6-2 6-2z M19 3v5m-2.5-2.5h5',
    'Abertura':'M4 4h16v16H4z M10 8l6 4-6 4z',
    'Leitura':'M4 7V5h16v2 M12 5v14M9 19h6',
    'Sessão':'M3 4h18v13H9l-5 4v-4H3z M7 9h10M7 13h6',
    'Conexões':'M9 12a4 4 0 0 1 1-4l4-4a4 4 0 1 1 6 6l-2 2M15 12a4 4 0 0 1-1 4l-4 4a4 4 0 1 1-6-6l2-2M9 15l6-6',
    'Caixa postal':'M3 5h18v14H3z M3 6l9 7 9-7',
    'Guia rápido':'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M9 9a3 3 0 1 1 4 3c-1 .6-1 1-1 2M12 17h.01'
  };
  const icon=nome=>'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[nome]+'"/></svg>';
  for(const tab of prefs.querySelectorAll('nav [data-tab]')){
    const nome=tab.dataset.tab, pagina=prefs.querySelector('[data-pagina="'+nome+'"]');
    tab.insertAdjacentHTML('afterbegin',icon(nome));
    const titulo=el('h1','p-heading');
    titulo.textContent=nome;
    pagina.prepend(titulo);
    tab.addEventListener('click',()=>{tab.scrollIntoView({block:'nearest',inline:'nearest'});pagina.scrollTop=0});
  }
  // Reorder DOM and keyboard navigation together.
  const nav=prefs.querySelector('nav');
  for(const nome of ['Conexões','Aparência','Fundo','Efeitos','Abertura','Leitura','Sessão','Caixa postal','Guia rápido']){
    const b=nav.querySelector('[data-tab="'+nome+'"]');if(b)nav.append(b);
  }
  const rodape=el('div','p-foot');
  rodape.innerHTML='<img data-om-img alt=""><div>Osage AI<small>おさげちゃん</small></div>';
  nav.append(rodape);ilustrar(prefs);
  const dialog=(cls,html)=>{
    const d=el('dialog',cls);d.innerHTML=html;
    d.addEventListener('cancel',ev=>ev.preventDefault());
    document.body.append(d);ilustrar(d);
    return d;
  };
  async function feito(k){
    await osage.api.ajustar(k,true);painel.valores[k]=true;
  }
  const paisagem=`<div class="om-poster" aria-hidden="true">
    <span class="om-serial">OSAGE<span> AI</span></span><span class="om-jp">おさげちゃん</span>
    <svg viewBox="0 0 330 515" preserveAspectRatio="xMidYMid slice">
      <defs><pattern id="pluie" patternUnits="userSpaceOnUse" width="5" height="5"><circle r=".8" fill="#26262c" cx="2" cy="2"/></pattern></defs>
      <circle cx="166" cy="205" r="123" fill="#ebedeb"/><circle cx="184" cy="217" r="122" fill="url(#pluie)" opacity=".25"/>
      <g fill="none" stroke="#24262a" stroke-width="1.3">
        <path d="M-40 79Q122 241 380 154M-40 99Q104 263 380 162M-50 132Q143 192 370 146M-100 134Q74 247 388 179"/>
        <path d="M273 119L287 456M268 120L282 456" stroke-width="4"/>
        <path d="M247 151L299 149M247 180L302 177M254 200L290 199M253 144v8m33-10v7m8-9v9m-32 28v-9m32-2v10" stroke-width="3"/>
        <path d="M250 150l22 20 20-20m-38 30 19 18 20-20"/>
      </g>
      <path d="M0 338h19v-45h23v11h13v28h24v29h95v-50h31v11h23v-40h32v62h31v-21h50v118H0" fill="#939596"/>
      <path d="M0 345h32v25h38v-17h25v61h146v-58h17v-14h60v21h23v91H0" fill="#686a6c"/>
      <path d="M-5 405L345 386v131H-5" fill="#202225"/><path d="M0 413l335-18" stroke="#a2a5a7" stroke-width="2"/>
      <g fill="#dd828d"><path d="M41 114h25v5H41zM51 104h5v25h-5zM250 264h14v3h-14zM256 258h3v14h-3z"/></g>
    </svg>
    <div class="om-rain"></div><img data-om-img alt="">
    <div class="om-rail"><i></i><i></i><i></i><b>01</b> / 02</div>
  </div>`;
  async function launcher(){
    if(painel.valores.guide_key)return;
    const d=dialog('om-welcome',`<div class="om-spread">${paisagem}
      <form class="om-form">
        <div class="om-top"><span class="om-label">PREVIEW　/　0.2.2</span><select id="om-lang" aria-label="Language"></select><button id="om-quit" type="button" aria-label="Fechar">×</button></div>
        <div class="om-copy"><h1>Oi, sou a Osage.</h1>
        <p id="om-lead">Vamos conectar o Nemotron 3.5 Super da NVIDIA.</p></div>
        <div id="om-creds">
          <a id="om-key-link" href="#">Criar chave na NVIDIA</a>
          <p>Entre na NVIDIA, escolha Get API Key e copie a chave gerada.</p>
          <label for="om-secret">Chave NVIDIA</label>
          <input id="om-secret" type="password" placeholder="nvapi-…" autocomplete="off" spellcheck="false">
          <small id="om-save">O teste envia uma frase à NVIDIA e pode consumir cota. Se funcionar, sua chave fica no cofre do sistema.</small>
        </div>
        <div id="om-saved" hidden></div>
        <div class="om-bottom"><output id="om-error" role="alert"></output>
        <button class="om-main" id="om-go">Testar conexão</button>
        <div class="om-more"><button type="button" id="om-router">Usar OpenRouter</button>
        <button type="button" id="om-preview">Testar sem chave</button></div></div>
      </form></div>`);
    const lang=$('#om-lang'), key=$('#om-secret'), btn=$('#om-go'), erro=$('#om-error');
    lang.innerHTML=$('.switch-language').innerHTML;lang.value=painel.valores.idioma;
    lang.onchange=()=>painel.gravar('idioma',lang.value);
    $('#om-quit').onclick=()=>osage.api.fechar();
    $('#om-key-link').onclick=e=>{e.preventDefault();osage.api.abrir_chave_nvidia().catch(()=>erro.textContent='build.nvidia.com')};
    d.setAttribute('aria-labelledby','om-title');d.querySelector('h1').id='om-title';
    d.showModal();
    d.querySelector('form').onsubmit=e=>e.preventDefault();
    btn.disabled=true;
    const chaves=await osage.api.situacao_chaves().catch(()=>({}));
    if(!d.open)return;
    const atual=$('#provedor').value;
    const nv=chaves.nvidia && (modeloNvidia(atual)||!chaves.openrouter);
    let salvo=nv||chaves.openrouter;
    if(salvo){
      $('#om-creds').hidden=true;
      $('.om-poster .om-rail b').textContent='01';
      $('#om-saved').hidden=false;
      $('#om-saved').textContent=nv?'Chave NVIDIA salva neste PC.':'Chave OpenRouter salva neste PC.';
      $('#om-lead').textContent='Sua configuração foi mantida. Vamos conhecer o chat?';
      btn.textContent='Iniciar conversa';
      $('#om-router').textContent='Conexões';
    }
    const sair=async fn=>{
      try{
        await osage.prazo(painel.salvas());
        await osage.prazo(feito('guide_key'));
        key.value='';d.close();d.remove();fn();
      }catch{erro.textContent='Não foi possível salvar a preferência.';}
    };
    $('#om-router').onclick=()=>sair(()=>painel.conexoes(salvo?atual:'or-free',salvo&&nv?'nvidia':'openrouter'));
    $('#om-preview').onclick=async()=>{
      $('#om-preview').disabled=true;
      erro.textContent='Aguarde…';
      // Remember the tour when possible, but don't lock preview behind a write.
      await osage.prazo(feito('guide_key'),1500).catch(()=>{});
      key.value='';d.close();d.remove();$('#preview').click();
    };
    d.querySelector('form').onsubmit=async e=>{
      e.preventDefault();
      if(btn.disabled)return;
      if(!salvo&&!key.value.trim()){erro.textContent='Cole sua chave NVIDIA.';key.focus();return;}
      erro.textContent='';
      for(const c of d.querySelectorAll('form button:not(#om-quit),input,select'))c.disabled=true;
      try{
        if(!salvo){
          erro.textContent='Aguardando a NVIDIA. O teste pode levar até 90 segundos.';
          const falhou=await osage.api.testar_nvidia(key.value.trim());
          if(falhou){erro.textContent=falhou;return;}
          const falha=await painel.escolher('super','Nemotron 3.5 Super',key.value.trim());
          if(falha){erro.textContent=falha;return;}
          await filtrarModelos();
          salvo=true; key.value=''; erro.textContent='';
          $('#om-creds').hidden=true;
          $('#om-saved').hidden=false;
          $('#om-saved').textContent='Conectado. O Nemotron respondeu ao teste.';
          $('#om-lead').textContent='Sua chave foi salva no cofre do sistema.';
          $('#om-router').hidden=true;$('#om-preview').hidden=true;
          btn.textContent='Iniciar conversa';
          return;
        }
        await sair(()=>$('#iniciar-agora').click());
      }catch{erro.textContent='Não foi possível aplicar o modelo NVIDIA.';}
      finally{for(const c of d.querySelectorAll('form button,input,select'))c.disabled=false;}
    };
    btn.disabled=false;
  }

  let guia, apresentado=false, revelar;
  function chat(repetir=false){
    if(!$('#feed')||guia||(!repetir&&(apresentado||painel.valores.guide_chat)))return;
    if(document.querySelector('dialog[open]')){
      const aberto=$('dialog[open]');
      aberto.addEventListener('close',()=>chat(repetir),{once:true});
      return;
    }
    apresentado=true;
    const demo=document.body.dataset.provedor==='demo';
    const passos=[
      ['#input','Conversa','Escreva aqui. Enter envia a mensagem e Shift + Enter começa outra linha. Use Parar se a resposta demorar.'],
      ['#modelo-chat','Modelos','Escolha um modelo do serviço conectado. Para usar a pelúcia com visão, escolha Super pela NVIDIA.'],
      ['#nova-sessao','#alternar-sessoes','Sessões','Aqui ficam suas conversas. Crie uma sessão para cada assunto e escolha uma pasta para organizar os projetos.'],
      ['#anexar','Arquivo','Anexe imagens, texto ou código. Revise o conteúdo antes de enviar ao modelo.'],
      ['#abrir-projeto','Projeto','Escolha uma pasta e autorize as ferramentas que quiser usar. Revise cada ação antes de confirmar.'],
      ['#agente','Build · Plan','Use Plan para planejar e Build para implementar. Neste menu você também escolhe o esforço e as skills.'],
      ['#contexto','Contexto','Confira o uso de tokens. Novo contexto reinicia a memória do modelo e mantém as mensagens na tela.'],
      ['#abrir-alive','#alternar-sessoes','Osage Desktop','Abra Osage na barra lateral. Clique na pelúcia para falar.'],
      ['#abrir-pesquisa','Pesquisar e anexar fontes','Pesquise músicas e artigos. Revise as fontes antes de enviar.'],
      ['#orquestra','Orquestra','Coloque uma música e ligue a Orquestra para ver a turma acompanhar o ritmo.'],
      ['#abrir-atividade','Atividade','Veja os avisos e copie detalhes de um erro. Confira se há informações pessoais antes de compartilhar.'],
      ['#preferencias','Preferências','Troque o tema, escolha um GIF, gerencie as chaves ou abra a caixa postal. O guia fica disponível aqui.']
    ];
    const visivel=n=>n&&n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden';
    const alvo=p=>p.slice(0,-2).map($).find(visivel);
    const tour=passos.filter(p=>alvo(p));
    if(!tour.length){revelar?.();revelar=null;return;}
    const pet=$('.pet'), pos=pet?.getBoundingClientRect();
    const original=pet?.src;
    const paineis={
      '#abrir-projeto':['#painel-projeto','#modo-projeto'],
      '#agente':['#painel-agente','[data-modo="build"]'],
      '#abrir-alive':['#alive','#al-ligar'],
      '#abrir-pesquisa':['#painel-pesquisa','#termo-pesquisa'],
      '#preferencias':['.preferencias','.paleta']
    };
    guia=dialog('om-map',`<div class="om-focus"></div>
      <div class="om-pilot" aria-hidden="true"><div class="om-walk"><img alt=""><i class="batuta"></i></div></div>
      <section class="om-card">
      <div class="om-track"><i></i></div>
      <div class="om-face"><span>OSAGE AI</span><b></b></div>
      <h2 id="om-feature"></h2><p></p><div class="om-actions">
      <button id="om-skip">Ir ao chat</button><button id="om-back">Voltar</button><button id="om-demo" hidden>Ver painel</button><button class="om-main" id="om-next">Avançar</button></div>
      <output role="alert"></output></section>`);
    guia.setAttribute('aria-labelledby','om-feature');
    const card=$('.om-card'), foco=$('.om-focus'), prox=$('#om-next'), piloto=$('.om-pilot'), exemplo=$('#om-demo');
    const arte=piloto.querySelector('img');
    if(original)arte.src=original;else retrato.then(src=>arte.src=src);
    document.body.classList.add('em-visita');
    const animar=painel.valores.efeitos!==false&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
    let x0=pos?.width?pos.x:innerWidth-96, y0=pos?.height?pos.y:innerHeight-140;
    piloto.style.transform='translate('+x0+'px,'+y0+'px)';
    let i=0,janela=null,destino,rota='',tela='';
    const clamp=(v,max)=>Math.max(9,Math.min(max-9,v));
    function andar(x,y,r){
      const dist=Math.hypot(x-x0,y-y0);
      piloto.classList.toggle('direita',x>r.left+r.width/2);
      if(dist<1)return;
      const duracao=animar?Math.min(1100,270+dist*.94):0;
      const local='translate('+x+'px,'+y+'px)';
      piloto.getAnimations().forEach(a=>a.cancel());
      if(duracao){
        piloto.classList.add('andando');
        const a=piloto.animate([{transform:'translate('+x0+'px,'+y0+'px)'},{transform:local}],
                  {duration:duracao,easing:'cubic-bezier(.42,0,.32,1)'});
        a.onfinish=()=>piloto.classList.remove('andando');
      }
      piloto.style.transform=local;x0=x;y0=y;
    }
    function alinhar(){
      if(!guia)return;
      const a=visivel(destino)?destino:alvo(tour[i]);
      if(!a)return;
      const r=a.getBoundingClientRect(),w=window.innerWidth,h=window.innerHeight;
      let x=Math.max(6,r.left-7), y=Math.max(6,r.top-6);
      const cw=card.offsetWidth,ch=card.offsetHeight;
      const id=[x,y,r.width,r.height,w,h,cw,ch].join(',');
      if(tela===id)return;
      tela=id;
      const direita=Math.min(w-7,r.right+7),baixo=Math.min(h-7,r.bottom+6);
      foco.style.cssText='left:'+x+'px;top:'+y+'px;width:'+Math.max(1,direita-x)+'px;height:'+Math.max(1,baixo-y)+'px';
      const meioX=(x+direita)/2,meioY=(y+baixo)/2;
      const opcoes=[
        [x-cw-24,meioY-ch/2],[direita+24,meioY-ch/2],
        [meioX-cw/2,y-ch-23],[meioX-cw/2,baixo+23]
      ].map(([u,v])=>[clamp(u,w-cw),clamp(v,h-ch)]);
      const area=(a,b,c,d)=>Math.max(0,Math.min(c,d)-Math.max(a,b));
      const sobre=(u,v,larg,alt,l,t,ww,hh)=>area(u,l,u+larg,l+ww)*area(v,t,v+alt,t+hh);
      let melhor=Infinity, ideal;
      const pw=piloto.offsetWidth,ph=piloto.offsetHeight;
      const vagas=[[x-pw-12,baixo-ph],[direita+12,baixo-ph],[x+6,y-ph-8],[direita-pw-6,y-ph-8],[direita-pw,baixo+6],[x,baixo+6]];
      for(const [u,v] of opcoes){
        for(let [a,b] of vagas){
          const m=clamp(a,w-pw),n=clamp(b,h-ph);
          const custo=sobre(u,v,cw,ch,x,y,direita-x,baixo-y)*8+sobre(m,n,pw,ph,u-6,v-5,cw+12,ch+10)*4+
              sobre(m,n,pw,ph,x,y,direita-x,baixo-y)*3+Math.abs(a-m)+Math.abs(b-n)+
              .08*Math.hypot(meioX-u-cw/2,meioY-v-ch/2);
          if(custo<melhor){melhor=custo;ideal=[u,v,m,n];}
        }
      }
      const [cx,cy,px,py]=ideal;
      card.style.left=cx+'px';card.style.top=cy+'px';
      andar(px,py,r);
    }
    function fecharPainel(){
      if(janela?.open)janela.close();
      janela=null;destino=null;tela='';
      exemplo.textContent='Ver painel';
    }
    function abrirPainel(){
      const config=paineis[rota];
      if(!config||janela||!guia||!guia.open)return;
      const btn=$(rota);
      if(!btn||btn.disabled)return;
      // Only local, read-only dialogs, never a capture, file chooser, or device toggles.
      guia.close();
      try{
        btn.click();
        const d=$(config[0]);
        if(d?.open){
          janela=d;
          if(rota==='#preferencias')painel.trocarAba('Aparência');
          destino=d.querySelector(config[1]);
          if(!visivel(destino))destino=d.querySelector('h2,summary')||d;
          exemplo.textContent='Ver botão';
        }
      }finally{
        guia.showModal();exemplo.focus();tela='';alinhar();
      }
    }
    exemplo.onclick=e=>{if(e.detail<=1 && !prox.disabled){if(janela){fecharPainel();alinhar();}else abrirPainel();}};
    const acompanhar=setInterval(alinhar,160);
    const mostrar=()=>{
      fecharPainel();
      const p=tour[i];rota=p[0];
      card.querySelector('h2').textContent=t(p.at(-2));card.querySelector('p').textContent=t(p.at(-1));
      card.querySelector('b').textContent=String(i+1).padStart(2,'0')+' / '+tour.length;
      card.querySelector('.om-track i').style.width=((i+1)*100/tour.length)+'%';
      $('#om-back').disabled=!i;
      exemplo.hidden=!paineis[rota]||$(rota)?.disabled;
      prox.textContent=i===tour.length-1?'Concluir':'Avançar';
      alinhar();requestAnimationFrame(alinhar);
    };
    const anterior=$('#om-back');
    anterior.onclick=e=>{if(e.detail<=1 && !prox.disabled && i>0){--i;mostrar()}};
    $('#om-skip').onclick=encerrarGuia;
    prox.onclick=e=>{
      if(e.detail>1 || prox.disabled)return;
      if(i+1<tour.length){i++;mostrar();return;}
      return encerrarGuia();
    };
    async function encerrarGuia(){
      if(prox.disabled)return;
      prox.disabled=true;fecharPainel();
      try{
        if(!demo)await feito('guide_chat');
        clearInterval(acompanhar);removeEventListener('resize',alinhar);
        guia.close();guia.remove();guia=null;
        document.body.classList.remove('em-visita');
        $('#input').focus();revelar?.();revelar=null;
      }catch{card.querySelector('output').textContent='Não foi possível salvar a preferência.';prox.disabled=false;}
    };
    guia.addEventListener('keydown',e=>{
      // Só uma ativação explícita do botão muda de etapa. Segurar Enter não avança de novo.
      if(e.repeat && (e.key==='Enter'||e.key===' '))e.preventDefault();
    });
    guia.showModal();mostrar();prox.focus();addEventListener('resize',alinhar);
  }
  if($('#feed')){
    const btn=el('button','om-repeat');btn.textContent='Rever o tutorial';
    btn.onclick=()=>{prefs.close();chat(true);};
    $('#tour').after(btn);
  }
  let relogio;
  function limpar(apenasEspera=false){
    const b=$('#nv-espera');
    if(!b||(apenasEspera&&!relogio))return;
    if(relogio&&document.body.dataset.state==="busy")$('#status').textContent='Respondendo…';
    clearInterval(relogio);relogio=null;b.hidden=true;
  }
  function espera(limite){
    limpar();
    const b=$('#nv-espera'), inicio=performance.now();
    b.hidden=false;b.querySelector('button').hidden=true;
    const marcar=()=>{
      const n=Math.floor((performance.now()-inicio)/1000);
      b.querySelector('span').textContent=t(n>=12?'A NVIDIA ainda não respondeu':'Aguardando a NVIDIA')+'  ·  '+n+' / '+limite+' s';
      $('#status').textContent=t('Aguardando a NVIDIA');
    };
    marcar();relogio=setInterval(marcar,1000);
  }
  function timeout(parcial){
    limpar();
    const b=$('#nv-espera'),acao=b.querySelector('button');
    b.hidden=false;
    b.querySelector('span').textContent=parcial?'A resposta parou. Mantive o trecho recebido.':'Tempo esgotado. Para aguardar mais, use Preferências → Conexões.';
    acao.hidden=false;acao.textContent='Conexões';
    acao.onclick=()=>painel.conexoes(document.body.dataset.provedor,'nvidia');
  }
  return {launcher,chat,espera,limpar,timeout,depois:fn=>{revelar=fn}};
})();
