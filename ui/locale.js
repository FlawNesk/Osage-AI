/* Translate application labels only. Preserve original nodes, user messages and provider data. */
window.osageLocale = (()=>{
  const languages=['en','es','ja','pt-BR'], original=new WeakMap(), words=window.osageWords;
  let lang='pt-BR', configured=false;
  const ignored='script,style,code,pre,svg,canvas,.msg p,.al-user,.al-assistant,.al-osage,[data-raw],#input,#nome-exclusao,#revisao-conteudo,#pasta-atual,#fala';
  // Compile once. Only translate keys from our catalog, never user content in slots.
  const patterns=Object.keys(words).filter(k=>k.includes('{0}')).sort((a,b)=>b.length-a.length).map(key=>{
    const parts=key.split(/\{\d+\}/).map(s=>s.replace(/[.*+?^$()|[\]\\]/g,'\\$&'));
    return {key, regex:new RegExp('^'+parts.join('(.+?)')+'$')};
  });
  const phrases=['Limite de contexto indisponível.','Entrada e saída da última requisição. Acumulado desde o último reinício, incluindo ferramentas.',
    'Histórico ajustado ao espaço disponível.','Até dez trocas ficam na memória.','≈ indica estimativa por caracteres.',
    'Não consegui responder.'];
  function t(value) {
    if(typeof value!=='string'||lang==='pt-BR')return value;
    const key=value.trim(), ix=languages.indexOf(lang);
    if(Object.hasOwn(words,key))return value.replace(key,()=>words[key][ix]);
    const service=key.match(/^((?:NVIDIA|OpenRouter) HTTP \d+\. )(.+)$/);
    if(service)return service[1]+t(service[2]);
    if(key.includes(' tokens de contexto. ')||key.startsWith('Limite de contexto indisponível. ')){
      const split=key.indexOf('. ',key.includes(' tokens de contexto. ')?key.indexOf(' tokens de contexto. '):0)+1;
      return t(key.slice(0,split))+' '+t(key.slice(split+1));
    }
    for(const s of phrases)if(key.startsWith(s+' '))return t(s)+' '+t(key.slice(s.length+1));
    if(key.includes(' · ')&&!key.startsWith('Empurrões liberados para ')&&!key.startsWith('Liberado para '))return value.split(' · ').map(t).join(' · ');
    if(key.length<1100)for(const {key:pattern,regex} of patterns){
      const m=regex.exec(key);
      if(!m)continue;
      const result=words[pattern][ix].replace(/\{(\d+)\}/g,(_,n)=>{
        const slot=m[Number(n)+1];
        return (/^(Áudio sem resposta|Falha ao \{|Salvar \{)/.test(pattern)&&Object.hasOwn(words,slot))?words[slot][ix]:slot;
      });
      return value.replace(key,()=>result);
    }
    const timer=key.match(/^(.+?)( \d+ s)$/);
    if(timer&&words[timer[1]])return t(timer[1])+timer[2];
    const prefix=key.match(/^(\d+[,.]?\d*\s+)(.+)$/);
    if(prefix&&words[prefix[2]])return value.replace(prefix[2],()=>words[prefix[2]][ix]);
    for (const part of ['Apenas ao tocar no botão.','Com mais frequência. Faz uma pausa se você não responder.','Ocasionalmente, no monitor em uso.']){
      if(key.startsWith(part+' '))return t(part)+' '+t(key.slice(part.length+1));
    }
    if(key.endsWith(': pronto para o primeiro envio.'))return key.split(':')[0]+' · '+t('pronto');
    for(const part of ['de 10 trocas','modelos gratuitos no catálogo.','opção disponível','opções disponíveis','Nova sessão em','Apagar sessão “','Erro ·','Aviso ·','Pago ·','· pronto','· Projeto','· Visão','· Chat','Memória ·','Conectado ·','Teste concluído ·']) {
      if(key.length>part.length&&words[part]&&(key.startsWith(part)||key.endsWith(part)))return value.replace(part,()=>words[part][ix]);
    }
    return value;
  }
  function update(n,name) {
    const value=name?n.getAttribute(name):n.data;
    if(!value||!value.trim())return;
    let attrs=original.get(n);
    const last=attrs?.[name], source=last&&last.text===value?last.source:value;
    const text=t(source);
    if(source===text&&text===value)return;
    if(!attrs)original.set(n,attrs={});
    attrs[name]={source,text};
    if(text!==value){if(name)n.setAttribute(name,text);else n.data=text;}
  }
  const names=['title','alt','placeholder','aria-label','label'];
  function translate(n){
    if(!n)return;
    if(n.nodeType===3){if(n.parentElement&&!n.parentElement.closest(ignored))update(n,'');return;}
    if(n.nodeType!==1)return;
    if(!n.hasAttribute('data-raw'))for(const name of names)if(n.hasAttribute(name))update(n,name);
    if(n.matches(ignored))return;
    for(const child of n.childNodes)translate(child);
  }
  function set(value){
    configured=true;
    lang=languages.includes(value)?value:'en';
    document.documentElement.lang=lang;
    const selector=document.querySelector('.switch-language');
    if(selector)selector.value=lang;
    translate(document.body);
    translate(document.querySelector('title'));
    document.dispatchEvent(new CustomEvent('osage-language'));
  }
  new MutationObserver(records=>{
    for(const m of records){
      if(m.type==='attributes')update(m.target,m.attributeName);
      else if(m.type==='characterData')translate(m.target);
      else for(const child of m.addedNodes)translate(child);
    }
  }).observe(document.body,{subtree:true,childList:true,characterData:true,attributeFilter:names});
  document.addEventListener('DOMContentLoaded',()=>{if(!configured)set('en')},{once:true});
  return {set,t};
})();
