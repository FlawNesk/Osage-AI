/* A interface só exibe prévias. O processo da janela guarda os acessos autorizados. */
const projeto = (() => {
  const obter = id => document.getElementById(id);
  const painelProjeto = obter('painel-projeto');
  const revisao = obter('revisao');
  const modo = obter('modo-projeto');
  const anexos = obter('anexos');
  const formatar = n => n.toLocaleString(document.documentElement.lang);
  let disponivel = false;
  let pedido = null;
  let geracao = 0;
  let ultimoUso = null;
  let detalhes = {};
  let estadoAtual = 'loading';
  let operando = false;
  function instrucoesMcp(){
    const textos={
      en:['Select Node.js, then the installed Playwright MCP cli.js. Edge uses an isolated profile. Each tool call needs your approval.','Choose a trusted executable. It runs with your account permissions. Its tool descriptions go to the model in Project mode.'],
      es:['Elige Node.js y luego el archivo cli.js de Playwright MCP instalado. Edge usa un perfil aislado. Cada acción requiere tu aprobación.','Elige un ejecutable de confianza. Usa tus permisos. El modelo recibe las descripciones de las herramientas en modo Proyecto.'],
      ja:['Node.js とインストール済みの Playwright MCP の cli.js を順に選択します。Edge は分離されたプロファイルを使用し、操作ごとに承認が必要です。','信頼できる実行ファイルを選択してください。ユーザー権限で実行され、プロジェクトモードではツールの説明がモデルに送信されます。'],
      'pt-BR':['Selecione o Node.js e depois o cli.js do Playwright MCP instalado. O Edge usa um perfil isolado. Cada ação requer aprovação.','Escolha um executável confiável. Ele roda com suas permissões. No modo Projeto, as descrições das ferramentas seguem ao modelo.']
    };
    const [edge,mcp]=textos[document.documentElement.lang]||textos.en;
    obter('info-edge').textContent=edge;
    obter('opcoes-mcp').querySelector('small').textContent=mcp;
  }
  instrucoesMcp();
  document.addEventListener('osage-language',instrucoesMcp);

  function aviso(mensagem) {
    obter(painelProjeto.open ? 'projeto-status' : 'nota-projeto').textContent = mensagem || '';
  }

  function ativo() {
    return disponivel && detalhes.suporta && modo.checked && !!(detalhes.pasta || detalhes.mcp);
  }

  function bloqueado(){return disponivel&&(operando||!!detalhes.bloqueado);}
  function mostrarAcesso() {
    document.dispatchEvent(new Event('osage-attachments'));
    const busy = operando || estadoAtual === 'busy';
    const projetoAtivo = ativo();
    obter('abrir-projeto').classList.toggle('em-uso',projetoAtivo);
    const botao=obter('abrir-projeto');
    const nome=projetoAtivo ? 'Projeto ativo' : 'Projeto';
    (botao.querySelector('span')||botao).textContent=nome;
    botao.setAttribute('aria-label',nome);
    obter('local-projeto').toggleAttribute('data-raw',projetoAtivo);
    obter('local-projeto').textContent = projetoAtivo ? [detalhes.pasta?.split(/[\\/]/).pop(),detalhes.mcp].filter(Boolean).join(' · ') : 'Conversa';
    obter('local-projeto').title = detalhes.pasta || '';
    obter('caminho-projeto').textContent = detalhes.pasta || 'Nenhuma pasta selecionada';
    obter('soltar-pasta').hidden = !detalhes.pasta;
    obter('desconectar-mcp').hidden = !detalhes.mcp;
    obter('servidor-atual').textContent = detalhes.mcp ? detalhes.mcp+' · '+detalhes.ferramentas.join(', ') : 'Nenhum servidor conectado';
    modo.disabled = busy || !detalhes.suporta || !(detalhes.pasta || detalhes.mcp);
    obter('info-projeto').textContent = !detalhes.suporta ?
      'Selecione o Nemotron Super ou um modelo compatível com ferramentas.' :
      'Cada ação pede sua aprovação. Os dados aprovados acompanham o pedido ao modelo.';
    for(const id of ['escolher-pasta','soltar-pasta','desconectar-mcp','conectar-mcp','navegar-mcp']) {
      obter(id).disabled = busy || (!detalhes.suporta && !['soltar-pasta','desconectar-mcp'].includes(id));
    }
    obter('novo-contexto').disabled = busy || estadoAtual==='loading';
    obter('anexar').disabled = busy;
  }

  async function atualizar() {
    if(!disponivel) return;
    const versao = ++geracao;
    try {
      const dados = await osage.api.projeto();
      if(versao!==geracao) return;
      detalhes = dados;
      agente.atualizar(dados);
      if(!dados.suporta || (!dados.pasta && !dados.mcp)) modo.checked=false;
      mostrarAcesso();
      anexos.replaceChildren();
      anexos.hidden = !dados.anexos.length;
      obter('aviso-anexos').textContent=dados.aviso;
      obter('anexar').title=dados.visao ? 'Anexar foto, texto ou código' : 'Texto e código. Para fotos, escolha um modelo com Visão.';
      dados.anexos.forEach((nome,indice)=>{
        const botao=document.createElement('button');
        botao.dataset.raw='';
        botao.textContent=nome+'  ×';
        if(dados.miniaturas[indice]) {
          const miniatura=document.createElement('img');
          miniatura.alt='';miniatura.src=dados.miniaturas[indice];botao.prepend(miniatura);
        }
        botao.title='Remover '+nome;
        botao.onclick=()=>acao(()=>osage.api.remover_anexo(indice));
        anexos.append(botao);
      });
      document.dispatchEvent(new Event('osage-attachments'));
      if(!ultimoUso) uso(null);
    } catch {aviso('Não foi possível consultar o projeto.');}
  }

  async function acao(chamada,aguarde='') {
    if(operando || estadoAtual==='busy')return;
    operando=true;
    mostrarAcesso();
    aviso(aguarde);
    try {
      const mensagem=await chamada();
      await atualizar();
      aviso(mensagem);
    } catch (erro) {
      aviso(typeof erro==='string'?erro:'Não foi possível concluir a ação. Tente novamente.');
    } finally {
      operando=false;
      if(disponivel)mostrarAcesso();
    }
  }

  function abrir() {
    aviso('');
    obter('projeto-status').textContent='';
    painelProjeto.showModal();
    atualizar();
  }
  obter('modelo-chat').onclick=()=>galeria.abrir();
  obter('abrir-projeto').onclick=abrir;
  obter('contexto').onclick=abrir;
  obter('fechar-projeto').onclick=()=>painelProjeto.close();
  obter('anexar').onclick=()=>acao(()=>osage.api.anexar());
  obter('input').addEventListener('paste',e=>{
    const file=e.clipboardData?.files?.[0];
    if(!disponivel||!file?.type.startsWith('image/'))return;
    e.preventDefault();
    if(file.size>12*1024*1024)return aviso('Escolha uma imagem de até 12 MiB.');
    acao(async()=>{
      const revision=geracao;
      const data=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onerror=()=>reject('A imagem está corrompida ou tem formato incompatível.');
        reader.onload=()=>resolve(reader.result);
        reader.readAsDataURL(file);
      });
      if(revision!==geracao)return 'A sessão mudou. Selecione os arquivos novamente.';
      return osage.api.colar_imagem(data);
    });
  });
  obter('escolher-pasta').onclick=()=>acao(()=>osage.api.escolher_pasta(false));
  obter('soltar-pasta').onclick=()=>acao(()=>osage.api.escolher_pasta(true));
  obter('conectar-mcp').onclick=async()=>{
    const args=obter('args-mcp').value;
    obter('args-mcp').value='';
    await acao(()=>osage.api.configurar_mcp(args),'Aguardando servidor…');
  };
  obter('navegar-mcp').onclick=async()=>{
    await acao(()=>osage.api.conectar_navegador(),'Aguardando servidor…');
    if(detalhes.mcp) obter('opcoes-mcp').open=true;
  };
  obter('desconectar-mcp').onclick=()=>acao(()=>osage.api.configurar_mcp(null));
  obter('novo-contexto').onclick=async()=>{
    try {if(await osage.api.novo_contexto()===true)uso(null);}
    catch {aviso('Não foi possível concluir a ação. Tente novamente.');}
  };
  modo.onchange=mostrarAcesso;

  function uso(dados) {
    ultimoUso=dados;
    const limite=dados?.limite || detalhes.contexto;
    const contexto=dados ? dados.entrada+dados.saida : 0;
    const percentual=limite ? Math.min(100,contexto*100/limite) : 0;
    const marca=dados?.estimativa?'≈ ':'';
    const legenda=limite ? ' / '+formatar(limite) : '';
    obter('tokens').textContent=dados ? marca+formatar(contexto)+legenda+' tokens' : 'Contexto novo';
    obter('modelo-real').textContent=dados?.modelo || modeloNvidia(document.body.dataset.provedor)?.id || 'Aguardando o primeiro envio';
    obter('uso-entrada').textContent=dados ? marca+formatar(dados.entrada) : '—';
    obter('uso-saida').textContent=dados ? marca+formatar(dados.saida) : '—';
    obter('uso-total').textContent=dados ? (dados.total_estimado?'≈ ':'')+formatar(dados.total) : '—';
    obter('indicador').style.setProperty('--uso',percentual+'%');
    obter('progresso-uso').hidden=!limite;
    obter('progresso-uso').value=percentual;
    const capacidade=limite ? formatar(limite)+' tokens de contexto. ' : 'Limite de contexto indisponível. ';
    obter('explica-uso').textContent=capacidade+'Entrada e saída da última requisição. Acumulado desde o último reinício, incluindo ferramentas. '+
      (document.body.dataset.provedor==='super'?'Histórico ajustado ao espaço disponível.':'Até dez trocas ficam na memória.')+
      (dados?.total_estimado?' ≈ indica estimativa por caracteres.':'');
  }

  function desativar() {
    agente.ativar(false);
    geracao++;
    disponivel=false;
    detalhes={};modo.checked=false;
    anexos.replaceChildren();anexos.hidden=true;
    obter('aviso-anexos').textContent='';
    for(const id of ['barra-contexto','anexar','abrir-projeto']) obter(id).hidden=true;
    obter('input').placeholder='Mensagem para a Osage…';
  }

  function ativar(provedor) {
    agente.ativar(true);
    disponivel=true;
    modo.checked=false;
    for(const id of ['barra-contexto','anexar','abrir-projeto']) obter(id).hidden=false;
    obter('input').placeholder='Converse com a Osage ou peça ajuda com um projeto…';
    obter('nota-projeto').textContent='';
    obter('memoria').textContent=provedor==='super'?'Memória · chat principal':'Memória · 0 de 10 trocas';
    uso(null);
    atualizar();
    if(provedor.startsWith('or') && provedor!=='or-free') {
      osage.api.metadados_provedor().then(atualizar).catch(()=>{});
    }
  }

  function estado(valor) {
    estadoAtual=valor;
    obter('agente').disabled=valor==='busy';
    if(valor==='busy' && painelProjeto.open)painelProjeto.close();
    if(valor!=='busy' && revisao.open) {
      pedido=null;
      revisao.close();
    }
    if(disponivel) mostrarAcesso();
  }

  function revisar(dados) {
    if(!dados?.id || typeof dados.previa!=='string')return;
    if(pedido || estadoAtual!=='busy'){
      osage.api.decidir(dados.id,false).catch(()=>{});
      return;
    }
    pedido=dados.id;
    const edicao=['escrever','editar'].includes(dados.nome);
    const externo=dados.nome.startsWith('mcp_');
    const aplicativo=dados.nome==='abrir_aplicativo';
    obter('titulo-revisao').textContent=aplicativo?'Abrir aplicativo?':edicao?'Aplicar alteração?':externo?'Executar ferramenta MCP?':'Compartilhar com o modelo?';
    obter('aviso-revisao').textContent=aplicativo?'Confira o aplicativo antes de permitir a abertura.':edicao?'Revise a diferença antes de gravar na pasta escolhida.':
      externo?'O servidor executará a ação com os argumentos abaixo e enviará o resultado ao modelo.':
      'A Osage vai incluir estes dados na próxima requisição ao modelo.';
    const previa=obter('previa');
    previa.replaceChildren();
    const visivel=dados.previa.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u061c\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g,
      c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
    if(edicao && dados.previa.length<50000) {
      for(const linha of visivel.split('\n')) {
        const trecho=document.createElement('span');
        trecho.textContent=linha+'\n';
        if(linha.startsWith('+')) trecho.className='adicao';
        if(linha.startsWith('-')) trecho.className='remocao';
        previa.append(trecho);
      }
    } else previa.textContent=visivel;
    revisao.showModal();
    previa.scrollTop=0;
    obter('recusar').focus();
  }
  async function decidir(permitir) {
    if(!pedido) return;
    const id=pedido;
    pedido=null;
    revisao.close();
    try {
      const resultado=await osage.api.decidir(id,permitir);
      if(!['Concluído','Recusado'].includes(resultado)) aviso(resultado);
    } catch {aviso('O pedido foi interrompido.');}
  }
  obter('parar-tarefa').onclick=async()=>{
    pedido=null;
    revisao.close();
    await osage.api.parar();
  };
  obter('permitir').onclick=()=>decidir(true);
  obter('recusar').onclick=()=>decidir(false);
  revisao.oncancel=e=>{e.preventDefault();decidir(false);};

  function codigo(paragrafo) {
    const texto=paragrafo.textContent;
    const cerca=String.fromCharCode(96).repeat(3);
    const re=new RegExp(cerca+'([\\w.+#-]*)[^\\n]*\\n([\\s\\S]*?)'+cerca,'g');
    const acoes=document.createElement('div');
    acoes.className='acoes-codigo';
    const conteudo=document.createDocumentFragment();
    let i=0, inicio=0;
    for(const bloco of texto.matchAll(re)) {
      conteudo.append(texto.slice(inicio,bloco.index));
      const codigo=document.createElement('code');
      codigo.textContent=bloco[2];
      conteudo.append(codigo);
      inicio=bloco.index+bloco[0].length;
      const linguagem=bloco[1].toLowerCase();
      const extensao=({python:'py',javascript:'js',typescript:'ts',powershell:'ps1',bash:'sh',markdown:'md',rust:'rs'})[linguagem] || linguagem;
      const copiar=document.createElement('button'),salvar=document.createElement('button');
      copiar.textContent='Copiar bloco '+(++i);
      salvar.textContent='Salvar '+(linguagem || 'código')+'…';
      copiar.onclick=async()=>{
        try {await navigator.clipboard.writeText(bloco[2]);copiar.textContent='Copiado';}
        catch {aviso('Selecione o código para copiar.');}
      };
      salvar.onclick=async()=>{
        try {if(await osage.api.salvar_codigo(bloco[2],extensao)) salvar.textContent='Salvo';}
        catch {aviso('Falha ao salvar o código.');}
      };
      acoes.append(copiar,salvar);
    }
    if(i) {
      conteudo.append(texto.slice(inicio));
      paragrafo.replaceChildren(conteudo);
      paragrafo.after(acoes);
    }
  }

  return {ativar,desativar,atualizar,ativo,bloqueado,uso,revisar,estado,codigo};
})();
