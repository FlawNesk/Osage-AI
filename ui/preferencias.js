// Provider routes, distinct from the similarly named OpenRouter catalog entries.
const nvidiaDireta = [
  {rota:'super',nome:'Nemotron 3.5 Super VL',id:'nvidia/nemotron-3.5-super-vl-120b-a12b',visao:true,ferramentas:true},
  {rota:'ultra',nome:'Nemotron 3 Ultra',id:'nvidia/nemotron-3-ultra-550b-a55b',visao:false,ferramentas:true},
  {rota:'omni',nome:'Nemotron 3 Nano Omni',id:'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',visao:true,ferramentas:true}
];
const modeloNvidia = id => nvidiaDireta.find(item=>item.rota===id);
function acessoModelos(chaves){
  const nvidia=!!chaves?.nvidia, openrouter=!!chaves?.openrouter;
  return {nvidia,openrouter,soNvidia:nvidia&&!openrouter,soRouter:openrouter&&!nvidia};
}
const painel = (() => {
  const chat = !!document.querySelector('#feed');
  const diagnostico = !!document.querySelector('#arte-bloco');
  const botao = document.getElementById('preferencias');
  const dialogo = document.createElement('dialog');
  dialogo.className = 'preferencias';
  dialogo.setAttribute('aria-labelledby', 'pref-titulo');
  document.body.append(dialogo);
  const aparencia=document.getElementById('aparencia');
  const valores = {};
  let fila = Promise.resolve();

  let online = false;
  let versaoImagem = 0;

  function seletor(id, titulo, itens) {
    const opcoes = itens.map(([k, nome]) => '<option value="'+k+'">'+nome+'</option>').join('');
    return '<label class="campo"><span>'+titulo+'</span><select data-pref="'+id+'">'+opcoes+'</select></label>';
  }
  function chave(id, titulo) {
    return '<label class="campo"><span>'+titulo+'</span><input type="checkbox" data-pref="'+id+'"></label>';
  }
  dialogo.innerHTML = `
    <header><button class="fechar-prefs" aria-label="Fechar preferências">←</button><h2 id="pref-titulo">Preferências</h2><span class="p-brand">Osage <span>AI</span></span></header>
    <nav aria-label="Seções das preferências"></nav>
    <div class="pref-pagina" data-pagina="Aparência">
      ${seletor('idioma','Idioma',[['en','English'],['es','Español'],['ja','日本語'],['pt-BR','Português (Brasil)']])}
      ${seletor('tema','Tema',[['estacao','Weather Station'],['ciclone','Anticyclone'],['sinal','Red Signal'],['grafite','Grafite'],['chuva','Chuva'],['madrugada','Madrugada'],['aurora','Aurora'],['ocaso','Fim de tarde']])}
      ${diagnostico?'':chave('guarda_chuva','Guarda-chuva 3D em ASCII')}
      ${chave('cidade','Cidade e trem ao fundo')}
      ${diagnostico?'':seletor('retrato','Retrato do chat',[['original','ASCII original'],['volume','Pelúcia 3D em ASCII']])}
      ${seletor('pelucia','Pelúcia',[['original','Osage original'],['oculta','Ocultar']])}
      ${chat || diagnostico ? seletor('turma','Companhia',[['solo','Só uma'],['passeio','Passeio'],['festa','Turma toda']]) : ''}
      <button id="importar-png" class="secundario">Adicionar personagem em PNG…</button>
      ${chave('reacao','Reagir ao fim da resposta')}
    </div>
    ${extras.html(seletor,chave)}
    <div class="pref-pagina" data-pagina="Efeitos" hidden>
      ${chave('paralaxe','Profundidade com o mouse')}
      ${chave('efeitos','Efeitos de movimento')}
      ${seletor('trilha','Trilha do cursor',[['desligada','Desligada'],['bruma','Bruma'],['estrelas','Estrelinhas'],['chuva','Gotas de chuva'],['fita','Fita de luz'],['ascii','Símbolos ASCII']])}
      ${chave('repulsao','Repulsão no retrato ASCII')}
      ${chave('aura','Aura da pelúcia móvel')}
      ${chave('inercia','Deslizar ao soltar')}
      <div id="amostra-trilha"><span></span></div>
    </div>
    <div class="pref-pagina" data-pagina="Abertura" hidden>
      ${seletor('abertura','Próxima abertura',[['completa','ASCII + música'],['ascii','Somente ASCII'],['direta','Entrar direto']])}
      <small>A música termina junto com o desenho. Com movimento reduzido, a abertura é estática e silenciosa.</small>
      <label class="campo volume"><span>Volume da abertura</span><output id="nivel"></output><input data-pref="volume" type="range" min="0" max="100" step="1"></label>
    </div>
    <div class="pref-pagina" data-pagina="Leitura" hidden>
      ${seletor('fonte','Texto da conversa',[['compacta','Compacto'],['normal','Padrão'],['grande','Grande']])}
      ${seletor('largura','Largura da conversa',[['padrao','Padrão'],['ampla','Ampla']])}
      ${seletor('envio','Enviar mensagem',[['enter','Enter'],['ctrl','Ctrl + Enter']])}
    </div>
    ${chat ? `<div class="pref-pagina" data-pagina="Sessão" hidden>


      <label class="campo">Janela sempre no topo<input type="checkbox" id="fixar"></label>
      <button id="exportar" class="secundario" disabled>Salvar conversa em TXT…</button>
    </div>` : ''}
    ${diagnostico ? '<div class="pref-pagina" data-pagina="Sessão" hidden></div>' : ''}
    <div class="pref-pagina" data-pagina="Conexões" hidden>
      <section id="discord-card">
        ${chave('discord_rpc','Discord Rich Presence')}
        <small>Exibe no Discord a atividade da Osage e o contador de 670 horas. Sem mensagens, nomes de arquivos ou músicas.</small>
        <output id="discord-status" role="status"></output>
      </section>

      <details id="nv-painel" open><summary>NVIDIA · chave direta</summary>
        <label>Modelo NVIDIA<select id="nv-modelos"></select></label>
        <label>Chave NVIDIA<input class="entrada-chave" id="key-nvidia" type="password" autocomplete="off" placeholder="NVIDIA_API_KEY"></label>
        <small id="nv-credencial"></small>
        <button id="nv-usar">Usar modelo</button>
        <output id="nv-status" aria-live="polite"></output>
        <small>${chat ? 'Trocar o modelo inicia um novo contexto.' : 'O modelo será usado ao iniciar a conversa.'}</small>
      </details>
      ${chave('wait_long','Espera estendida da NVIDIA')}
      <small>O limite sem resposta passa de 45 para 150 segundos. Você pode parar a qualquer momento.</small>
      <details id="or-painel"><summary>OpenRouter · modelos gratuitos</summary>
      <label>Chave OpenRouter<input class="entrada-chave" id="key-openrouter" type="password" autocomplete="off" placeholder="OPENROUTER_API_KEY"></label>
      <button id="or-conectar">Verificar e salvar</button> <button id="or-verificar">Verificar chave atual</button>
      <output aria-live="polite" id="or-status"></output>
      <div id="or-catalogo" hidden>
        <label>Modelos gratuitos de texto<select id="or-modelos"></select></label>
        <button id="or-usar">${chat ? 'Usar nesta conversa' : diagnostico ? 'Abrir conversa com este modelo' : 'Selecionar no launcher'}</button>
        <p><small>${chat || diagnostico ? 'Começa um novo contexto. As próximas mensagens vão para o OpenRouter e o provedor escolhido.' : 'O modelo será usado ao iniciar a conversa.'}</small></p>
      </div>

      </details>
    </div>
    <div class="pref-pagina" data-pagina="Guia rápido" hidden>
      <section id="tour"><div class="tour-capa"><img data-om-img alt=""><div><small id="tour-pos"></small><h3></h3></div></div>
        <p></p><div class="tour-acoes"><button id="tour-voltar">Voltar</button><button id="tour-ir"></button><button id="tour-mais">Avançar</button></div>
      </section>
      ${chat?'':`<section id="updates">
        <h3>Atualizações</h3><small id="versao-app"></small>
        <p id="descricao-canal" hidden></p>
        <button id="ver-release" hidden>Abrir no GitHub</button>
        ${chave('check_launch','Procurar ao abrir o launcher')}
        <button id="procurar-versao">Verificar agora</button>
        <button id="usar-versao" hidden>Baixar e instalar</button>
        <p id="estado-versao" role="status"></p>
      </section>`}
    </div>
    <div class="aviso" role="status"></div>`;
  const buscar = s => dialogo.querySelector(s);
  const aviso = texto => {buscar('.aviso').textContent = texto;};
  const voltar = document.getElementById('voltar-launcher');
  if(voltar) voltar.onclick=async()=>{
    voltar.disabled=true;
    try {await fila; await osage.api.voltar_launcher();}
    catch {voltar.disabled=false;voltar.title='Falha ao abrir o launcher. Tente novamente.';}
  };
  const paginas = [...dialogo.querySelectorAll('[data-pagina]')];
  for (const pagina of paginas) {
    const tab = document.createElement('button');
    tab.dataset.tab=pagina.dataset.pagina;
    tab.textContent = pagina.dataset.pagina;
    tab.setAttribute('aria-pressed', String(!pagina.hidden));
    tab.onclick = () => {
      aviso('');
      if(pagina.dataset.pagina==='Guia rápido')guia();
      pagina.scrollTop=0;
      buscar('#mail-state').textContent='';
      for(const p of paginas) p.hidden = p !== pagina;
      for(const b of buscar('nav').children) b.setAttribute('aria-pressed', String(b===tab));
    };
    buscar('nav').append(tab);
  }
  const etapas=[
    ['Conexões','Escolha NVIDIA para o Nemotron direto ou OpenRouter para o catálogo. Uma chave só mostra os modelos do próprio serviço.','Conexões'],
    ['Sessões','No chat, crie sessões na lateral e escolha uma pasta por projeto. Abra uma sessão antiga para continuar de onde parou.',null],
    ['Osage Desktop','Na barra lateral do chat, abra a Osage. Clique nela para responder, arraste para lançar ou deixe a pelúcia passear.',chat?'#abrir-alive':null],


    ['Fundo','Escolha um papel de parede ou GIF. Com uma música tocando, ligue a Orquestra para ver as pelúcias acompanharem o ritmo.','Fundo'],
    ['Caixa postal','Envie uma sugestão ou relate um erro. Confira a imagem antes de enviar. Se estiver offline, salve o ZIP para entregar ao Flaw.','Caixa postal']
  ];
  let etapa=0;
  function trocarAba(nome){buscar('nav [data-tab="'+nome+'"]')?.click();}
  function guia(){
    const [titulo,texto,ir]=etapas[etapa];
    buscar('#tour-pos').textContent='OSAGE AI    /    '+(etapa+1)+'  ·  '+etapas.length;
    buscar('#tour h3').textContent=titulo;
    buscar('#tour p').textContent=texto;
    buscar('#tour-voltar').disabled=etapa===0;
    buscar('#tour-mais').textContent=etapa===etapas.length-1?'Concluir':'Avançar';
    const abrir=buscar('#tour-ir');
    abrir.hidden=!ir||!!(ir.startsWith('#')&&(document.querySelector(ir)?.hidden||document.querySelector(ir)?.disabled));
    abrir.textContent='Abrir';
    abrir.onclick=()=>{
      if(ir.startsWith('#')){dialogo.close();document.querySelector(ir)?.click();}
      else trocarAba(ir);
    };
  }
  buscar('#tour-voltar').onclick=()=>{if(etapa>0)etapa--;guia();};
  buscar('#tour-mais').onclick=()=>{
    if(++etapa===etapas.length){etapa=0;dialogo.close();}
    guia();
  };
  guia();
  if(!chat){
    const inicio=document.querySelector('#guia-inicio');
    if(inicio)inicio.onclick=()=>{botao.click();trocarAba('Guia rápido');};
    const estado=buscar('#estado-versao'), verificar=buscar('#procurar-versao'), usar=buscar('#usar-versao');
    const avisoVersao=document.createElement('aside');
    avisoVersao.id='release-notice';avisoVersao.hidden=true;
    avisoVersao.setAttribute('aria-live','polite');
    avisoVersao.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/></svg>
      <div><strong>Atualização disponível</strong><small data-raw></small></div>
      <button id="release-go"></button><button id="release-later">Mais tarde</button>`;
    document.body.append(avisoVersao);
    const agora=avisoVersao.querySelector('#release-go'), depois=avisoVersao.querySelector('#release-later');
    depois.onclick=()=>{avisoVersao.hidden=true;};
    let info,proxima,direto=false;
    async function consultar(){
      if(!info?.ativo||verificar.disabled)return;
      verificar.disabled=true;usar.hidden=true;estado.textContent='Aguarde…';
      try{
        const oferta=await osage.api.verificar_lancamento();
        proxima=oferta.versao;direto=oferta.direto;
        avisoVersao.hidden=true;

        usar.hidden=!proxima||!direto;
        if(proxima){
          avisoVersao.querySelector('small').textContent='Osage AI  '+info.versao+'  →  '+proxima;
          agora.textContent=direto?'Atualizar agora':'Abrir no GitHub';
          avisoVersao.hidden=false;
        }
        estado.textContent=proxima?'Osage AI '+proxima+' · '+osageLocale.t(info.msi?'Atualização disponível':'Atualize pelo ZIP portátil.'):'Você já usa a versão mais recente.';
        if(inicio){
          inicio.textContent=proxima?'↑':'?';
          inicio.title=proxima?'Atualização disponível':'Guia rápido';
        }
      }catch{estado.textContent='Não foi possível verificar a versão.';}
      finally{verificar.disabled=false;}
    }
    verificar.onclick=consultar;
    agora.onclick=()=>buscar('#ver-release').click();
    window.addEventListener('osageready',async()=>{
      try{
        info=await osage.api.versao_app();
        buscar('#versao-app').textContent='Osage AI  '+info.versao;
        const browser=buscar('#ver-release');
        browser.hidden=!info.ativo;
        browser.onclick=()=>osage.api.abrir_releases().catch(()=>estado.textContent='Não foi possível verificar a versão.');
        verificar.disabled=campo('check_launch').disabled=!info.ativo;
        if(!info.ativo)estado.textContent='Canal de atualizações ainda não publicado.';
        await pronta;
        if(info.ativo&&valores.check_launch!==false)consultar();
      }catch{estado.textContent='Não foi possível verificar a versão.';}
    },{once:true});
  }
  function campo(k) {return buscar('[data-pref="'+k+'"]');}
  const rpcStatus=buscar('#discord-status'), rpcToggle=campo('discord_rpc');
  let rpcTimer, rpcRevision=0;
  function atualizarDiscord(){
    clearTimeout(rpcTimer);
    const revision=++rpcRevision;
    if(!dialogo.open||rpcStatus.closest('.pref-pagina').hidden)return;
    if(!rpcToggle.checked){rpcStatus.textContent='';return;}
    const labels={connected:'Conectado ao Discord',connecting:'Conectando ao Discord…',
      waiting:'Aguardando o Discord para desktop. Vou tentar novamente.'};
    const refresh=async()=>{
      if(revision!==rpcRevision)return;
      let state;
      try{state=await osage.api.estado_discord();}catch{state='waiting';}
      if(revision!==rpcRevision)return;
      rpcStatus.textContent=labels[state]||labels.connecting;
      rpcStatus.dataset.state=state;
      rpcTimer=setTimeout(refresh,2000);
    };
    refresh();
  }
  new MutationObserver(atualizarDiscord).observe(rpcStatus.closest('.pref-pagina'),{attributes:true,attributeFilter:['hidden']});
  new MutationObserver(atualizarDiscord).observe(dialogo,{attributes:true,attributeFilter:['open']});
  function opcoesPelucia(nomes) {
    const select = campo('pelucia');
    select.replaceChildren(new Option('Osage original','original'));
    for(const nome of nomes.filter(n => n !== 'original')) select.add(new Option('PNG · '+nome.slice(0,6),nome));
    select.add(new Option('Ocultar','oculta'));
  }
  // Os cartões e o seletor usam a mesma lista e a mesma gravação.
  const paleta=document.createElement('div');
  paleta.className='paleta';
  paleta.setAttribute('role','group');
  paleta.setAttribute('aria-label','Tema da janela');
  for(const opcao of campo('tema').options) {
    const b=document.createElement('button');
    b.type='button';
    b.dataset.amostra=opcao.value;
    b.textContent=opcao.textContent;
    b.onclick=()=>gravar('tema',opcao.value);
    paleta.append(b);
  }
  campo('tema').parentElement.hidden=true;
  campo('tema').parentElement.after(paleta);
  async function imagem() {
    const versao = ++versaoImagem;
    const img = document.querySelector(chat ? '.pet' : diagnostico ? '#avatar' : '#sprite');
    const src = await osage.api.imagem_pelucia(valores.pelucia);
    if(versao !== versaoImagem) return;
    img.hidden = !src;
    const twin=document.getElementById('duet-back');
    if(twin){
      twin.hidden=!src;
      if(src)twin.src=src;else twin.removeAttribute('src');
    }
    if(chat) document.body.style.setProperty('--osage-retrato',src?'url('+src+')':'none');
    if(diagnostico) document.body.style.setProperty('--retrato', src ? 'url('+src+')' : 'none');
    else if(src) img.src = src;
    document.dispatchEvent(new CustomEvent('pelucia',{detail:src}));
  }
  function aplicar(k) {
    const v = valores[k];
    custom.render(k);
    if(k==='favoritos'||k==='customPalette') return;
    if(k==='idioma') window.osageLocale.set(v);
    document.body.dataset[k] = String(v);
    const controle = campo(k);
    if(!controle) return;
    if(controle.type === 'checkbox') controle.checked = v;
    else controle.value = v;
    if(k==='tema'){
      if(aparencia) aparencia.querySelector('small').textContent=controle.selectedOptions[0].textContent;
      for(const botao of paleta.children) botao.setAttribute('aria-pressed',String(botao.dataset.amostra===v));
    }
    if(k==='efeitos'||k==='pelucia'||['trilha','repulsao','aura','inercia','turma'].includes(k)) {
      const parado=valores.efeitos===false;
      campo('trilha').disabled=campo('repulsao').disabled=parado;
      campo('aura').disabled=valores.pelucia==='oculta';
      campo('inercia').disabled=parado||campo('aura').disabled;
      if(campo('turma')) campo('turma').disabled=campo('aura').disabled;
      buscar('#amostra-trilha span').textContent=parado?'Movimento desativado':
        valores.trilha==='desligada'?'Escolha uma trilha para testar aqui':'Passe o cursor aqui para testar';
    }
    if(k === 'volume') buscar('#nivel').textContent = v+'%';
    if(k === 'abertura') campo('volume').disabled = v !== 'completa';
    if(k === 'pelucia') {
      campo('reacao').disabled = v === 'oculta';
      imagem().catch(() => aviso('Não foi possível abrir a imagem.'));
    }
    if(chat && k === 'envio') {
      document.querySelector('.hint').textContent = v === 'ctrl' ? 'Ctrl + Enter para enviar' : 'Shift + Enter para nova linha';
      document.querySelector('#send').title = v === 'ctrl' ? 'Enviar (Ctrl + Enter)' : 'Enviar (Enter)';
    }
  }
  function gravar(k,v) {
    valores[k] = v;
    aplicar(k);
    fila = fila.then(() => osage.api.ajustar(k,v)).catch(() => {
      if(k==='discord_rpc'&&valores[k]===v){valores[k]=!v;aplicar(k);}
      aviso('Não foi possível salvar a preferência.');
    });
    if(k==='discord_rpc')fila.then(atualizarDiscord);
    return fila;
  }
  for(const controle of dialogo.querySelectorAll('[data-pref]')) {
    controle.onchange = () => gravar(controle.dataset.pref, controle.type==='range' ? Number(controle.value) :
      controle.type==='checkbox' ? controle.checked : controle.value);
  }
  campo('volume').oninput = e => {buscar('#nivel').textContent=e.target.value+'%';};
  const nvChave=buscar('#key-nvidia'), nvModelos=buscar('#nv-modelos');
  const nvUsar=buscar('#nv-usar'), nvStatus=buscar('#nv-status');
  for(const item of nvidiaDireta)nvModelos.add(new Option(item.nome+' · '+osageLocale.t(item.visao?'Visão':'Só texto'),item.rota));
  function modeloAtual(){
    return document.querySelector('#provedor')?.value || document.body.dataset.provedor;
  }
  function viaNvidia(id){
    const rota=modeloNvidia(id);
    buscar('#nv-painel').open=!!rota;
    buscar('#or-painel').open=!rota;
    nvModelos.value=rota?.rota||'super';
    nvStatus.textContent=rota && modeloAtual()===id ? 'Modelo selecionado · '+rota.nome : '';
    nvUsar.textContent='Usar modelo';
  }
  nvModelos.onchange=()=>{nvStatus.textContent='';};
  nvChave.oninput=()=>{
    nvStatus.textContent='';
    nvUsar.textContent=nvChave.value.trim()?'Salvar e usar':'Usar modelo';
  };
  nvChave.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();nvUsar.click();}};
  nvUsar.onclick=async()=>{
    nvUsar.disabled=nvChave.disabled=nvModelos.disabled=true;
    nvStatus.textContent='Selecionando modelo…';
    try{
      const mensagem=await escolher(nvModelos.value,nvModelos.selectedOptions[0].textContent,nvChave.value.trim());
      if(mensagem){nvStatus.textContent=mensagem;return;}
      nvChave.value='';
      dialogo.close();
    }catch{nvStatus.textContent='Não foi possível aplicar o modelo NVIDIA.';}
    finally{nvUsar.disabled=nvChave.disabled=nvModelos.disabled=false;}
  };
  const orStatus=buscar('#or-status'), orCatalogo=buscar('#or-catalogo');
  const orModelos=buscar('#or-modelos'), orChave=buscar('#key-openrouter');
  const orSalvar=buscar('#or-conectar'), orAtual=buscar('#or-verificar'), orUsar=buscar('#or-usar');
  let sugerido='';
  async function conectarRouter(salvar) {
    const nova=salvar ? orChave.value.trim() : '';
    orCatalogo.hidden=true;
    if(salvar && !nova){orStatus.textContent='Cole a chave no campo acima.';orChave.focus();return;}
    aviso('');orStatus.textContent='Verificando a chave com o OpenRouter…';
    orSalvar.disabled=orAtual.disabled=orChave.disabled=true;
    try {
      const resultado=await osage.api.conectar_openrouter(nova);
      orStatus.textContent=resultado.mensagem;
      if(!resultado.ok) return;
      orChave.value='';orChave.placeholder='Chave configurada';
      orModelos.replaceChildren(new Option('OpenRouter Free · Automático · Visão','or-free'));
      orStatus.textContent='Chave verificada. Buscando modelos gratuitos…';
      try {
        const ids=await osage.api.catalogo_gratuito();
        for(const modelo of ids) {
          const nome=modelo.id.replace(/:free$/,'');
          const capacidade=modelo.contexto ? ' · '+Math.round(modelo.contexto/1000)+'k' : '';
          const suporte=(modelo.ferramentas?' · Projeto':' · Chat')+(modelo.visao?' · Visão':'');
          orModelos.add(new Option(nome+capacidade+suporte,'or:'+modelo.id));
        }
        orStatus.textContent=ids.length ? 'Conectado · '+ids.length+' modelos gratuitos no catálogo.' : 'Chave verificada. O catálogo não lista modelos de texto gratuitos agora.';
      } catch {orStatus.textContent='Chave verificada. Catálogo indisponível. Use a escolha automática ou verifique de novo.';}
      if(sugerido && [...orModelos.options].some(o=>o.value===sugerido)) orModelos.value=sugerido;
      sugerido='';
      orCatalogo.hidden=false;
    } catch {orStatus.textContent='Falha ao verificar ou guardar a chave no sistema.';}
    finally {orSalvar.disabled=orAtual.disabled=orChave.disabled=false;}
  }
  orChave.oninput=()=>{orCatalogo.hidden=true;orStatus.textContent='';};
  orChave.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();orSalvar.click();}};
  orSalvar.onclick=()=>conectarRouter(true);
  orAtual.onclick=()=>conectarRouter(false);
  async function escolher(id,nome,token=''){
    if(modeloNvidia(id)){
      await fila;
      const falha=await osage.api.usar_nvidia(id,token);
      if(falha)return falha;
      if(!chat){
        const destino=document.querySelector('#provedor');
        destino.value=id;
        destino.dispatchEvent(new CustomEvent('change',{detail:{salvo:true}}));
      }
      return '';
    }
    if(chat || diagnostico) {
      const msg=await osage.api.usar_gratuito(id);
      if(msg && !msg.startsWith('Modelo selecionado')) return msg;
    } else {
      const destino=document.querySelector('#provedor');
      if(![...destino.options].some(o=>o.value===id)) destino.lastElementChild.append(new Option(nome,id));
      destino.value=id;
      destino.dispatchEvent(new Event('change'));
    }
    return '';
  }
  orUsar.onclick=async()=>{
    orUsar.disabled=true;
    try {
      const mensagem=await escolher(orModelos.value,orModelos.selectedOptions[0].textContent);
      if(mensagem) orStatus.textContent=mensagem;
      else dialogo.close();
    } catch {orStatus.textContent='Não foi possível abrir o modelo selecionado.';}
    finally {orUsar.disabled=false;}
  };
  buscar('#importar-png').onclick = async event => {
    const button=event.currentTarget;
    button.disabled=true;aviso('');
    try {
      const nome = await osage.api.importar_pelucia();
      if(!nome) return;
      opcoesPelucia((await osage.api.preferencias()).pelucias);
      await gravar('pelucia',nome);
    } catch {aviso('Escolha um PNG de até 12 MB e 20 megapixels.');}
    finally {button.disabled=false;}
  };
  if(chat) {
    buscar('#fixar').onchange = async e => {
      const c=e.target;
      try {c.checked = await osage.api.fixar(c.checked);}
      catch {c.checked=!c.checked; aviso('Não foi possível fixar a janela.');}
    };
    buscar('#exportar').onclick = async () => {
      const texto=[...document.querySelectorAll('.msg')].map(row=>row.querySelector('strong').textContent+'\n'+row.querySelector('p').textContent).join('\n\n');
      try {if(await osage.api.exportar(texto)) aviso('Conversa salva.');}
      catch {aviso('Não foi possível salvar a conversa.');}
    };
  }
  dialogo.addEventListener('close',()=>{

    dialogo.querySelectorAll('input[type=password]').forEach(c=>{c.value='';});
    document.dispatchEvent(new Event('osage-keys'));
  });
  buscar('.fechar-prefs').onclick = () => dialogo.close();
  dialogo.addEventListener('click',e => {
    if(e.target!==dialogo) return;
    const r=dialogo.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) dialogo.close();
  });
  botao.onclick=()=>{
    aviso('');
    viaNvidia(modeloAtual()?.startsWith('or')?'or-free':modeloNvidia(modeloAtual())?.rota||'super');
    buscar('#nv-credencial').textContent='';
    osage.api.situacao_chaves().then(dados=>{
      buscar('#nv-credencial').textContent=dados.nvidia?'Chave NVIDIA salva neste PC.':'';
      for(const nome of ['nvidia','openrouter']) buscar('#key-'+nome).placeholder=dados[nome]?'Chave configurada · cole outra para trocar':'Cole sua chave';
    }).catch(()=>{});
    if(chat) buscar('#exportar').disabled=!document.querySelector('.msg');

    dialogo.showModal();
    custom.open();
  };
  const custom=extras.bind(dialogo, valores, gravar, aviso);
  const lang=document.querySelector('.switch-language');
  if(lang) lang.onchange=()=>gravar('idioma',lang.value);
  const pronta = new Promise(resolve=>{
    async function iniciar() {
      try {
        const data=await osage.api.preferencias();
        opcoesPelucia(data.pelucias);
        Object.assign(valores,data.valores);window.legacyAvailable=data.legacy;
        if(data.safe){
          // Session-only fallback. The user's saved preferences stay intact.
          Object.assign(valores,{efeitos:false,cidade:false,abertura:'direta',guarda_chuva:false,
            turma:'solo',paralaxe:false,wall:false,retrato:'original'});
          document.body.dataset.safe='true';
        }
        if(data.linux){
          // Keep the animated portrait, without starting a WebKit multimedia pipeline.
          document.body.dataset.linux='true';
          if(valores.abertura==='completa')valores.abertura='ascii';
          const sound=campo('abertura').querySelector('[value=completa]');
          if(sound)sound.remove();
          const volume=campo('volume').closest('label');
          volume.hidden=true;
          if(volume.previousElementSibling?.tagName==='SMALL')volume.previousElementSibling.hidden=true;
        }
        for(const k of Object.keys(valores)) aplicar(k);
        if(aparencia) {
          aparencia.disabled=false;
          aparencia.onclick=()=>{botao.click();buscar('nav button').click();};
        }
        botao.disabled=false;
      } catch {botao.title='Preferências indisponíveis';} finally {resolve();}
    }
    if(window.osage?.api) iniciar(); else window.addEventListener('osageready',iniciar,{once:true});
  });
  function conexoes(id='',provider='') {
    sugerido=id;
    botao.click();
    [...buscar('nav').children].find(item=>item.dataset.tab==='Conexões').click();
    if(provider==='nvidia'||modeloNvidia(id)){
      sugerido='';
      viaNvidia(modeloNvidia(id)?id:'super');
      nvChave.focus();
    }else{
      viaNvidia('or-free');
      if(orCatalogo.hidden) orChave.focus();
    }
  }
  function lembrarModelo(id){
    fila=fila.then(()=>osage.api.selecionar_modelo(id)).catch(()=>aviso('Não foi possível salvar a preferência.'));
    return fila;
  }
  return {valores, pronta, conexoes, escolher, lembrarModelo, gravar, trocarAba, favoritos:lista=>gravar('favoritos',lista), salvas:()=>fila,
    estado(estado){online=['ready','busy'].includes(estado);}};
})();
