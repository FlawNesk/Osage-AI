// Mailbox labels use the existing live locale observer in both windows.
Object.assign(window.osageWords, {
  'Use apenas um endereço HTTPS de confiança.':['Only use an HTTPS address you trust.','Usa solo una dirección HTTPS de confianza.','信頼できる HTTPS アドレスのみを使用してください。'],
  'O envio pode incluir uma mensagem privada no Discord.':['Your report may be forwarded by private message on Discord.','Tu informe puede reenviarse por mensaje privado en Discord.','内容が Discord のダイレクトメッセージで転送される場合があります。'],
  'Até 40 caracteres. Sem conta ou e-mail.':['Up to 40 characters. No account or email needed.','Hasta 40 caracteres. Sin cuenta ni correo electrónico.','40 文字以内。アカウントやメールアドレスは不要です。'],
  'Mensagem':['Message','Mensaje','メッセージ'],
  'Anexar arquivo…':['Attach file…','Adjuntar archivo…','ファイルを添付…'],
  'Prévia do anexo':['Attachment preview','Vista previa del archivo','添付ファイルのプレビュー'],
  'O arquivo inclui os metadados originais. Evite dados pessoais e senhas.':['Files keep their original metadata. Avoid personal details and passwords.','El archivo conserva sus metadatos originales. Evita datos personales y contraseñas.','元のメタデータが含まれます。個人情報やパスワードは避けてください。'],
  'Cole o convite recebido.':['Paste your invite.','Pega tu invitación.','招待コードを貼り付けてください。'],
  'Convite inválido.':['Invalid invite.','Invitación no válida.','招待コードが無効です。'],
  'Enviar mensagem':['Send message','Enviar mensaje','メッセージを送信'],
  'ZIP salvo.':['ZIP saved.','ZIP guardado.','ZIP を保存しました。'],
  'Confira o nome, a mensagem e o arquivo.':['Check your name, message and file.','Comprueba tu nombre, mensaje y archivo.','名前、メッセージ、ファイルを確認してください。'],
  'Use GIF, MP4, PNG ou JPEG de até 1 MiB.':['Use GIF, MP4, PNG or JPEG up to 1 MiB.','Usa GIF, MP4, PNG o JPEG de hasta 1 MiB.','1 MiB 以下の GIF、MP4、PNG、JPEG を使用してください。'],
  'Escreva uma mensagem ou anexe um arquivo.':['Write a message or attach a file.','Escribe un mensaje o adjunta un archivo.','メッセージを入力するか、ファイルを添付してください。'],
  'Não foi possível acessar o cofre de credenciais.':['Could not access the credential vault.','No se pudo acceder al almacén de credenciales.','資格情報ストアにアクセスできませんでした。'],
  'Resposta recebida':['Reply received','Respuesta recibida','返信あり'],
  'Ver anexo':['View attachment','Ver archivo','添付を表示'],
  'Ocultar anexo':['Hide attachment','Ocultar archivo','添付を隠す'],
  'Não foi possível exibir o anexo.':['Could not display the attachment.','No se pudo mostrar el archivo.','添付ファイルを表示できませんでした。'],
  'Caixa postal cheia. Tente mais tarde.':['Mailbox full. Try again later.','Buzón lleno. Inténtalo más tarde.','メールボックスがいっぱいです。後でもう一度お試しください。']
});
const extras = {
  html(select,check) {
    const slider=(id,label)=>'<label class="campo"><span>'+label+'</span><input type="range" min="0" max="100" data-pref="'+id+'"></label>';
    return `
    <div class="pref-pagina" data-pagina="Fundo" hidden>
      <div class="wall-sample"></div>
      <button id="pick-bg">Escolher imagem ou GIF…</button> <button id="remove-bg">Remover</button>
      <small>PNG, JPEG, WebP, GIF · 12 MiB</small>
      ${check('wall','Usar minha imagem')}
      ${select('fit','Enquadramento',[['cover','Cobrir'],['contain','Ajustar'],['fill','Esticar'],['center','Centralizar'],['tile','Mosaico']])}
      ${slider('horizontal','Horizontal')}${slider('vertical','Vertical')}${slider('dark','Escurecer')}
      <button id="reset-bg">Redefinir posição</button>
    </div>
    <div class="pref-pagina" data-pagina="Caixa postal" hidden>

      <div id="mail-fixed" hidden><span>Endereço da caixa postal</span><strong data-raw dir="ltr"></strong></div>
      <small id="destination"></small>
      <details id="mail-channel"><summary>Configurar caixa postal</summary>
        <small>Use apenas um endereço HTTPS de confiança.</small>
        <input id="mail-url" type="url" dir="ltr" aria-label="Endereço da caixa postal" placeholder="https://mail.example.org" autocomplete="off">
        <button id="mail-link">Aplicar endereço</button>
        <button id="mail-reset" data-raw>Osage AI</button><button id="mail-off">Desconectar</button>
      </details>
      <label class="campo" for="sender"><span>Nome ou apelido *</span>
        <input id="sender" autocomplete="off" dir="auto" maxlength="80" required placeholder="Como devo te chamar?" aria-describedby="sender-help"></label>
      <small id="sender-help">Até 40 caracteres. Sem conta ou e-mail.</small>
      <label class="campo"><span>Assunto</span><select id="category"><option value="bug">Erro</option><option value="idea">Ideia</option><option value="other">Outro</option></select></label>
      <textarea id="letter" aria-label="Mensagem" maxlength="2400" rows="4" placeholder="O que aconteceu? Como reproduzir?"></textarea>
      <div class="mail-actions mail-file">
        <button id="pick-pic">Anexar arquivo…</button>
        <small data-raw>GIF · MP4 · PNG · JPEG　≤ 1 MiB</small>
        <div class="mail-preview" id="mail-preview" hidden>
          <img id="attachment" alt="Prévia do anexo" tabindex="0" role="button" hidden>
          <video id="mail-video" aria-label="Prévia do anexo" controls playsinline preload="metadata" hidden></video>
          <small id="mail-size" data-raw></small>
        </div>
        <button id="detach" hidden>Remover</button>
      </div>
      <small>O arquivo inclui os metadados originais. Evite dados pessoais e senhas.</small>
      <label id="invite-field" for="invite" hidden><span>Código de convite</span>
        <input type="password" autocomplete="off" id="invite" required maxlength="400" placeholder="Cole o convite recebido.">
      </label>
      <div class="mail-actions"><button id="submit-mail" hidden>Enviar mensagem</button><button id="save-mail">Salvar ZIP…</button><button id="check-mail" hidden>Ver respostas</button></div>
      <output id="mail-state" role="status"></output><div id="letters"></div>
    </div>`;
  },
  wallpaper(dialog,val,save,warn) {
    const $=s=>dialog.querySelector(s);
    const wall=document.createElement('div'), preview=$('.wall-sample'), page=$('[data-pagina="Fundo"]');
    const pick=$('#pick-bg'), remove=$('#remove-bg'), toggle=$('[data-pref=wall]');
    wall.id='wallpaper';
    document.querySelector('.atmosfera').append(wall);
    let url='', loaded=false, reading=false, version=0, frame=0;
    const visiblePreview=()=>dialog.open&&!page.hidden&&!document.hidden;

    // Share one short URL. Slider input must never reparse the base64 IPC payload.
    function objectURL(src) {
      const header=/^data:(image\/(?:png|jpeg|webp|gif));base64,/.exec(src);
      if(!header)throw Error('Invalid wallpaper');
      const data=src.slice(header[0].length);
      let bytes;
      if(Uint8Array.fromBase64) bytes=Uint8Array.fromBase64(data);
      else {
        const binary=atob(data);
        bytes=new Uint8Array(binary.length);
        for(let i=0;i<binary.length;i++) bytes[i]=binary.charCodeAt(i);
      }
      return URL.createObjectURL(new Blob([bytes],{type:header[1]}));
    }
    function replace(src) {
      const previous=url;
      url=src?objectURL(src):'';
      loaded=true;
      if(previous)URL.revokeObjectURL(previous);
    }
    function surface(el) {
      let image='',fit='',position='',dark;
      return enabled=>{
        const next=enabled?url:'';
        if(image!==next) {
          image=next;
          el.style.backgroundImage=image?'url("'+image+'")':'none';
        }
        if(!image)return;
        if(fit!==val.fit) {
          fit=val.fit;
          el.style.backgroundSize=({center:'auto',tile:'auto',fill:'100% 100%'})[fit]||fit;
          el.style.backgroundRepeat=fit==='tile'?'repeat':'no-repeat';
        }
        const pos=fit==='center'?'50% 50%':val.horizontal+'% '+val.vertical+'%';
        if(position!==pos)el.style.backgroundPosition=position=pos;
        if(dark!==val.dark) {
          dark=val.dark;
          el.style.setProperty('--wall-dark',dark+'%');
        }
      };
    }
    const paintWall=surface(wall), paintPreview=surface(preview);
    function paint() {
      frame=0;
      const on=!!url&&val.wall;
      document.body.classList.toggle('wall-on',on);
      paintWall(on&&!document.hidden);
      paintPreview(visiblePreview());
    }
    async function sync() {
      const disabled=val.fit==='center'||val.fit==='fill';
      for(const k of ['horizontal','vertical']) $('[data-pref='+k+']').disabled=disabled;
      if(!loaded&&!reading&&!document.hidden&&(val.wall||visiblePreview())) {
        const n=version;
        reading=true;
        try {
          const src=await window.osage.api.fundo_ler();
          if(n===version)replace(src);
        } catch {
          if(n===version)warn('Imagem inválida ou muito grande.');
        } finally {reading=false;}
      }
      remove.disabled=toggle.disabled=!url;
      if(frame)cancelAnimationFrame(frame);
      paint();
    }
    const watch=new MutationObserver(sync);
    watch.observe(page,{attributes:true,attributeFilter:['hidden']});
    watch.observe(dialog,{attributes:true,attributeFilter:['open']});
    document.addEventListener('visibilitychange',sync);
    for(const k of ['horizontal','vertical','dark']) $('[data-pref='+k+']').oninput=e=>{
      val[k]=Number(e.target.value);
      if(!frame)frame=requestAnimationFrame(paint);
    };
    pick.onclick=async()=>{
      pick.disabled=true;warn('');
      try {
        const src=await window.osage.api.fundo_importar();
        if(src){version++;replace(src);save('wall',true);warn('');}
      } catch{warn('Imagem inválida ou muito grande.');}
      finally{pick.disabled=false;}
    };
    remove.onclick=async()=>{
      version++;
      await save('wall',false);
      await window.osage.api.fundo_remover();
      replace('');sync();
    };
    $('#reset-bg').onclick=()=>{save('horizontal',50);save('vertical',50);save('fit','cover');save('dark',42);};
    return sync;
  },
  bind(dialog,val,save,warn) {
    const $=s=>dialog.querySelector(s), api=()=>window.osage.api;
    const wallpaper=extras.wallpaper(dialog,val,save,warn);
    const status=s=>$('#mail-state').textContent=s;
    const mensagens={
      invite:'Convite inválido.',
      '403':'Convite inválido.',
      network:'Sem conexão com a caixa postal. Tente novamente.',
      timeout:'O envio demorou. Confira as respostas antes de reenviar.',
      local:'Não foi possível acessar o cofre de credenciais.',
      '429':'Caixa postal cheia. Tente mais tarde.',
      '400':'Confira o nome, a mensagem e o arquivo.',
      form:'Confira o nome, a mensagem e o arquivo.',
      '413':'Use GIF, MP4, PNG ou JPEG de até 1 MiB.',
      media:'Use GIF, MP4, PNG ou JPEG de até 1 MiB.',
      'Confirm mailbox':'Confira o endereço da caixa postal.'
    };
    function falha(code,reading=false){
      if(!reading && ['invite','403'].includes(code)){
        $('#invite').setAttribute('aria-invalid','true');$('#invite').focus();
      }
      const aviso=reading?'Falha ao consultar as respostas. Tente novamente.':mensagens[code]||'Caixa postal indisponível. Tente mais tarde.';
      status(osageLocale.t(aviso)+(/^\d{3}$/.test(code)?' · HTTP '+code:''));
    }
    $('#invite').oninput=()=>{$('#invite').removeAttribute('aria-invalid');status('');};
    let destino='',fixo=false;
    function canal(origin){
      destino=origin;
      $('#mail-url').value=origin;
      $('#mail-fixed').hidden=!origin;
      $('#mail-fixed strong').textContent=origin;
      $('#mail-channel').hidden=fixo;
      $('#mail-off').hidden=!origin;
      for(const id of ['#invite-field','#submit-mail','#check-mail'])$(id).hidden=!origin;
      $('#destination').textContent=origin?'O envio pode incluir uma mensagem privada no Discord.':'Caixa postal offline. Salve um ZIP para enviar manualmente.';
    }
    async function configurar(valor){
      try{
        canal(await api().correio_configurar(valor));
        $('#mail-channel').open=false;$('#invite').value='';$('#letters').replaceChildren();anterior='';status('');onMail();
      }catch{status('Confira o endereço da caixa postal.');}
    }
    $('#mail-link').onclick=()=>{
      const valor=$('#mail-url').value.trim();
      if(valor)configurar(valor);else status('Confira o endereço da caixa postal.');
    };
    $('#mail-reset').onclick=async()=>configurar(await api().correio_original());
    $('#mail-off').onclick=()=>configurar('');
    let attachment='';
    const format=(type,bytes)=>type.split('/')[1].toUpperCase()+' · '+Math.ceil(bytes/1024)+' KiB';
    function imageZoom(img){
      img.tabIndex=0;img.setAttribute('role','button');img.setAttribute('aria-pressed','false');
      img.onclick=()=>img.setAttribute('aria-pressed',String(img.classList.toggle('zoom')));
      img.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();img.click();}};
    }
    function mime(src){
      const type=/^data:(image\/(?:png|jpeg|gif)|video\/mp4);base64,/.exec(src)?.[1];
      if(!type||src.length>1398140)throw Error('media');
      return type;
    }
    function attach(src){
      const img=$('#attachment'),video=$('#mail-video');
      const type=src?mime(src):'';
      video.pause();video.removeAttribute('src');video.load();
      img.removeAttribute('src');img.classList.remove('zoom');img.setAttribute('aria-pressed','false');
      img.hidden=video.hidden=true;
      $('#mail-preview').hidden=$('#detach').hidden=!src;
      attachment=src;
      if(!src)return;
      const target=type==='video/mp4'?video:img;
      target.hidden=false;
      target.onerror=()=>{if(target.getAttribute('src')===src)status('Não foi possível exibir o anexo.');};
      target.src=src;
      const body=src.slice(src.indexOf(',')+1);
      $('#mail-size').textContent=format(type,body.length*3/4-(body.endsWith('==')?2:body.endsWith('=')?1:0));
    }
    imageZoom($('#attachment'));
    $('#pick-pic').onclick=async()=>{
      status('');
      const buttons=dialog.querySelectorAll('.mail-actions button');
      buttons.forEach(b=>b.disabled=true);
      try{const src=await api().correio_anexo();if(src)attach(src);}
      catch{status(mensagens.media);}
      finally{buttons.forEach(b=>b.disabled=false);}
    };
    $('#detach').onclick=()=>{attach('');status('');};
    function replyPreview(card,media,origin){
      const button=document.createElement('button'),meta=document.createElement('small'),holder=document.createElement('div');
      button.textContent='Ver anexo';button.setAttribute('aria-expanded','false');
      meta.dataset.raw='';meta.textContent=format(media.mime,media.bytes);
      holder.className='mail-preview';holder.hidden=true;
      card.append(meta,button,holder);
      button.onclick=async()=>{
        if(!holder.hidden){
          holder.querySelector('video')?.pause();holder.replaceChildren();holder.hidden=true;
          button.textContent='Ver anexo';button.setAttribute('aria-expanded','false');return;
        }
        button.disabled=true;button.textContent='Aguarde…';
        try{
          const src=await api().correio_midia(origin,media.slot,media.version);
          if(!card.isConnected||destino!==origin||!visivel())return;
          if(mime(src)!==media.mime)throw Error('media');
          const video=media.mime==='video/mp4',node=document.createElement(video?'video':'img');
          if(video){node.controls=true;node.playsInline=true;node.preload='metadata';node.setAttribute('aria-label','Prévia do anexo');}
          else{node.alt='Prévia do anexo';imageZoom(node);}
          node.onerror=()=>{if(node.isConnected)status('Não foi possível exibir o anexo.');};
          node.src=src;holder.replaceChildren(node);holder.hidden=false;
          button.setAttribute('aria-expanded','true');
        }catch{status('Não foi possível exibir o anexo.');}
        finally{button.disabled=false;button.textContent=holder.hidden?'Ver anexo':'Ocultar anexo';}
      };
    }
    async function send(online) {
      const sender=$('#sender'), name=sender.value.trim().normalize('NFC');
      if(Array.from(name).length>40 || /[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(name) ||
        !/[\p{L}\p{N}\p{S}\p{P}]/u.test(name.replace(/[\u115f\u1160\u3164\uffa0]/g,''))) {
        sender.setAttribute('aria-invalid','true');status('Informe um nome ou apelido de até 40 caracteres.');return sender.focus();
      }
      sender.removeAttribute('aria-invalid');
      if(!attachment&&!$('#letter').value.trim()){status('Escreva uma mensagem ou anexe um arquivo.');return $('#letter').focus();}
      const invite=$('#invite').value.trim();
      if(online&&!invite){status('Cole o convite recebido.');$('#invite').focus();return;}
      const buttons=dialog.querySelectorAll('.mail-actions button,#sender,#letter,#category,#invite,#mail-link,#mail-off');
      buttons.forEach(b=>b.disabled=true);
      try {
        status('Aguarde…');
        const args=[name,$('#letter').value,$('#category').value];
        if(!online){
          status(await api().correio_enviar(...args,attachment)?'ZIP salvo.':'');
          return;
        }
        const r=await api().correio_entregar(...args,invite,destino,attachment);
        if(!r.ok){falha(r.error);return;}
        $('#letter').value='';$('#invite').value='';$('#invite').removeAttribute('aria-invalid');
        attach('');status('Enviado. Consulte as respostas aqui.');consultarRespostas(true);
      } catch {status(online?'Caixa postal indisponível. Tente mais tarde.':'Falha ao salvar.');}
      finally {buttons.forEach(b=>b.disabled=false);}
    }
    $('#submit-mail').onclick=()=>send(true);
    $('#save-mail').onclick=()=>send(false);
    const aba=$('[data-pagina="Caixa postal"]');
    let agendado=0, lendo=false, anterior='';
    const visivel=()=>!!destino&&dialog.open&&!aba.hidden&&!document.hidden;
    async function consultarRespostas(silencioso){
      if(!visivel()||lendo)return;
      lendo=true;clearTimeout(agendado);
      const host=$('#letters'), ativo=destino;
      if(!silencioso)status('Aguarde…');
      try{
        const r=await api().correio_respostas();
        if(!visivel()||ativo!==destino)return;
        if(!r.ok){if(!silencioso)falha(r.error,true);return;}
        const items=r.data, chave=JSON.stringify(items);
        if(!silencioso)status(items.length?'':'Sem mensagens.');
        if(chave===anterior&&host.children.length===items.length)return;
        host.replaceChildren();anterior=chave;
        for(const item of items) {
          const card=document.createElement('article'), label=document.createElement('b'), body=document.createElement('p'), ref=document.createElement('small');
          label.textContent=item.reply||item.media?'Resposta recebida':'Aguardando resposta';
          ref.textContent=item.name+(item.subject?' · '+item.subject:'');body.textContent=item.reply;
          ref.dataset.raw=body.dataset.raw='';card.append(ref,label,body);if(item.media)replyPreview(card,item.media,ativo);host.append(card);
        }
      }catch{if(!silencioso)falha('',true);}
      finally{
        lendo=false;
        if(visivel())agendado=setTimeout(()=>consultarRespostas(true),25000);
      }
    }
    $('#check-mail').onclick=()=>consultarRespostas(false);
    function onMail(){
      clearTimeout(agendado);
      if(visivel())consultarRespostas(true);
      else aba.querySelectorAll('video').forEach(v=>v.pause());
    }
    new MutationObserver(onMail).observe(aba,{attributes:true,attributeFilter:['hidden']});
    dialog.addEventListener('close',()=>{$('#invite').value='';onMail();});
    document.addEventListener('visibilitychange',onMail);
    return {
      async open(){
        fixo=await api().correio_padrao();
        canal(await api().correio_destino());onMail();
      },
      async render(k){
        if(k==='tema'){
          const n=document.querySelector('.station-id b'), options=Array.from($('[data-pref=tema]').options);
          if(n)n.textContent=String(1+options.findIndex(o=>o.value===val.tema)).padStart(2,'0')+' / '+String(options.length).padStart(2,'0');
        }
        if(['wall','fit','horizontal','vertical','dark'].includes(k))return wallpaper();
      }
    };
  }
};
