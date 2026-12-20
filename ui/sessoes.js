/* O seletor só trabalha com IDs locais. A pasta vem do seletor do sistema. */
const sessoes = (() => {
  const painel = document.getElementById('sessoes');
  const botao = document.getElementById('alternar-sessoes');
  const lista = document.getElementById('lista-sessoes');
  const compacto = matchMedia('(max-width: 899px)');
  const rascunhos = new Map();
  const fechados = new Set();
  const campo = document.getElementById('input');
  const aviso = document.getElementById('nota-projeto');
  const exclusao = document.getElementById('exclusao');
  const cancelar = document.getElementById('cancelar-exclusao');
  const apagar = document.getElementById('apagar-sessao');
  const erro = document.getElementById('erro-exclusao');
  const icone = document.getElementById('icone-excluir-sessao');
  let alvo = null;
  let atual = null;
  let trocando = false;

  function exibir(aberto) {
    painel.hidden=!aberto;
    document.body.classList.toggle('com-sessoes',aberto);
    botao.setAttribute('aria-expanded',String(aberto));
  }
  const cabecalho = document.querySelector('body > header');
  new ResizeObserver(()=>document.body.style.setProperty('--topo',cabecalho.offsetHeight+'px')).observe(cabecalho);
  exibir(!compacto.matches);
  compacto.addEventListener('change',()=>exibir(!compacto.matches));
  botao.onclick=()=>exibir(painel.hidden);
  document.addEventListener('pointerdown',e=>{
    if(compacto.matches && !exclusao.open && !painel.hidden && !painel.contains(e.target) && !botao.contains(e.target)) exibir(false);
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && compacto.matches && !document.querySelector('dialog[open]')) exibir(false);
  });

  function criarBotao(texto,classe,acao) {
    const b=document.createElement('button');
    b.className=classe;
    b.textContent=texto;
    b.onclick=acao;
    return b;
  }

  function confirmar(item) {
    if(trocando || exclusao.open) return;
    alvo=item.id;
    erro.textContent='';
    document.getElementById('nome-exclusao').textContent=item.titulo || 'Nova conversa';
    exclusao.showModal();
  }

  cancelar.onclick=()=>exclusao.close();
  exclusao.oncancel=e=>{if(trocando) e.preventDefault();};
  exclusao.onclose=()=>{if(!exclusao.open) alvo=null;};
  apagar.onclick=async()=>{
    if(trocando || !alvo) return;
    const id=alvo;
    trocando=true;
    apagar.disabled=cancelar.disabled=true;
    try {
      const mensagem=await osage.api.apagar_sessao(id);
      if(mensagem) {
        erro.textContent=mensagem;
        return;
      }
      rascunhos.delete(id);
      exclusao.close();
    } catch {
      erro.textContent='Não foi possível apagar a sessão. Tente novamente.';
    } finally {
      trocando=false;
      apagar.disabled=cancelar.disabled=false;
    }
  };

  function desenhar(dados) {
    atual=dados.atual;
    const grupos=new Map([['',[]]]);
    for(const item of dados.lista) {
      if(!grupos.has(item.pasta)) grupos.set(item.pasta,[]);
      grupos.get(item.pasta).push(item);
    }
    lista.replaceChildren();
    for(const [pasta,itens] of grupos) {
      const grupo=document.createElement('section');
      const linha=document.createElement('div');
      linha.className='grupo-titulo';
      const nome=pasta ? pasta.split(/[\\/]/).filter(Boolean).pop() || pasta : 'Sem pasta';
      const titulo=criarBotao(nome,'abrir-grupo',()=>{
        if(fechados.has(pasta)) fechados.delete(pasta); else fechados.add(pasta);
        entradas.hidden=fechados.has(pasta);
        titulo.setAttribute('aria-expanded',String(!entradas.hidden));
      });
      titulo.title=pasta || nome;
      const mais=criarBotao('＋','adicionar-sessao',()=>{
        fechados.delete(pasta);
        trocar(null,pasta ? itens[0].id : null);
      });
      mais.title='Nova sessão em '+nome;
      mais.setAttribute('aria-label',mais.title);
      linha.append(titulo,mais);
      const entradas=document.createElement('div');
      entradas.hidden=fechados.has(pasta);
      titulo.setAttribute('aria-expanded',String(!entradas.hidden));
      for(const item of itens) {
        const sessao=criarBotao(item.titulo || 'Nova conversa','sessao-item',()=>trocar(item.id));
        sessao.title=(item.titulo || 'Nova conversa')+' · '+item.provedor;
        sessao.dataset.id=item.id;
        if(item.id===atual) sessao.setAttribute('aria-current','page');
        const linhaSessao=document.createElement('div');
        linhaSessao.className='linha-sessao';
        if(item.titulo)sessao.dataset.raw='';
        const excluir=criarBotao('','excluir-sessao',()=>confirmar(item));
        excluir.title='Apagar sessão “'+sessao.textContent+'”';
        excluir.setAttribute('aria-label',excluir.title);
        excluir.append(icone.content.cloneNode(true));
        linhaSessao.append(sessao,excluir);
        entradas.append(linhaSessao);
      }
      grupo.append(linha,entradas);
      lista.append(grupo);
    }
  }

  async function iniciar() {
    try {desenhar(await osage.api.listar_sessoes());}
    catch {aviso.textContent='Histórico local indisponível. A conversa pode continuar nesta janela.';}
  }

  async function trocar(id=null,ambiente=null) {
    if(trocando || (id && id===atual)) return;
    if(state==='busy' || sending) {aviso.textContent='Pare a resposta antes de trocar de sessão.';return;}
    trocando=true;
    try {
      const retorno=await osage.api.trocar_sessao(id,ambiente,!!campo.value);
      if(retorno) aviso.textContent=retorno;
    } catch {aviso.textContent='Não foi possível abrir a sessão.';}
    finally {trocando=false;}
  }
  function restaurar(dados) {
    fontesChat.limpar();
    if(dados.anterior && campo.value) rascunhos.set(dados.anterior,campo.value);
    else rascunhos.delete(dados.anterior);
    desenhar(dados.sessoes);
    campo.value=rascunhos.get(atual) || '';
    aviso.textContent='';
    if(compacto.matches) exibir(false);
    lista.querySelector('[aria-current]')?.scrollIntoView({block:'nearest'});
  }
  document.getElementById('nova-sessao').onclick=()=>trocar();
  document.getElementById('novo-ambiente').onclick=()=>trocar(null,'escolher');
  return {iniciar,desenhar,restaurar};
})();
