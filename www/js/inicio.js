// Inicialização do app (deve ser carregado por último)
// ─────────────────────────────────────────────────────────────────

// Init — aguarda carregar dados antes de renderizar
async function init() {
  // Fix header height — compensate body and tabs top
  requestAnimationFrame(() => {
    const h = document.querySelector('header');
    const tabs = document.querySelector('.tabs');
    if (h && tabs) {
      const hh = h.offsetHeight;
      tabs.style.top = hh + 'px';
      document.body.style.paddingTop = (hh + tabs.offsetHeight) + 'px';
    }
  });
  await loadData();
  await initPinLock();
  applyTheme(currentTheme);
  document.getElementById('date').valueAsDate = new Date();
  setType('income');
  await updateAll();
}

// Aguarda o Capacitor estar pronto (no APK) ou inicia direto (no browser)
if (window.Capacitor && window.Capacitor.Plugins) {
  // Ensure status bar doesn't overlay content
  try {
    const { StatusBar } = window.Capacitor.Plugins;
    if (StatusBar) {
      StatusBar.setOverlaysWebView({ overlay: false });
    }
  } catch(e) {}
  document.addEventListener('deviceready', init);
} else {
  init();
}
