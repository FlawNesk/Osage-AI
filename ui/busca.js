const fontesChat=(()=>{
  const $=id=>document.getElementById(id);
  const dialogo=$('painel-pesquisa'), termo=$('termo-pesquisa'), chave=$('brave-chave'),
        lista=$('resultados-pesquisa'), nota=$('pesquisa-estado'), anexo=$('pesquisa-anexo'),
        acao=$('executar-pesquisa'), usar=$('usar-fontes');
  let fonte='music', dados=null, id=null, ocupado=false, versao=0;
  const cofre=document.createElement('input'), rotulo=document.createElement('label');
  cofre.type='checkbox';
  cofre.autocomplete='off';
  rotulo.append(cofre,document.createTextNode(''));
  $('brave-opcoes').append(rotulo);
  function instrucoes(){
    const lang=document.documentElement.lang;
    const labels={
      en:['Brave Search may charge for queries. The key is temporary by default.','Use the system vault. Leave the key blank to reuse it, or enter one to save it.'],
      es:['Brave Search puede cobrar por consulta. La clave es temporal por defecto.','Usar el almacén del sistema. Deja el campo vacío para usar la clave guardada o introduce una para guardarla.'],
      ja:['Brave Search では検索料金が発生する場合があります。標準ではキーを保存しません。','システムの資格情報を使用。空欄で保存済みキーを使用し、入力すると保存します。'],
      'pt-BR':['O Brave Search pode cobrar por consulta. Por padrão, a chave é temporária.','Usar o cofre do sistema. Deixe em branco para usar a chave salva ou digite uma para salvá-la.']
    };
    const [dica,opcao]=labels[lang]||labels.en;
    $('brave-opcoes').querySelector('small').textContent=dica;
    rotulo.lastChild.textContent=opcao;
  }
  instrucoes();
  document.addEventListener('osage-language',instrucoes);
  cofre.onchange=()=>{chave.required=fonte==='brave'&&!cofre.checked;};
  function limpar(){
    versao++;
    id=null;
    anexo.hidden=true;
    anexo.firstElementChild.textContent='';
    $('abrir-pesquisa').disabled=ocupado;
    termo.value='';
    redefinir();
    if(dialogo.open)dialogo.close();
  }
  function redefinir(){
    lista.replaceChildren();
    usar.hidden=true;
    dados=null;
    nota.textContent={music:'Apple Music · iTunes',wiki:'Wikipedia',brave:'Brave Search'}[fonte];
  }
  anexo.lastElementChild.onclick=limpar;
  $('abrir-pesquisa').onclick=()=>{
    if(id||ocupado)return;
    dialogo.showModal();
    termo.focus();
  };
  $('fechar-pesquisa').onclick=()=>dialogo.close();
  dialogo.onclose=()=>{versao++;chave.value='';cofre.checked=false;cofre.onchange();};
  const botoes=dialogo.querySelectorAll('[data-fonte]');
  for(const b of botoes)b.onclick=()=>{
    if(ocupado)return;
    fonte=b.dataset.fonte;
    for(const op of botoes)op.setAttribute('aria-pressed',String(op===b));
    $('brave-opcoes').hidden=fonte!=='brave';
    cofre.checked=false;cofre.onchange();
    chave.value='';
    termo.placeholder=osageLocale.t(fonte==='music'?'Artista ou música':'Termo da pesquisa');
    redefinir();
    termo.focus();
  };
  termo.oninput=redefinir;
  $('pesquisar-fontes').onsubmit=async event=>{
    event.preventDefault();
    if(ocupado||!termo.value.trim())return;
    redefinir();
    const pedido=++versao;
    ocupado=termo.disabled=acao.disabled=cofre.disabled=chave.disabled=true;
    for(const b of botoes)b.disabled=true;
    nota.textContent='Aguarde…';
    try{
      const consulta=osage.api.pesquisar(termo.value,fonte,fonte==='brave'?chave.value.trim():'',fonte==='brave'&&cofre.checked);
      chave.value='';
      const retorno=await consulta;
      if(!dialogo.open||pedido!==versao)return;
      if(retorno.erro){nota.textContent=retorno.erro;return;}
      dados=retorno;
      retorno.resultados.forEach((r,i)=>{
        const botao=document.createElement('button'), titulo=document.createElement('strong'),
              trecho=document.createElement('span'), origem=document.createElement('small');
        botao.type='button';
        titulo.textContent='['+(i+1)+']  '+r.titulo;
        trecho.textContent=r.resumo;
        origem.textContent=new URL(r.url).hostname+'  ↗';
        botao.title=r.url;
        botao.append(titulo,trecho,origem);
        botao.onclick=()=>osage.api.abrir_fonte(retorno.id,i).catch(()=>nota.textContent='Não foi possível abrir o link.');
        lista.append(botao);
      });
      nota.textContent=retorno.resultados.length+' · '+osageLocale.t('Fontes');
      usar.hidden=false;
    }catch{nota.textContent='Não foi possível consultar a fonte.';}
    finally{
      ocupado=termo.disabled=acao.disabled=cofre.disabled=chave.disabled=false;
      for(const b of botoes)b.disabled=false;
      $('abrir-pesquisa').disabled=!!id;
    }
  };
  $('anexar-fontes').onclick=()=>{
    if(!dados||ocupado||!dialogo.open)return;
    id=dados.id;
    $('abrir-pesquisa').disabled=true;
    anexo.firstElementChild.textContent=osageLocale.t('Fontes')+' ('+dados.resultados.length+') · '+dados.termo;
    anexo.hidden=false;
    dialogo.close();
    if(!$('input').value.trim())$('input').value=dados.termo;
    $('input').dispatchEvent(new Event('input'));
    $('input').focus();
  };
  return {get id(){return id;},limpar};
})();
