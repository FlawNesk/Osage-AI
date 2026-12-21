/* Galeria pública. Só o backend consulta o cofre e envia as mensagens. */
const galeria=(()=>{
  const modal=document.createElement('dialog');
  modal.id='galeria';modal.setAttribute('aria-labelledby','titulo-modelos');
  modal.innerHTML=`
    <div class="gal-topo">
      <div><small>OpenRouter</small><h2 id="titulo-modelos">Modelos gratuitos</h2></div>
      <button id="gal-fechar" aria-label="Fechar catálogo">×</button>
    </div>
    <div class="gal-busca">
      <input type="search" id="gal-buscar" placeholder="Buscar por modelo ou provedor" aria-label="Buscar modelo" autofocus>
      <button id="gal-atualizar" title="Atualizar catálogo" aria-label="Atualizar catálogo">↻</button>
    </div>
    <div class="gal-filtros" role="group" aria-label="Mostrar modelos">
      <button data-filtro="todos" aria-pressed="true">Todos</button>
      <button data-filtro="favoritos" aria-pressed="false">★ Favoritos</button>
      <button data-filtro="visao" aria-pressed="false">Visão</button>
      <button data-filtro="ferramentas" aria-pressed="false">Projeto</button>
    </div>
    <div id="gal-estado" role="status"></div>
    <div id="gal-lista"></div>
    <div class="gal-base"><p></p><button id="gal-chave">Conexões</button></div>`;
  document.body.append(modal);
  const buscar=s=>modal.querySelector(s);
  const lista=buscar('#gal-lista'), busca=buscar('input'), status=buscar('#gal-estado');
  const noChat=!!document.getElementById('feed');
  const noLauncher=!!document.getElementById('inicio');
  let fonte='gratis';
  if(noChat||noLauncher){
    buscar('.gal-topo small').textContent='Modelos · Osage AI';
    buscar('#titulo-modelos').hidden=true;
    const abas=document.createElement('div');
    abas.className='gal-fontes';
    abas.innerHTML='<button data-fonte="nvidia">NVIDIA</button><button data-fonte="gratis">OpenRouter · Free</button>'+
      (noChat?'<button data-fonte="pago">Pagos</button>':'');
    buscar('.gal-topo>div').append(abas);
    for(const b of abas.children) b.onclick=()=>mudarFonte(b.dataset.fonte);
    const longo=elemento('button','','200k+');longo.dataset.filtro='longo';
    buscar('.gal-filtros').append(longo);
  }
  let filtro='todos', itens=[], carregando=false, escolhendo=false, chave=false, nota='';
  const normal=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const automatico={nome:'Escolha automática',id:'openrouter/free',visao:true,ferramentas:true};
  const valor=item=>item.rota || (item===automatico?'or-free':(item.pago?'orp:':'or:')+item.id);
  const atualId=()=>document.querySelector('#provedor')?.value||document.body.dataset.provedor;
  let requisicao=0, acesso=acessoModelos(null);
  function permitido(tipo){
    if(acesso.soNvidia)return tipo==='nvidia';
    if(acesso.soRouter)return tipo==='gratis'||tipo==='pago';
    return true;
  }
  const apelido={'or-super':'or:nvidia/nemotron-3.5-super-vl:free','or-ultra':'or:nvidia/nemotron-3-ultra-550b-a55b:free'};
  function nomeCurto(texto){
    if(!texto.endsWith(':free')) return texto.split('/').pop();
    const siglas=new Set(['vl','ai','it','oss','gpt','lfm','v4','moe']);
    return texto.slice(0,-5).split('/').pop().split('-').map(p=>{
      if(siglas.has(p)||/^\d+b$/.test(p)) return p.toUpperCase();
      return p.charAt(0).toUpperCase()+p.slice(1);
    }).join(' ');
  }
  const compacto={format:n=>n.toLocaleString(document.documentElement.lang,{notation:'compact',maximumFractionDigits:1})};
  function elemento(tag,classe,texto){
    const e=document.createElement(tag); e.className=classe; e.textContent=texto; return e;
  }
  function conectar(id=''){
    modal.close();
    painel.conexoes(id||(fonte==='nvidia'&&modeloNvidia(atualId())?atualId():''),fonte==='nvidia'?'nvidia':'openrouter');
  }
  async function mudarFonte(tipo){
    if(escolhendo||!permitido(tipo))return;
    fonte=tipo;busca.value='';nota='';
    modal.querySelectorAll('[data-fonte]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.fonte===tipo)));
    buscar('[data-filtro="favoritos"]').hidden=tipo!=='gratis';
    buscar('[data-filtro="longo"]').hidden=tipo==='nvidia';
    buscar('.gal-filtros').style.visibility='';
    busca.disabled=false;
    busca.placeholder=tipo==='pago'?'Buscar GPT, Claude, DeepSeek…':'Buscar por modelo ou provedor';
    filtro='todos';
    modal.querySelectorAll('[data-filtro]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filtro==='todos')));
    lista.scrollTop=0;
    await atualizar();
  }
  function confirmar(item){
    lista.replaceChildren();

    const bloco=elemento('section','gal-aviso','');
    const titulo=item.nome;
    bloco.append(elemento('small','gal-provedor','OpenRouter · cobrado por uso'),
      elemento('h3','',titulo),elemento('p','',

        'Por milhão de tokens, US$ '+item.entrada+' de entrada e US$ '+item.saida+' de saída. Tarifas do catálogo podem variar. Imagens, raciocínio e outras chamadas podem ter custo adicional.'),
      elemento('p','',
        'A cobrança inclui as próximas mensagens desta conversa e as rodadas de ferramentas. Assinaturas do ChatGPT e do Claude não cobrem o OpenRouter.'));
    const ok=elemento('button','gal-confirmar','Confirmar modelo pago');
    ok.onclick=async()=>{
      if(escolhendo) return;
      escolhendo=ok.disabled=true;
      try{
        const r=await osage.api.usar_adicional(valor(item),true);
        if(r==='Modelo selecionado para esta conversa.'){
          modal.close();document.getElementById('nota-projeto').textContent='';projeto.atualizar();
        }
        else status.textContent=r;
      }catch{status.textContent='Não foi possível conectar. Confira o acesso ao provedor.';}
      finally{escolhendo=ok.disabled=false;}
    };
    bloco.append(ok);
    {
      const voltar=elemento('button','','Voltar ao catálogo');
      voltar.onclick=desenhar;bloco.append(voltar);
    }
    status.textContent='Confirme antes de ativar';
    lista.append(bloco);lista.scrollTop=0;
  }
  async function selecionar(item){
    if(escolhendo || carregando) return;
    if(!chave) return conectar(item.pago?'':valor(item));
    if(item.pago) return confirmar(item);
    escolhendo=true;
    status.textContent='Selecionando modelo…';
    try {
      await painel.salvas();
      const erro=await painel.escolher(valor(item),item.nome);
      if(erro) status.textContent=erro;
      else modal.close();
    } catch {status.textContent='Não foi possível selecionar o modelo. Confira a conexão.';}
    finally {escolhendo=false;}
  }
  function desenhar(){

    const antes=lista.scrollTop;
    lista.replaceChildren();
    const favoritos=new Set(painel.valores.favoritos||[]);
    const termos=normal(busca.value.trim()).split(/\s+/);
    const selecionado=document.querySelector('#provedor')?.value||document.body.dataset.provedor;
    const atual=apelido[selecionado]||selecionado;
    const mostrar=itens.filter(m=>{
      if(filtro==='longo'?!(m.contexto>=200000):filtro==='favoritos'?!favoritos.has(valor(m)):filtro!=='todos'&&!m[filtro]) return false;
      const base=normal(m.nome+' '+m.id);
      return termos.every(t=>base.includes(t));
    });
    const prioridade=item=>valor(item)===atual?2:Number(favoritos.has(valor(item)));
    mostrar.sort((a,b)=>prioridade(b)-prioridade(a));
    status.textContent=carregando?'Consultando catálogo público…':nota||(
      mostrar.length ? mostrar.length+(mostrar.length===1?' opção disponível':' opções disponíveis') :
      filtro==='favoritos'?'Clique na estrela de um modelo para guardá-lo aqui.':'Nenhum modelo para este filtro.');
    for(const item of mostrar){
      const linha=elemento('div','gal-linha','');
      const b=elemento('button','gal-modelo','');
      const marca=item.rota?'NVIDIA · chave direta':item===automatico?'OpenRouter':'OpenRouter · '+item.id.split('/')[0].replace(/^~/,'');
      const nome=item.nome.replace(/^[^:]+:\s*/,'').replace(/^[^/]+\//,'');
      b.dataset.modelo=valor(item);b.title=item.id;
      b.append(elemento('small','gal-provedor',marca),elemento('strong','gal-nome',nome));
      const tags=[];
      if(item.pago) tags.push('US$ '+item.entrada+' / '+item.saida+' por 1M');
      if(item.contexto) tags.push(compacto.format(item.contexto)+' de contexto');
      if(item===automatico) tags.push('Roteamento gratuito');
      else {tags.push(item.ferramentas?'Projeto':'Chat');tags.push(item.visao?'Visão':'Só texto');}
      b.append(elemento('span','gal-info',tags.join('  ·  ')));
      if(atual===valor(item)) {
        b.setAttribute('aria-current','true');
        b.firstChild.append(elemento('span','gal-atual','Atual'));
      }
      b.onclick=()=>selecionar(item);
      linha.append(b);
      if(item!==automatico&&!item.pago&&!item.rota){
        const favorito=favoritos.has(valor(item));
        const fav=elemento('button','gal-fav',favorito?'★':'☆');
        fav.setAttribute('aria-pressed',String(favorito));
        fav.title=(favorito?'Remover dos favoritos':'Favoritar')+' · '+nome;
        fav.setAttribute('aria-label',fav.title);
        fav.onclick=()=>{
          if(favorito) favoritos.delete(valor(item));else favoritos.add(valor(item));
          painel.favoritos([...favoritos]);desenhar();
          const novo=[...lista.querySelectorAll('.gal-fav')].find(x=>x.previousElementSibling.dataset.modelo===valor(item));
          (novo||busca).focus({preventScroll:true});
        };
        linha.append(fav);
      }
      lista.append(linha);
    }
    lista.scrollTop=antes;
  }
  async function atualizar(){
    if(escolhendo)return;
    // A slow OpenRouter reply must never replace a subsequent NVIDIA selection.
    const vez=++requisicao, direta=fonte==='nvidia', pago=fonte==='pago';
    nota='';itens=[];chave=false;
    buscar('.gal-base p').textContent='';
    buscar('#gal-chave').hidden=false;
    buscar('#gal-atualizar').disabled=true;

    carregando=true;desenhar();
    let catalogo;
    try{
      catalogo=direta?nvidiaDireta:await (pago?osage.api.catalogo_pago():osage.api.catalogo_gratuito());
    }catch{catalogo=null;}
    if(vez!==requisicao)return;
    itens=direta||pago?[]:[automatico];
    if(catalogo)itens.push(...catalogo);
    else nota=pago?'Não foi possível carregar preços. Atualize o catálogo.':'Catálogo indisponível. Tente atualizar ou use o modo automático.';
    chave=direta?acesso.nvidia:acesso.openrouter;
    buscar('.gal-base p').textContent=!chave?(direta?'Cole sua chave NVIDIA.':'Cole sua chave OpenRouter para conectar.'):
      noChat?'Trocar o modelo inicia um novo contexto.':
      noLauncher?'Clique em um modelo para usar na próxima conversa.':'Escolha um modelo para abrir o chat.';
    buscar('#gal-chave').textContent=chave?'Conexões':'Conectar chave';
    carregando=false;buscar('#gal-atualizar').disabled=false;
    desenhar();
  }
  function filtrar(v){
    filtro=v;
    modal.querySelectorAll('[data-filtro]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filtro===v)));
    lista.scrollTop=0;desenhar();
  }
  modal.querySelectorAll('[data-filtro]').forEach(b=>b.onclick=()=>filtrar(b.dataset.filtro));
  busca.oninput=()=>{lista.scrollTop=0;desenhar();};
  busca.onkeydown=e=>{if(e.key==='Enter') lista.querySelector('.gal-modelo')?.click();};
  buscar('#gal-fechar').onclick=()=>modal.close();
  buscar('#gal-atualizar').onclick=()=>preparar(fonte);
  buscar('#gal-chave').onclick=()=>conectar();
  async function preparar(tipo){
    const vez=++requisicao;
    const chaves=await osage.api.situacao_chaves().catch(()=>null);
    if(vez!==requisicao)return;
    acesso=acessoModelos(chaves);
    for(const b of modal.querySelectorAll('[data-fonte]')) b.hidden=!permitido(b.dataset.fonte);
    if(!permitido(tipo))tipo=acesso.soNvidia?'nvidia':'gratis';
    mudarFonte(tipo);
    if(!modal.open) modal.showModal();
    busca.focus();
  }
  modal.addEventListener('close',()=>{requisicao++;});
  function abrir(){
    if(modal.open)return;
    const id=atualId()||'super';
    preparar(id.startsWith('orp:')?'pago':id.startsWith('or')?'gratis':'nvidia');
  }
  return {abrir,nomeCurto};
})();
