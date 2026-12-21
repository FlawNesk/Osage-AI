/* One local bridge. No browser downloads or filesystem permissions in the renderer. */
(() => {
  'use strict';
  const call=(method,args=[])=>window.__TAURI__.core.invoke('call',{method,args});
  async function prazo(task,ms=5000){
    let timer;
    try{
      return await Promise.race([task,new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(new Error('IPC timeout')),ms);
      })]);
    }finally{clearTimeout(timer);}
  }
  let intro, fade=0;
  const stop=()=>{cancelAnimationFrame(fade);if(intro){intro.pause();intro=null;}};
  const ops={
    // A late native reply must never redirect the user after we offered a retry.
    async iniciar(config){await prazo(call('iniciar',[config]));location.replace('chat.html');},
    situacao_chaves:()=>prazo(call('situacao_chaves'),2500),
    async voltar_launcher(){await call('voltar_launcher');location.replace('launcher.html');},
    async identidade(){
      const raw=await (await fetch('ascii-art.txt')).text();
      const lines=raw.replace(/\r/g,'').trimEnd().split('\n');
      const width=Math.max(...lines.map(x=>x.length));
      return {arte:lines.map(line=>line.padEnd(width).replace(/[: ]/g,c=>c===':'?' ':':')).join('\n')};
    },
    async tocar_intro(lines){
      stop();
      const ms=lines*42, vol=painel.valores.volume/100;
      if(!vol||document.body.dataset.linux==='true')return ms;
      const sound=intro=new Audio('intro.mp3');sound.volume=vol;
      const start=performance.now();
      sound.play().catch(()=>{});
      function frame(now){
        if(sound!==intro)return;
        const left=ms-(now-start);
        if(left<=0){stop();return}
        sound.volume=vol*Math.min(1,left/550);
        fade=requestAnimationFrame(frame);
      }
      fade=requestAnimationFrame(frame);return ms;
    },
    async parar_intro(){stop();}
  };
  const api=new Proxy(ops,{get(t,k){return Object.hasOwn(t,k)?t[k]:(...a)=>call(k,a)}});
  Object.defineProperty(window,'osage',{value:Object.freeze({api,prazo})});
  addEventListener('pagehide',stop);
  addEventListener('DOMContentLoaded',()=>{
    for(const btn of document.querySelectorAll('[data-window]')){
      btn.hidden=true;btn.remove();
    }
    window.dispatchEvent(new CustomEvent('osageready'));
  },{once:true});
})();
