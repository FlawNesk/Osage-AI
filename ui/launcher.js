/* ---------- estado ---------- */
const estado = {provedor:'super'};

const FALAS = [
  "puxa uma cadeira. como foi seu dia?",
  "liga logo, tô com sono.",
  "chovendo aí também?",
  "tá, tô acordada. mais ou menos.",
  "trouxe o guarda-chuva. e você, trouxe assunto?",
];


function api(nome, ...args) {
  const p = window.osage && window.osage.api;
  return p && p[nome] ? p[nome](...args) : Promise.resolve(null);
}

/* ---------- UI ---------- */
const modelos=document.querySelector('#provedor'), retorno=document.querySelector('#catalogo-status');
let revisaoChaves=0, credenciais=acessoModelos(null);
async function filtrarModelos(){
  const pedido=++revisaoChaves;
  const chaves=await api('situacao_chaves').catch(()=>null);
  if(pedido!==revisaoChaves)return;
  credenciais=acessoModelos(chaves);
  const {soNvidia,soRouter}=credenciais;
  const nv=document.querySelector('#lista-nvidia'), or=document.querySelector('#lista-router');
  nv.hidden=nv.disabled=soRouter;
  or.hidden=or.disabled=soNvidia;
  document.querySelector('#abrir-router span').textContent=soNvidia?'NVIDIA ↗':soRouter?'OpenRouter ↗':'NVIDIA · OpenRouter ↗';
  if(soNvidia && !modeloNvidia(estado.provedor)) estado.provedor='super';
  if(soRouter && modeloNvidia(estado.provedor)) estado.provedor='or-free';
  render();
}
document.addEventListener('osage-keys',filtrarModelos);
modelos.onchange=async(event)=>{
  retorno.hidden=true;
  if(modelos.value!=='catalogo'){
    estado.provedor=modelos.value;
    render();
    if(!event.detail?.salvo) await painel.lembrarModelo(estado.provedor);
    return;
  }
  modelos.disabled=true;
  retorno.textContent='Consultando modelos gratuitos…';retorno.hidden=false;
  try {
    const ids=await api('listar_gratuitos');
    for(const id of ids){
      const valor='or:'+id;
      if(![...modelos.options].some(o=>o.value===valor)) modelos.lastElementChild.append(new Option(id,valor));
    }
    retorno.textContent=ids.length?'Abra a lista e escolha o modelo gratuito.':'Nenhum modelo de texto free disponível no catálogo.';
  } catch {retorno.textContent='Não foi possível consultar o catálogo. As opções fixas continuam disponíveis.';}
  finally {modelos.disabled=false;render();}
};
function render() {
  const personalizado=typeof estado.provedor==='string'&&estado.provedor.startsWith('or:');
  if(personalizado && ![...modelos.options].some(o=>o.value===estado.provedor))
    modelos.lastElementChild.append(new Option(estado.provedor.slice(3),estado.provedor));
  const roteado=personalizado||['or-free','or-super','or-ultra'].includes(estado.provedor);
  const remoto=true;
  document.querySelector('#aviso-nuvem').textContent=roteado
    ? 'O OpenRouter recebe o texto e o histórico desta sessão e encaminha ao provedor do modelo gratuito. Salve sua chave OpenRouter em Conexões.'
    : 'O texto e o histórico desta sessão vão para a NVIDIA. Salve sua chave NVIDIA em Conexões.';
  document.querySelector('#provedor').value=estado.provedor;
  const nome=galeria.nomeCurto(modelos.selectedOptions[0].textContent);
  const salvo=roteado?credenciais.openrouter:credenciais.nvidia;
  const resumo=document.querySelector('#sessao-resumo');
  resumo.toggleAttribute('data-key',salvo);
  resumo.textContent=salvo?(personalizado||estado.provedor==='or-free'?'OpenRouter · '+nome:nome):'Prévia local.';
  resumo.title=salvo?modelos.selectedOptions[0].textContent:'Testar sem chave';
  atalho.firstChild.data=salvo?'Iniciar conversa ':'Abrir prévia ';
  document.querySelector('.settings').classList.toggle('nuvem',remoto);
  document.querySelector('#aviso-nuvem').hidden=!remoto;

}

const btn = document.getElementById("btn");
const atalho = document.getElementById('iniciar-agora');
const configurar = document.getElementById('configurar');
function mostrarSessao(abrir) {
  document.getElementById('inicio').hidden=abrir;
  document.getElementById('sessao').hidden=!abrir;
  (abrir ? modelos : configurar).focus();
}
configurar.onclick=()=>mostrarSessao(true);
document.getElementById('abrir-router').onclick=()=>galeria.abrir();
document.getElementById('inicio-voltar').onclick=()=>mostrarSessao(false);
const preview = document.getElementById('preview');
preview.onclick=async()=>{
  if (btn.disabled || atalho.disabled) return;
  const status=document.getElementById('status-inicio');
  status.hidden=false;
  status.textContent='Aguarde…';
  btn.disabled=preview.disabled=atalho.disabled=configurar.disabled=true;
  try{
    // Local preview can run with the last persisted preferences.
    await osage.prazo(painel.salvas(),1500).catch(()=>{});
    await osage.api.iniciar({provedor:"demo"});
  }catch{
    status.textContent='Falha ao abrir · tentar novamente';
    btn.disabled=preview.disabled=atalho.disabled=configurar.disabled=false;
  }
};
atalho.onclick=()=>document.querySelector('#sessao-resumo').hasAttribute('data-key')?btn.click():preview.click();
btn.addEventListener("click", async () => {
  if (btn.disabled || btn.classList.contains("carregando")) return;
  const provider=estado.provedor.startsWith('or')?'openrouter':'nvidia';
  btn.disabled=atalho.disabled=configurar.disabled=preview.disabled=true;
  try {
    const keys=await api("situacao_chaves");
    if(!keys?.[provider]){
      painel.conexoes(estado.provedor,provider);
      return;
    }
  } catch {
    painel.conexoes(estado.provedor,provider);
    return;
  } finally {
    btn.disabled=atalho.disabled=configurar.disabled=preview.disabled=false;
  }
  btn.classList.add("carregando");
  atalho.disabled=true; configurar.disabled=true;
  document.getElementById("btn-txt").textContent = "acordando...";
  osage.prazo(painel.salvas()).then(() => api("iniciar", { ...estado })).catch(() => {
    btn.classList.remove("carregando");
    atalho.disabled=false; configurar.disabled=false; mostrarSessao(true);
    document.getElementById("btn-txt").textContent = "Falha ao abrir · tentar novamente";
  });
});

/* ---------- fala digitada ---------- */
let token=0;
const greeting=FALAS[Math.floor(Math.random()*FALAS.length)];
document.addEventListener('osage-language',()=>{if(iniciou)digitar(osageLocale.t(greeting));});
function digitar(texto) {
  const id=++token;
  const el = document.getElementById("fala");
  if (painel.valores.efeitos===false || matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = texto; return; }
  let i = 0;
  el.textContent = "";
  const passo = () => {
    if(id!==token)return;
    if (painel.valores.efeitos===false) { el.textContent=texto; return; }
    if (i <= texto.length) { el.textContent = texto.slice(0, i++); setTimeout(passo, 36); }
  };
  setTimeout(passo, 600);
}


let iniciou = false;
async function iniciarUI(resposta) {
  if (iniciou) return;
  iniciou = true;
  const salvo=resposta?.config?.provedor;
  if(typeof salvo==='string' && (salvo.startsWith('or:') || [...modelos.options].some(o=>o.value===salvo && salvo!=='catalogo')))
    estado.provedor=salvo;

  await filtrarModelos();
  await osage.prazo(painel.pronta).catch(()=>{});
  boasVindas.launcher();
  window.dispatchEvent(new Event('osage-layout-ready'));
  preview.disabled=false;
  document.getElementById('guia-inicio').disabled=false;
  atalho.disabled=false; configurar.disabled=false;
  document.getElementById('abrir-router').disabled=false;
  painel.pronta.then(()=>digitar(osageLocale.t(greeting)));
}

function carregarInicio(){
  osage.prazo(api("carregar")).catch(()=>null).then(iniciarUI);
}
if(window.osage?.api) carregarInicio();
else window.addEventListener("osageready",carregarInicio);