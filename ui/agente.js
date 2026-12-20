/* O modo e o esforço valem só para esta janela. Skills são invocadas explicitamente. */
const agente=(()=>{
  const $=id=>document.getElementById(id);
  const abrir=$('agente'), input=$('input');
  const painel=document.createElement('dialog');
  painel.id='painel-agente';
  painel.setAttribute('aria-labelledby','ag-titulo');
  painel.innerHTML=`
    <header><div><small>OSAGE  /  ASSISTENTE</small><h2 id="ag-titulo">Como vamos trabalhar?</h2></div>
      <button id="ag-fechar" aria-label="Fechar">×</button></header>
    <div id="ag-modos" role="group" aria-label="Modo">
      <button data-modo="plan"><i>01</i><b>Plan</b>Investigar e planejar</button>
      <button data-modo="build"><i>02</i><b>Build</b>Criar e editar</button>
      <button data-modo="ultra"><i>03</i><b>Ultra Code</b>Implementar e revisar</button>
    </div>
    <p id="ag-dica"></p>
    <label for="ag-esforco">Esforço
      <select id="ag-esforco"><option value="auto">Automático</option><option value="minimal">Mínimo</option>
        <option value="low">Baixo</option><option value="medium">Médio</option>
        <option value="high">Alto</option><option value="xhigh">Muito alto</option>
      </select>
    </label><p id="ag-suporte"></p>
    <section><div class="ag-linha"><h3>Skills</h3><button id="ag-importar">＋ Importar .md</button></div>
      <p>Guarde um SKILL.md ou outro Markdown. Revise antes de ativar. Só o comando <b>/nome</b> no início da mensagem envia as instruções ao modelo.</p>
      <div id="ag-lista"></div>
    </section><div id="ag-nota" role="status"></div>`;
  document.body.append(painel);
  const esforco=$('ag-esforco');
  let modo='build', op={}, biblioteca={}, disponivel=false, versao=0;
  const rotulos={plan:'Plan',build:'Build',ultra:'Ultra Code'};
  function pintar(){
    abrir.textContent=rotulos[modo]+(esforco.value==='auto'?'':' · '+esforco.selectedOptions[0].textContent)+' ⌄';
    abrir.dataset.modo=modo;
    painel.querySelectorAll('[data-modo]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.modo===modo)));
    $('ag-dica').textContent=modo==='plan'?'Somente leitura, listagem e sintaxe na pasta autorizada. Escrita, navegador e MCP ficam bloqueados.':
      modo==='build'?'Ative as ferramentas em Projeto para trabalhar na pasta ou no MCP. Você confirma cada ação.':
      'Até 12 rodadas de ferramentas, revisão e mais espaço para a resposta. O esforço automático sobe para alto. Pode consumir mais tokens. Cada ação requer aprovação.';
    $('ag-suporte').textContent=
      op.raciocinio?'O modelo anuncia raciocínio. Os níveis aceitos dependem do provedor.':
      'Neste modelo o esforço orienta a resposta por instrução. O catálogo não informa controle nativo.';
  }
  function botao(nome,acao){
    const b=document.createElement('button');b.textContent=nome;
    b.onclick=async()=>{
      b.disabled=true;
      try{await acao();}catch{$('ag-nota').textContent='Não consegui atualizar a biblioteca.';}
      finally{b.disabled=false;}
    };
    return b;
  }
  async function listar(){
    if(!window.osage?.api?.biblioteca) return;
    const atual=++versao;
    const dados=await osage.api.biblioteca();
    if(atual!==versao)return;
    biblioteca=dados;
    const lista=$('ag-lista');lista.replaceChildren();
    for(const [nome,item] of Object.entries(biblioteca)){
      const caixa=document.createElement('article'), topo=document.createElement('div');
      topo.className='ag-linha';
      const codigo=document.createElement('b');codigo.dataset.raw='';codigo.textContent='/'+nome;
      const conteudo=document.createElement('pre');conteudo.textContent=item.texto;conteudo.hidden=true;
      const alterar=async acao=>{await osage.api.alterar_skill(nome,acao);await listar();};
      const ligar=botao(item.ativa?'Ativa':'Ativar',()=>alterar(item.ativa?'desativar':'ativar'));
      ligar.setAttribute('aria-pressed',String(item.ativa));
      const usar=botao('Usar',()=>{
        input.value='/'+nome+' '+input.value.replace(/^\/[a-z0-9-]+\s+/,'');
        painel.close();input.dispatchEvent(new Event('input'));input.focus();
      });
      usar.disabled=!item.ativa;
      const excluir=botao('Remover',async()=>{
        if(excluir.dataset.confirma) await alterar('remover');
        else{excluir.dataset.confirma='sim';excluir.textContent='Confirmar remoção';}
      });
      topo.append(codigo,botao('Ler',()=>conteudo.hidden=!conteudo.hidden),ligar,usar,excluir);
      caixa.append(topo,conteudo);lista.append(caixa);
    }
    if(!lista.childElementCount) lista.textContent='Nenhuma skill importada.';
  }
  abrir.onclick=()=>{
    pintar();painel.showModal();$('ag-nota').textContent='';
    listar().catch(()=>$('ag-nota').textContent='Falha ao ler a biblioteca local.');
  };
  $('ag-importar').onclick=async()=>{
    $('ag-importar').disabled=true;
    try{
      const r=await osage.api.importar_skill();
      if(r) $('ag-nota').textContent=r.erro||'/'+r.nome+' foi importada e está desativada.';
      await listar();
    }catch{$('ag-nota').textContent='Não foi possível importar. Escolha um Markdown válido.';}
    finally{$('ag-importar').disabled=false;}
  };
  $('ag-fechar').onclick=()=>painel.close();
  painel.querySelectorAll('[data-modo]').forEach(b=>b.onclick=()=>{modo=b.dataset.modo;pintar();});
  esforco.onchange=pintar;
  function ativar(v){
    disponivel=v;abrir.hidden=!v;op={};pintar();
    if(v) listar().catch(()=>{});
    else {versao++;biblioteca={};if(painel.open)painel.close();}
  }
  function atualizar(d){
    op=d;pintar();
    if(d.confirmar_pago) $('nota-projeto').textContent='Conversa paga. Confirme o modelo em Modelos → Pagos antes de enviar.';
  }
  function validar(texto){
    if(!disponivel) return true;
    const nome=texto.trim().split(/\s+/)[0];
    if(op.confirmar_pago){galeria.abrir();return false;}
    if(nome.startsWith('/')&&biblioteca[nome.slice(1)]?.ativa===false){
      $('nota-projeto').textContent='Ative '+nome+' no menu de modo antes de usar.';return false;
    }
    return true;
  }
  return {ativar,atualizar,validar,opcoes:()=>({modo,esforco:modo==='ultra'&&esforco.value==='auto'?'high':esforco.value})};
})();
