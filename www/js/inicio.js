// Inicialização do app (deve ser carregado por último)
// ─────────────────────────────────────────────────────────────────

// Init — aguarda carregar dados antes de renderizar
// Saudação pela hora do aparelho. O app instalado fica aberto em segundo plano por horas,
// então ela é refeita ao voltar para o app e a cada minuto (não só ao abrir).
function saudacaoDaHora(hora) {
  return hora >= 5 && hora < 12 ? 'Bom dia' : hora >= 12 && hora < 18 ? 'Boa tarde' : 'Boa noite';
}
function atualizarSaudacao() {
  const saud = document.getElementById('saudacao');
  if (saud) saud.textContent = saudacaoDaHora(new Date().getHours());
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) atualizarSaudacao(); });
setInterval(atualizarSaudacao, 60 * 1000);

async function init() {
  // Fix header height — compensate body and tabs top
  // Cabeçalho fixo no topo e barra de abas fixa embaixo: o conteúdo começa logo abaixo do cabeçalho
  requestAnimationFrame(() => {
    const h = document.querySelector('header');
    if (h) document.body.style.paddingTop = h.offsetHeight + 'px';
  });
  atualizarSaudacao();
  await loadData();
  await initPinLock();
  applyTheme(currentTheme);
  document.getElementById('date').valueAsDate = new Date();
  setType('income');
  await updateAll();
}

// ─── Início: espera o login antes de abrir o app ──────────────────
let _appIniciado = false;
let _erroAoCarregar = '';

function iniciarComLogin() {
  if (!window.Nuvem) {               // nuvem.mjs é módulo e carrega depois deste script
    window.addEventListener('nuvem-carregada', iniciarComLogin, { once: true });
    return;
  }
  Nuvem.aoMudarUsuario(async (user, erro) => {
    if (_saindo) return;
    if (!user) {
      if (_appIniciado) { location.reload(); return; }   // saiu em outra aba
      loginMostrar();
      if (_erroAoCarregar) { document.getElementById('loginErro').textContent = _erroAoCarregar; _erroAoCarregar = ''; }
      if (sessionStorage.getItem('financa_conta_excluida')) {
        sessionStorage.removeItem('financa_conta_excluida');
        document.getElementById('loginInfo').textContent = 'Sua conta e todos os seus dados foram excluídos.';
      }
      return;
    }
    if (_appIniciado) { location.reload(); return; }     // trocou de usuário em outra aba
    if (erro) {
      // Volta ao estado "sem login" para poder tentar de novo (a mensagem aparece na tela de login)
      _erroAoCarregar = 'Não foi possível carregar seus dados. Verifique a internet, feche outras janelas do app e tente de novo.';
      await Nuvem.sair().catch(() => { loginMostrar(); });
      return;
    }
    _appIniciado = true;
    loginEsconder();
    atualizarConta();
    // Pede ao navegador para não apagar os dados locais (cache offline)
    try { navigator.storage?.persist?.(); } catch (e) {}
    await init();
  });
}

// Biometria só existe no app nativo (APK)
if (!window.Capacitor?.isNativePlatform?.()) {
  document.getElementById('biometricBtn')?.remove();
  document.getElementById('biometricLockBtn')?.remove();
}

// PWA: permite instalar e abrir offline
if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('Service worker não registrado', e));
}

iniciarComLogin();
