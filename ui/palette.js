/* Theme mods accept a small color schema only. Never import CSS, scripts, HTML or URLs. */
(() => {
 const keys=['sky','light','horizon','accent','panel','ink'];
 const vars={sky:['--ceu','--alto','--bg'],light:['--luz-a','--luz-b','--bairro'],horizon:['--horizonte'],accent:['--acento','--quente','--ice'],panel:['--panel','--torre','--telhado'],ink:['--ink','--gelo']};
 const labels=[
 ['Theme studio','Estudio de temas','テーマスタジオ','Estúdio de temas'],
 ['Import','Importar','読み込む','Importar'],['Save as…','Guardar como…','書き出す','Salvar como…'],
 ['Apply','Aplicar','適用','Aplicar'],['Reset','Restablecer','リセット','Restaurar'],
 ['Invalid theme. Choose an Osage AI theme JSON.','Tema no válido. Elige un tema JSON de Osage AI.','Osage AI 用のテーマ JSON を選んでください。','Tema inválido. Escolha um JSON de tema da Osage AI.'],
 ['Import chats from 0.1.7','Importar chats de 0.1.7','0.1.7 の会話を読み込む','Importar conversas da 0.1.7'],
 ['Chats imported','Chats importados','読み込んだ会話','Conversas importadas'],
 ['Sky','Cielo','空','Céu'],['Glow','Luz','光','Luz'],['Horizon','Horizonte','地平線','Horizonte'],['Accent','Acento','アクセント','Destaque'],['Panel','Panel','パネル','Painel'],['Text','Texto','文字','Texto'],
 ['Theme name','Nombre del tema','テーマ名','Nome do tema'],
 ['Could not read local history.','No se pudo leer el historial local.','履歴を読み込めません。','Não foi possível ler o histórico.']
 ];
 const t=i=>labels[i][['en','es','ja','pt-BR'].indexOf(painel.valores.idioma)]||labels[i][0];
 const preset={name:'After the train',sky:'#171923',light:'#6a7893',horizon:'#d4b2a8',accent:'#ee9f96',panel:'#252734',ink:'#f6f2ed'};
 painel.pronta.then(()=>{
   const page=document.querySelector('[data-pagina="Aparência"]');if(!page)return;
   const studio=document.createElement('section');
   studio.className='palette-kit';studio.dataset.raw='';
   studio.innerHTML='<strong></strong><input class="palette-name" maxlength="22"><div class="palette-samples"></div><div class="palette-tools"></div><small role="status"></small>';
   const name=studio.querySelector('input'),feedback=studio.querySelector('small');
   const sample=studio.querySelector('.palette-samples');
   const inputs=keys.map((k,i)=>{
     const label=document.createElement('label'),input=document.createElement('input');input.type='color';
     input.oninput=()=>label.style.background=input.value;label.append(input);sample.append(label);return input;
   });
   const theme=()=>Object.fromEntries([['name',name.value.trim()||preset.name],...keys.map((k,i)=>[k,inputs[i].value])]);
   function populate(p){name.value=p.name;inputs.forEach((input,i)=>{input.value=p[keys[i]];input.oninput()})}
   function apply(p){
     const style=document.body.style;
     for(const [k,list] of Object.entries(vars))for(const css of list)p?style.setProperty(css,p[k]):style.removeProperty(css);
     for(const [k,c] of [['--vidro',p?.panel+'f4'],['--muted','color-mix(in srgb,var(--ink) 70%,var(--panel))']]){
       p?style.setProperty(k,c):style.removeProperty(k);
     }
     document.body.classList.toggle('user-palette',!!p);
     if(p) {
       const [r,g,b]=p.panel.slice(1).match(/../g).map(c=>parseInt(c,16));
       style.colorScheme=(r*.2126+g*.7152+b*.0722)>140?'light':'dark';
     } else style.removeProperty('color-scheme');
   }
   const actions=[];
   function action(i,fn,slot=studio.querySelector('.palette-tools')){
     const b=document.createElement('button');b.type='button';b.className='secundario';
     b.onclick=async()=>{feedback.textContent='';b.disabled=true;try{await fn()}catch{feedback.textContent=t(i===6?15:5)}finally{b.disabled=false}};
     slot.append(b);actions.push([b,i]);return b;
   }
   function render(){
     studio.querySelector('strong').textContent=t(0);name.setAttribute('aria-label',t(14));
     actions.forEach(([b,i])=>b.textContent=t(i));inputs.forEach((e,i)=>{e.title=t(i+8);e.setAttribute('aria-label',e.title)});
   }
   const commit=async p=>{await painel.gravar('customPalette',p);apply(p)};
   action(1,async()=>{const p=await osage.api.palette_import();if(p)populate(p)});
   action(2,()=>osage.api.palette_export(theme()));
   action(3,()=>commit(theme()));
   action(4,()=>{populate(preset);return commit(null)});
   if(window.legacyAvailable&&document.querySelector('#feed'))action(6,async()=>{feedback.textContent=t(7)+' · '+await osage.api.import_legacy()},studio);
   render();document.addEventListener('osage-language',render);page.append(studio);
   populate(painel.valores.customPalette||preset);apply(painel.valores.customPalette);
   new MutationObserver(()=>{if(painel.valores.customPalette)commit(null)}).observe(document.body,{attributes:true,attributeFilter:['data-tema']});
 });
})();
