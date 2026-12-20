/* Apenas eventos técnicos estruturados entram no histórico copiável. */
const atividade = (() => {
  const painel = document.querySelector('#atividade');
  const lista = painel.querySelector('ol');
  const abrir = document.querySelector('#abrir-atividade');
  const filtro = painel.querySelector('input');
  const registros = [];
  const relogio = new Intl.DateTimeFormat(undefined, {hour:'2-digit', minute:'2-digit', second:'2-digit'});
  const copiar = painel.querySelector('.copiar-log');
  let ultimaSituacao = '';
  let timer;
  function exibir(visivel) {
    painel.hidden = !visivel;
    abrir.setAttribute('aria-expanded', String(visivel));
    document.body.classList.toggle('atividade-aberta', visivel);
    if (visivel) { desenhar(); lista.scrollTop=lista.scrollHeight; }
  }
  function desenhar() {
    const acompanhar = lista.scrollHeight-lista.scrollTop-lista.clientHeight < 30;
    const itens = registros.filter(r=>!filtro.checked || r.nivel!=='info');
    lista.replaceChildren(...itens.map(r=>{
      const li = document.createElement('li');
      li.dataset.nivel = r.nivel;
      const cab = document.createElement('div'), tempo = document.createElement('time');
      const texto = document.createElement('p');
      tempo.textContent=relogio.format(r.data);
      cab.textContent=(r.nivel==='erro'?'Erro · ':r.nivel==='aviso'?'Aviso · ':'')+r.etapa;
      cab.append(tempo);texto.textContent=osageLocale.t(r.mensagem);li.append(cab,texto);
      return li;
    }));
    if(!itens.length) {
      const vazio=document.createElement('li');
      vazio.textContent='Nenhum evento neste filtro.';lista.append(vazio);
    }
    if(acompanhar) lista.scrollTop=lista.scrollHeight;
  }
  const turnos=document.querySelector('#turns');
  const linhas=[];
  // Shared reports carry fixed identifiers and status codes only.
  const eventos=new WeakMap();
  const etapas=new Set(['NVIDIA','OpenRouter','Modelo','Sessão','Conversa','Processo','Conexão','Inicialização','Ferramentas','MCP','Pesquisa','Anexos','Osage AI']);
  function resumo(r){
    const etapa=etapas.has(r.etapa)?osageLocale.t(r.etapa):'Osage AI';
    const nivel=['info','aviso','erro'].includes(r.nivel)?osageLocale.t(r.nivel):'info';
    const codigo=String(r.mensagem).match(/\bHTTP [1-5]\d{2}\b/)?.[0]||'';
    return [r.data.toISOString(),nivel,etapa,codigo].filter(Boolean).join(' · ');
  }
  function linhaNoChat(r) {
    let bloco=turnos.lastElementChild;
    if(!bloco?.classList.contains('console-turno')) {
      bloco=document.createElement('section');
      bloco.className='console-turno';
      bloco.setAttribute('aria-label','Console de diagnóstico');
      const botao=document.createElement('button');
      botao.textContent='Copiar log';
      botao.onclick=async()=>{
        const texto=[...bloco.querySelectorAll('pre')].map(p=>resumo(eventos.get(p))).join('\n');
        try {
          await copiarTexto(texto,bloco);
          botao.textContent='Copiado ✓';
        } catch {botao.textContent='Não foi possível copiar.';}
        setTimeout(()=>botao.textContent='Copiar log',1600);
      };
      bloco.append(botao);turnos.append(bloco);
    }
    const linha=document.createElement('pre');
    linha.textContent=relogio.format(r.data)+'  ['+osageLocale.t(r.etapa)+'] '+osageLocale.t(r.mensagem);
    eventos.set(linha,r);
    linha.dataset.nivel=r.nivel;
    bloco.append(linha);linhas.push(linha);
    if(linhas.length>320){
      const antiga=linhas.shift(), pai=antiga.parentElement;
      antiga.remove();
      if(!pai.querySelector('pre')) pai.remove();
    }
  }
  async function copiarTexto(texto, pai) {
    try {await navigator.clipboard.writeText(texto);}
    catch {
      const area=document.createElement('textarea');
      area.value=texto;pai.append(area);area.select();
      try {if(!document.execCommand('copy')) throw Error();}
      finally {area.remove();}
    }
  }
  function registrar(nivel, etapa, mensagem, hora) {
    if(nivel==='info' && ['Geração','Sessão'].includes(etapa)) return;
    registros.push({nivel, etapa, mensagem, data:hora ? new Date(hora*1000) : new Date()});
    if(registros.length>160) registros.shift();
    if(nivel!=='info') linhaNoChat(registros[registros.length-1]);
    if(!painel.hidden) desenhar();
    if(nivel==='erro') abrir.dataset.alerta='sim';
  }
  function estado(chave, nome) {
    if(ultimaSituacao===chave) return;
    ultimaSituacao=chave;
    if(chave==='loading') delete abrir.dataset.alerta;
    if(['offline','error'].includes(chave) && registros.at(-1)?.nivel!=='erro') registrar('erro','Sessão',nome);
  }
  estado('loading','Conectando…');
  abrir.onclick=()=>exibir(painel.hidden);
  painel.querySelector('.fechar-log').onclick=()=>{exibir(false);abrir.focus();};
  filtro.onchange=desenhar;
  copiar.onclick=async()=>{
    const texto='Osage AI 0.2.1 · Desktop\n'+registros.map(resumo).join('\n');
    try {
      await copiarTexto(texto,painel);
      copiar.textContent='Copiado ✓';
    } catch {copiar.textContent='Não foi possível copiar.';}
    clearTimeout(timer);timer=setTimeout(()=>copiar.textContent='Copiar tudo',1900);
  };
  function limpar(){
    registros.length=0;linhas.length=0;ultimaSituacao='';
    delete abrir.dataset.alerta;
    if(!painel.hidden) desenhar();
  }
  return {registrar,estado,limpar};
})();
