/* Main-window integration. All chat text, including streamed replies, stays plain text. */
const alive=(()=>{
  const shared=import('./pet-shared.js');
  const button=document.getElementById('abrir-alive');
  const dlg=document.createElement('dialog');
  dlg.id='alive';
  dlg.dataset.raw='';
  dlg.setAttribute('aria-labelledby','al-nome');
  dlg.innerHTML=`
    <section class="al-lado">
      <div class="al-cena" aria-hidden="true">
        <svg viewBox="0 0 260 134" width="100%" height="100%" preserveAspectRatio="xMidYMax slice">
          <circle cx="203" cy="41" r="21" fill="#d3e9ee" opacity=".91"/>
          <path fill="#27415a" d="M0 83h22V68h26v14h20V61h18v25h55V73h18v8h33V69h20v17h48v48H0z"/>
          <path fill="#192e42" d="M0 77h14v20h26V82h25v16h46V88h22v12h54V84h16v17h17V76h22v21h18v37H0z"/>
          <path stroke="#f5cc94" opacity=".85" stroke-width="3" d="M46 89h4m5 0h4m-13 6h4m148-4h-4m31-6h5m3 0h5m-13 7h5"/>
          <path fill="none" stroke="#0f2133" stroke-width="1.3" d="M-16 19Q56 48 117 20T286 4M0 23Q56 59 117 20M37 0v134M26 25h22M29 13h16"/>
          <path fill="#0f1e2d" d="M0 108h260v26H0z"/>
          <path stroke="#acc8db" opacity=".68" d="M0 108.5h260M0 113h260"/>
          <path stroke="#eff7ff" stroke-width="2" d="M88 15h2m75 35h2m-105 0h2m167-26h2"/>
        </svg><img src="osage.png" alt="">
      </div>
      <div class="al-controles">
        <div class="al-nome"><h2 id="al-nome">Osage</h2><small id="al-luz"></small></div>
        <p id="al-descricao"></p>
        <div class="al-acoes">
          <button id="al-ligar" class="al-principal" data-t="start"></button>
          <button id="al-pausa" hidden></button>
          <button id="al-sair" data-t="exit" hidden></button>
        </div>
        <label><span data-t="roam"></span><input id="al-andar" type="checkbox"></label>
        <label><span data-t="gravity"></span><input id="al-gravity" type="checkbox"></label>
        <label><span data-t="size"></span><input id="al-size" type="range" min="80" max="148" step="4"></label>
        <button id="al-monitor" data-t="display" hidden></button>
        <div id="al-gestos" class="al-acoes al-gestos" hidden>
          <button id="al-pular" data-t="jump"></button>
          <button id="al-giro" data-t="spin"></button>
        </div>
      </div>
    </section>
    <section class="al-direita">
      <div class="al-nav">
        <button id="al-papo" data-t="talk" aria-pressed="true"></button>
        <button id="al-jeito" data-t="settings" aria-pressed="false"></button>
        <button id="al-fechar">×</button>
      </div>
      <div id="al-aviso" role="status" hidden></div>
      <div id="al-conversa">
        <small data-t="session"></small>
        <div id="al-mural" role="log"></div>
        <div class="al-compor">
          <textarea id="al-texto" maxlength="1800" rows="2"></textarea>
          <button id="al-enviar" class="al-principal">↑</button>
        </div>
      </div>
      <div id="al-habitos" hidden>
        <label><span data-t="ai"></span><input id="al-ai" type="checkbox"></label>
        <small data-t="private"></small>
        <section id="al-grants">
          <h3 data-t="grants"></h3>
          <label><span data-t="perch"></span><input id="al-perch" type="checkbox"></label>
          <label><span data-t="nudge"></span><input id="al-nudge" type="checkbox"></label>
          <button id="al-push" data-t="push"></button>
          <label><span data-t="vision"></span><input id="al-vision" type="checkbox"></label>
          <div class="al-acoes"><button id="al-look" data-t="look"></button><button id="al-sketch" data-t="sketchScreen"></button></div>
        </section>
        <section id="al-free">
          <input type="text" id="al-subject" maxlength="950" autocomplete="off">
          <div class="al-acoes"><button id="al-imagine" data-t="imagine"></button><button id="al-edit" data-t="change"></button></div>
        </section>
        <h3 data-t="notebook"></h3>
        <div id="al-paper"><svg viewBox="0 0 200 138" id="al-art" aria-hidden="true"></svg></div>
        <div class="al-acoes">
          <select id="al-theme"></select><button id="al-desenhar" data-t="draw"></button>
        </div>
        <label><span data-t="frequency"></span>
          <select id="al-ritmo">
            <option value="quieta" data-t="quieta"></option>
            <option value="curiosa" data-t="curiosa"></option>
            <option value="travessa" data-t="travessa"></option>
          </select>
        </label>
        <label id="al-auto"><span data-t="sketch"></span><input id="al-rabiscos" type="checkbox"></label>
        <label><span data-t="mirror"></span><input id="al-mirror" type="checkbox"></label>
        <button id="al-puxar" data-t="say"></button>

        <small id="al-stage" data-t="stage" hidden></small>
      </div>
    </section>`;
  document.body.append(dlg);
  button.querySelector('img').src='osage.png';
  const el=k=>dlg.querySelector('#al-'+k);
  const lang=()=>document.documentElement.lang||'en';
  const turns=document.getElementById('turns');
  const keys={ai:'ai',perch:'perch',andar:'andar',gravity:'gravity',size:'size',mirror:'mirror',rabiscos:'rabiscar',ritmo:'ritmo'};
  let state={},local,companionError,loaded=false,sending=false,turning,renderFrame;
  const field=el('texto'), mural=el('mural');

  function mostrar(data){
    if(!data?.config || data.versao<state.versao)return;
    state=data;
    if(!local)return;
    const active=state.ativo;
    el('grants').hidden=!state.windows;
    for(const k of ['vision','nudge']){
      el(k).disabled=!active||state.pausa||(k==='nudge'&&!state.config.perch);
      el(k).checked=!!state[k];
    }
    el('push').disabled=!state.nudge||state.pausa;
    for(const k of ['look','sketch'])el(k).disabled=!state.vision||state.pausa||sending;
    for(const k of ['imagine','edit'])el(k).disabled=state.pausa||sending;
    el('subject').placeholder=el('subject').ariaLabel=local('subject');
    const status=local(!active?'off':state.pausa?'paused':'on');
    button.dataset.on=dlg.dataset.on=active&&!state.pausa?'sim':'nao';
    button.querySelector('small').textContent=active?status:local('desktop');
    button.title=local('desktop');
    el('luz').textContent=status;
    el('descricao').textContent=local(active?'tip':'intro');
    el('ligar').hidden=active;
    el('sair').hidden=el('pausa').hidden=el('gestos').hidden=!active;
    el('pausa').textContent=local(state.pausa?'resume':'pause');
    el('pular').hidden=!!state.pausa;
    el('monitor').hidden=!active||!state.multiple||state.stage;
    el('stage').hidden=!state.stage;
    el('auto').hidden=state.config.ritmo==='quieta';
    for(const [id,key] of Object.entries(keys)){
      const control=el(id);
      control[control.type==='checkbox'?'checked':'value']=state.config[key];
    }
    if(!active)el('puxar').hidden=true;
    else el('puxar').hidden=false;
    updateSend();
  }
  async function translate(){
    const {t,themes,companionError:describeError}=await shared;
    companionError=(reason)=>describeError(lang(),reason);
    local=k=>t(lang(),k);
    const selected=el('theme').value||'surprise';
    el('theme').replaceChildren(...['surprise',...themes.filter(k=>k!=='surprise')].map(k=>new Option(local(k),k)));
    el('theme').value=selected;
    for(const node of dlg.querySelectorAll('[data-t]'))node.textContent=local(node.dataset.t);
    for(const [id,key] of Object.entries({fechar:'close',enviar:'send',theme:'notebook',texto:'prompt'})){
      el(id).setAttribute('aria-label',local(key));
      el(id).title=local(key);
    }
    field.placeholder=local('prompt');
    mostrar(state);
    if(loaded)await action('estado');
  }

  function alertUser(key){
    el('aviso').textContent=local(key);
    el('aviso').hidden=false;
  }
  async function action(name,data={}){
    el('aviso').hidden=true;
    try{
      const result=await window.osage.api.acionar_alive(name,{...data,lang:lang()});
      mostrar(result);
      return result;
    }catch(e){
      mostrar(state);
      report(e);
    }
  }
  function updateSend(){
    el('enviar').disabled=sending || document.body.dataset.state==='busy' || !field.value.trim();
  }

  // Follow just the latest turns in the existing session while this panel is open.
  function render(){
    renderFrame=0;
    if(!dlg.open)return;
    const follow=mural.scrollHeight-mural.scrollTop-mural.clientHeight<45;
    const rows=Array.from(turns.children).slice(-12);
    const nodes=rows.map(row=>{
      const node=document.createElement('p');
      node.className=row.classList.contains('user')?'al-user':'al-assistant';
      node.textContent=row.querySelector('p')?.textContent||'';
      return node;
    });
    if(!nodes.length){
      const intro=document.createElement('div');
      intro.className='al-vazio';
      intro.textContent=local('hello');
      nodes.push(intro);
    }
    mural.replaceChildren(...nodes);
    if(follow)mural.scrollTop=mural.scrollHeight;
    updateSend();
  }
  const watcher=new MutationObserver(()=>{
    if(!renderFrame)renderFrame=requestAnimationFrame(render);
  });

  async function preview(){
    const {sketch}=await import('./pet-sketch.js');
    const key=el('theme').value;
    sketch(el('art'),key==='surprise'?'cat':key,matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function tab(talk){
    el('habitos').hidden=talk;
    el('conversa').hidden=!talk;
    el('papo').setAttribute('aria-pressed',talk);
    el('jeito').setAttribute('aria-pressed',!talk);
    if(talk)mural.scrollTop=mural.scrollHeight;
    else preview();
  }
  async function abrir(fala=false){
    if(!local)await translate();
    if(!dlg.open)dlg.showModal();
    watcher.observe(turns,{subtree:true,childList:true,characterData:true});
    watcher.observe(document.body,{attributes:true,attributeFilter:['data-state']});
    await action('estado');
    render();
    tab(fala||el('habitos').hidden);
    if(fala)field.focus();
  }
  dlg.onclose=()=>{watcher.disconnect();mural.replaceChildren();el('art').replaceChildren();};
  button.onclick=()=>abrir();
  el('fechar').onclick=()=>dlg.close();
  el('papo').onclick=()=>tab(true);
  el('jeito').onclick=()=>tab(false);
  el('theme').onchange=preview;
  for(const [id,name] of Object.entries({ligar:'ligar',pausa:'pausa',sair:'sair',pular:'visitar',monitor:'monitor',puxar:'puxar'})){
    el(id).onclick=()=>action(name);
  }
  el('giro').onclick=()=>{
    const image=dlg.querySelector('.al-cena img');
    clearTimeout(turning);
    image.src='osage.gif';
    turning=setTimeout(()=>image.src='osage.png',1650);
    action('demonstrar');
  };
  el('desenhar').onclick=async()=>{
    if(!state.ativo && !(await action('ligar'))?.ativo)return;
    await action('rabiscar',{theme:el('theme').value});
    preview();
  };
  for(const [id,key] of Object.entries(keys)){
    const control=el(id);
    control.onchange=()=>action('ajustar',{key,value:control.type==='checkbox'?control.checked:
      control.type==='range'?Number(control.value):control.value});
  }
  const report=e=>{
    if(!companionError)return;
    el('aviso').textContent=companionError(e);
    el('aviso').hidden=false;
  };
  async function perguntaVisual(text){
    if(!state.ativo)return false;
    el('aviso').hidden=true;
    try{
      return (await window.osage.api.acionar_alive('visual',{texto:text,lang:lang()}))?'aceito':false;
    }catch(e){report(e);if(!dlg.open){await abrir(true);report(e);}return 'pendente';}
  }
  el('push').onclick=()=>action('push');
  for(const key of ['nudge','vision']){
    el(key).onchange=()=>action(key,{enabled:el(key).checked});
  }
  for(const [id,cmd] of Object.entries({imagine:'draw',edit:'edit',look:'look',sketch:'sketch'})){
    el(id).onclick=async()=>{
      if(!state.ativo&&!(await action('ligar'))?.ativo)return;
      const input=el('subject');
      if(sending)return;
      sending=true;
      mostrar(state);
      const original=input.value;
      try{
        const done=await perguntaVisual('/'+cmd+' '+original.trim());
        if(done==='aceito' && original===input.value)input.value='';
      }finally{sending=false;mostrar(state);}
    };
  }
  async function send(){
    if(el('enviar').disabled)return;
    const original=field.value;
    sending=true;
    updateSend();
    try{
      const accepted=await action('responder',{texto:original.trim()});
      if(accepted && original===field.value)field.value='';
      if(!accepted&&el('aviso').hidden)alertUser('failed');
    }finally{
      sending=false;
      mostrar(state);
      field.focus();
    }
  }
  field.oninput=updateSend;
  field.onkeydown=e=>{
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send();}
  };
  el('enviar').onclick=send;
  document.addEventListener('osage-language',translate);
  const ready=()=>{loaded=true;translate();};
  if(window.osage?.api)ready();
  else window.addEventListener('osageready',ready,{once:true});
  return {abrir,mostrar,perguntaVisual};
})();
