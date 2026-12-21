// Keep the webview covered while layout, locale and palette are being applied.
// The timeout also gives a damaged preference file a usable recovery path.
(() => {
  const root = document.documentElement;
  const reveal = () => root.classList.remove('starting');
  const fallback = setTimeout(reveal, 4500);
  let hydrated = false;
  window.addEventListener('osage-layout-ready', () => {
    if (hydrated) return;
    hydrated = true;
    document.fonts.ready.then(() => requestAnimationFrame(() => {
      clearTimeout(fallback);
      reveal();
      if(document.body.dataset.linux==='true'||navigator.platform.startsWith('Linux')){
        window.osage?.api.interface_pronta().catch(()=>{});
      }
    }));
  }, {once:true});
})();