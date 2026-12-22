const el=id=>document.getElementById(id), feed=el('feed'), input=el('input');
const labels={loading:'Conectando…',ready:'Conectado',busy:'Respondendo…',offline:'Offline',stopped:'Sessão parada',error:'Falha na sessão'};
let state='loading', partial=null, sending=false, stateRevision=0;
let introEncerrada = false;
let respostaRecebida = false;
let fimDoSom;
async function mostrarIdentidade({arte}) {
  await painel.pronta;
  if (introEncerrada || painel.valores.abertura === 'direta') return;
  if (!arte?.trim() || el('empty').hidden) return;
  const linhas = arte.trimEnd().split(/\r?\n/);
  const colunas = Math.max(...linhas.map(linha => linha.length));
  const art = el('art');
  await retrato3d.preparar();
  if(introEncerrada || el('empty').hidden) return;
  const animar=painel.valores.efeitos !== false && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const duracao = animar && painel.valores.abertura === 'completa'
    ? await osage.api.tocar_intro(linhas.length).catch(() => 0) : 0;
  if (introEncerrada || el('empty').hidden) return;
  art.textContent = linhas.join('\n');
  art.parentElement.hidden = false;
  const fonte = getComputedStyle(art).fontFamily;
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = '600 100px ' + fonte;
  const largura = ctx.measureText('M').width / 100;
  art.style.fontSize = 'min(' + 100/(colunas*largura) + 'cqw,' + 100/linhas.length + 'cqh)';
  if (animar) {
    const tempo = duracao || linhas.length * 42;
    art.parentElement.style.setProperty('--lines', linhas.length);
    art.parentElement.style.setProperty('--duration', tempo + 'ms');
    art.addEventListener('animationend', terminarIntro, {once:true});
    art.addEventListener('animationcancel', terminarIntro, {once:true});
    art.classList.add('reveal');
    el('skip').hidden = false;
    fimDoSom = setTimeout(terminarIntro, tempo + 100);
  }
}
function terminarIntro() {
  if (introEncerrada) return;
  introEncerrada = true;
  clearTimeout(fimDoSom);
  window.osage?.api?.parar_intro().catch(() => {});
  el('art').classList.remove('reveal');
  if(document.activeElement === el('skip')) input.focus();
  el('skip').hidden = true;
}
el('skip').onclick = terminarIntro;
document.addEventListener('keydown', event => {
  if(event.key === 'Escape' && !document.querySelector('dialog[open]') && !el('empty').hidden) terminarIntro();
});

function availability(){
  el('send').disabled=state!=='ready'||sending||projeto.bloqueado()||(!input.value.trim()&&el('anexos').hidden);
}
document.addEventListener('osage-attachments',availability);
function message(user,text){
  terminarIntro();
  el('empty').hidden=true;
  const row=document.createElement('article'), author=document.createElement('strong'), paragraph=document.createElement('p');
  row.className='msg '+(user?'user':'assistant');author.textContent=user?'Você':'Osage';
  const copiar=document.createElement('button');
  copiar.className='copiar';copiar.textContent='Copiar';
  copiar.onclick=async()=>{
    try {await navigator.clipboard.writeText(paragraph.textContent);copiar.textContent='Copiado';}
    catch {const r=document.createRange();r.selectNodeContents(paragraph);getSelection().removeAllRanges();getSelection().addRange(r);copiar.textContent='Use Ctrl + C';}
    setTimeout(()=>copiar.textContent='Copiar',1600);
  };
  paragraph.textContent=text;row.append(author,paragraph,copiar);el('turns').append(row);return paragraph
}
function trocarConversa(dados) {
  terminarIntro();
  fecharBusca();
  atividade.limpar();
  partial=null;respostaRecebida=false;
  el('turns').replaceChildren();
  el('empty').hidden=!!dados.mensagens.length;
  sessoes.restaurar(dados);
  render([{kind:'provedor',text:dados.provedor}]);
  for(const item of dados.mensagens) {
    const p=message(item.role==='user',item.content);
    if(item.role==='assistant') projeto.codigo(p);
  }
  resize();
  feed.scrollTop=feed.scrollHeight;
}
function render(events){
  const follow=feed.scrollHeight-feed.scrollTop-feed.clientHeight<36;
  for(const {kind,text} of events){
    if(kind==='nv_wait'){boasVindas.espera(text);continue;}
    if(kind==='nv_timeout'){boasVindas.timeout(text);continue;}
    if(kind==='user'||kind==='reply'||kind==='troca'||kind==='provedor'||kind==='delta'||(kind==='preview'&&text))boasVindas.limpar();
    if(['delta','reply'].includes(kind)) respostaRecebida=true;
    if(kind==='draft'){
      if(!input.value.trim()){input.value=text;resize();}
      continue;
    }
    if(kind==='alive'){alive.mostrar(text);continue;}
    if(kind==='abrir_alive'){alive.abrir(true);continue;}


    if(kind==='sessoes'){sessoes.desenhar(text);continue;}
    if(kind==='troca'){trocarConversa(text);continue;}
    if(kind==='uso'){projeto.uso(text);continue;}
    if(kind==='memoria'){el('memoria').textContent='Memória · '+text+(document.body.dataset.provedor==='super'?' trocas':' de 10 trocas');continue;}
    if(kind==='revisar'){projeto.revisar(text);continue;}
    if(kind==='provedor'){
      document.body.dataset.provedor=text;
      if(text==='demo'){
        labels.ready='Prévia local.'; el('status').title=labels.ready;
        projeto.desativar(); continue;
      }

      projeto.ativar(text);
      const nv=modeloNvidia(text);
      el('status').title=nv?nv.id:'OpenRouter · '+text;
      labels.ready=({'or-free':'OpenRouter Free','or-super':'Super · OpenRouter','or-ultra':'Ultra · OpenRouter',super:'Nemotron Super',ultra:'Nemotron Ultra'})[text] || galeria.nomeCurto(text.slice(3));

      if(text.startsWith('orp:')) labels.ready='Pago · '+galeria.nomeCurto(text.slice(4));
      if(nv) labels.ready=nv.nome+' · NVIDIA';
      labels.ready+=' · pronto';
      if(state==='ready') el('status').textContent=labels.ready;
      continue;
    }

    if(kind==='state'){
      stateRevision++;
      if(state==='busy' && text==='ready' && respostaRecebida && painel.valores.reacao) {
        const pet=document.querySelector('.pet');
        pet.classList.remove('reagindo');
        void pet.offsetWidth;
        pet.classList.add('reagindo');
      }
      if(text!=='busy') respostaRecebida=false;
      painel.estado(text);
      projeto.estado(text);
      if(partial && text!=='busy') projeto.codigo(partial);
      state=text;document.body.dataset.state=text;el('stop').hidden=text!=='busy';el('status').textContent=labels[text];el('retry').hidden=!['error','offline','stopped'].includes(text);
      if(text!=='busy'){partial=null;boasVindas.limpar(true);if(!el('anexos').hidden)projeto.atualizar();}
      if(text==='ready')boasVindas.chat();
      atividade.estado(text,labels[text]);availability()
    }else if(kind==='log')atividade.registrar('info','Assistente',text);
    else if(kind==='diag')atividade.registrar(text.nivel,text.etapa,text.mensagem,text.hora);
    else if(kind==='delta'){partial??=message(false,'');partial.append(document.createTextNode(text))}
    else if(kind==='preview'||(kind==='reply'&&partial)){
      if(!partial&&text)partial=message(false,'');
      if(partial)partial.textContent=text;
    }
    else if(kind==='user'||kind==='reply'){
      const p=message(kind==='user',text);
      if(kind==='reply') projeto.codigo(p);
    }
  }
  if(events.length && follow)feed.scrollTop=feed.scrollHeight
}

async function send(){
  if(el('send').disabled)return;
  const value=input.value;
  const prompt=value.trim()?value:osageLocale.t('Descreva os anexos.');
  sending=true;availability();
  try{
    if(!agente.validar(value))return;
    if(!fontesChat.id && !projeto.ativo() && el('anexos').hidden){
      const visual=await alive.perguntaVisual(value);
      if(visual){
        if(visual==='aceito' && input.value===value){input.value='';resize();}
        return;
      }
    }
    const revision=stateRevision;
    const fontes=fontesChat.id;
    if(await osage.api.enviar(prompt,projeto.ativo(),{...agente.opcoes(),fontes,retryDraft:!el('anexos').hidden})){
      if(fontes===fontesChat.id)fontesChat.limpar();
      if(input.value===value)input.value='';
      if(revision===stateRevision)state='busy';
      resize();projeto.atualizar();
    }
  }
  finally{sending=false;availability();input.focus()}
}
function resize(){input.style.height='auto';input.style.height=Math.min(input.scrollHeight,130)+'px';availability()}
input.oninput=resize;
input.onkeydown=e=>{
  if(e.key!=='Enter'||e.shiftKey||e.isComposing||e.altKey) return;
  if(painel.valores.envio==='ctrl'&&!e.ctrlKey) return;
  e.preventDefault();send();
};
const busca=el('busca-chat'), termo=busca.querySelector('input');
let indice=-1;
function buscarMensagem(passo=0) {
  const consulta=termo.value.trim().toLocaleLowerCase();
  const linhas=[...document.querySelectorAll('.msg')];
  const resultados=consulta ? linhas.filter(r=>r.querySelector('p').textContent.toLocaleLowerCase().includes(consulta)) : [];
  for(const r of linhas) r.classList.remove('encontrada');
  if(resultados.length){
    indice=(Math.max(0,indice)+passo+resultados.length)%resultados.length;
    const alvo=resultados[indice];alvo.classList.add('encontrada');alvo.scrollIntoView({block:'center'});
  }
  busca.querySelector('output').textContent=!consulta?'':resultados.length?(indice+1)+' / '+resultados.length:'Sem resultados';
}
function abrirBusca(){busca.hidden=false;termo.focus();termo.select();}
function fecharBusca(){busca.hidden=true;termo.value='';buscarMensagem();input.focus();}
el('buscar').onclick=abrirBusca;
termo.oninput=()=>{indice=0;buscarMensagem();};
const navegacao=busca.querySelectorAll('button');
navegacao[0].onclick=()=>buscarMensagem(-1);
navegacao[1].onclick=()=>buscarMensagem(1);
navegacao[2].onclick=fecharBusca;
termo.onkeydown=e=>{
  if(e.key==='Escape'){e.stopPropagation();fecharBusca();}
  if(e.key==='Enter'){e.preventDefault();buscarMensagem(e.shiftKey?-1:1);}
};
document.addEventListener('keydown', e=>{
  if(e.ctrlKey && e.key.toLowerCase()==='f' && !document.querySelector('dialog[open]')){e.preventDefault();abrirBusca();}
});
feed.addEventListener('scroll',()=>el('ir-ao-fim').hidden=feed.scrollHeight-feed.scrollTop-feed.clientHeight<48);
el('ir-ao-fim').onclick=()=>{feed.scrollTop=feed.scrollHeight;input.focus();};
el('stop').onclick=()=>osage.api.parar();el('send').onclick=send;el('retry').onclick=()=>osage.api.conectar();
window.addEventListener('osageready',async()=>{
  await painel.pronta;
  if(painel.valores.guide_chat)osage.api.identidade().then(mostrarIdentidade).catch(() => {});
  else boasVindas.depois(()=>osage.api.identidade().then(mostrarIdentidade).catch(()=>{}));
  await sessoes.iniciar();
  await osage.api.conectar();input.focus();
  window.dispatchEvent(new Event('osage-layout-ready'));
  async function poll(){try{render(await osage.api.eventos());setTimeout(poll,state==="busy"?55:275)}catch{render([{kind:'state',text:'offline'}]);setTimeout(poll,1500)}}
  poll()
});