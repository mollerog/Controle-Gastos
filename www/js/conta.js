// Tela de login, conta do usuário e indicador de sincronização (usa window.Nuvem, de nuvem.mjs)

let loginModoAtual = 'entrar'; // 'entrar' | 'cadastrar' | 'recuperar'
let _saindo = false;

function loginMostrar() {
  const tela = document.getElementById('loginScreen');
  tela.classList.add('visible');
  tela.classList.remove('carregando');
  document.getElementById('loginAvisoEmulador').style.display = window.Nuvem?.usandoEmulador ? 'block' : 'none';
  loginModo(loginModoAtual);
}

function loginCarregando() {
  const tela = document.getElementById('loginScreen');
  tela.classList.add('visible', 'carregando');
}

function loginEsconder() {
  document.getElementById('loginScreen').classList.remove('visible', 'carregando');
  document.getElementById('loginSenha').value = '';
  document.getElementById('loginSenha2').value = '';
}

function loginModo(modo) {
  loginModoAtual = modo;
  const titulos = { entrar: 'Entrar na sua conta', cadastrar: 'Criar conta', recuperar: 'Recuperar senha' };
  const botoes  = { entrar: 'Entrar', cadastrar: 'Criar conta', recuperar: 'Enviar link de recuperação' };
  document.getElementById('loginTitulo').textContent = titulos[modo];
  document.getElementById('loginBotao').textContent = botoes[modo];
  document.getElementById('loginSenhaGrupo').style.display  = modo === 'recuperar' ? 'none' : '';
  document.getElementById('loginSenha2Grupo').style.display = modo === 'cadastrar' ? '' : 'none';
  document.getElementById('loginSenha').autocomplete = modo === 'cadastrar' ? 'new-password' : 'current-password';
  document.getElementById('loginTrocaModo').textContent = modo === 'entrar' ? 'Criar conta' : 'Já tenho conta';
  document.getElementById('loginEsqueci').style.visibility = modo === 'recuperar' ? 'hidden' : 'visible';
  document.getElementById('loginErro').textContent = '';
  document.getElementById('loginInfo').textContent = '';
}

async function loginEnviar() {
  const email  = document.getElementById('loginEmail').value;
  const senha  = document.getElementById('loginSenha').value;
  const senha2 = document.getElementById('loginSenha2').value;
  const erroEl = document.getElementById('loginErro');
  const infoEl = document.getElementById('loginInfo');
  const botao  = document.getElementById('loginBotao');
  erroEl.textContent = ''; infoEl.textContent = '';

  if (loginModoAtual === 'cadastrar' && senha !== senha2) {
    erroEl.textContent = 'As senhas não são iguais.';
    return;
  }
  botao.disabled = true;
  try {
    if (loginModoAtual === 'recuperar') {
      await Nuvem.recuperarSenha(email);
      infoEl.textContent = 'Se existir uma conta com esse e-mail, você vai receber um link para criar uma nova senha.';
    } else if (loginModoAtual === 'cadastrar') {
      loginCarregando();
      await Nuvem.cadastrar(email, senha);   // o app abre sozinho em aoMudarUsuario
    } else {
      loginCarregando();
      await Nuvem.entrar(email, senha);
    }
  } catch (e) {
    loginMostrar();
    // Não revela se o e-mail existe ao recuperar senha
    if (loginModoAtual === 'recuperar' && e?.code === 'auth/user-not-found') {
      infoEl.textContent = 'Se existir uma conta com esse e-mail, você vai receber um link para criar uma nova senha.';
    } else {
      erroEl.textContent = Nuvem.traduzirErro(e);
    }
  } finally {
    botao.disabled = false;
  }
}

async function sairDaConta() {
  const pend = Nuvem.pendentes;
  const aviso = pend > 0
    ? `Há ${pend} alteração(ões) ainda não enviadas para a nuvem (sem internet?). Se sair agora, elas serão perdidas.`
    : 'Seus dados continuam salvos na nuvem. Neste aparelho, a cópia local e o PIN serão apagados.';
  if (!(await confirmar(aviso, { titulo: 'Sair da conta?', icone: '👋', confirmar: 'Sair', perigo: pend > 0 }))) return;
  _saindo = true;
  // Dados deste aparelho ligados à pessoa: PIN, biometria e cópia de segurança local
  [KEYS.pinLegacy, KEYS.pinHash, KEYS.pinSalt, KEYS.pinEnabled, KEYS.bioEnabled, KEYS.bioCredId, KEYS.safety]
    .forEach(k => localStorage.removeItem(k));
  await Nuvem.sair();
  location.reload();
}

function atualizarConta() {
  const el = document.getElementById('contaEmail');
  if (el) el.textContent = Nuvem.email || '—';
}

// Indicador de sincronização
window.addEventListener('nuvem-status', e => {
  const { pendentes, online } = e.detail;
  const ind = document.getElementById('syncIndicator');
  const txt = document.getElementById('contaSync');
  let msg = '';
  if (!online) msg = pendentes > 0 ? `offline · ${pendentes}` : 'offline';
  else if (pendentes > 0) msg = 'salvando…';
  ind.textContent = msg ? '☁ ' + msg : '';
  ind.style.display = msg ? '' : 'none';
  ind.classList.toggle('offline', !online);
  if (txt) txt.textContent = msg ? msg[0].toUpperCase() + msg.slice(1) : 'Sincronizado';
});

window.addEventListener('nuvem-erro', e => {
  const ind = document.getElementById('syncIndicator');
  ind.textContent = '⚠ erro ao sincronizar';
  ind.style.display = '';
  ind.classList.add('offline');
  if (e.detail?.code === 'permission-denied') avisar('Sua sessão expirou ou não tem permissão. Entre novamente.', { titulo: 'Sessão expirada', icone: '🔒' });
});
