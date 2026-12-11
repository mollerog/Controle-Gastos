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

function loginCarregando(texto = 'Carregando…') {
  const tela = document.getElementById('loginScreen');
  document.getElementById('loginCarregando').textContent = texto;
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
  document.getElementById('loginAceite').style.display      = modo === 'cadastrar' ? '' : 'none';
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
      await recuperacaoEnviada(email);
      return;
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
      await recuperacaoEnviada(email);
      return;
    } else {
      erroEl.textContent = Nuvem.traduzirErro(e);
    }
  } finally {
    if (!_esperaRecuperacao) botao.disabled = false;
  }
}

// Depois de pedir o link: avisa claramente, volta para "Entrar" (a senha atual continua valendo)
// e impede reenviar por 60 s.
let _esperaRecuperacao = null;
async function recuperacaoEnviada(email) {
  await avisar(
    `Se existir uma conta com ${email.trim()}, enviamos um link para criar uma nova senha. ` +
    'Confira também a caixa de spam. Se você lembrar da senha, pode continuar entrando com ela normalmente.',
    { titulo: 'E-mail enviado', icone: '📧' });
  loginModo('entrar');
  document.getElementById('loginInfo').textContent = 'Link de recuperação enviado. Entre com a nova senha depois de redefinir — ou com a atual, se não redefinir.';
  const link = document.getElementById('loginEsqueci');
  let resta = 60;
  link.disabled = true;
  clearInterval(_esperaRecuperacao);
  const tick = () => {
    if (resta <= 0) {
      clearInterval(_esperaRecuperacao); _esperaRecuperacao = null;
      link.disabled = false; link.textContent = 'Esqueci a senha';
      return;
    }
    link.textContent = `Reenviar em ${resta--}s`;
  };
  tick(); _esperaRecuperacao = setInterval(tick, 1000);
  document.getElementById('loginBotao').disabled = false;
}

async function sairDaConta() {
  const pend = Nuvem.pendentes;
  const aviso = pend > 0
    ? `Há ${pend} alteração(ões) ainda não enviadas para a nuvem (sem internet?). Se sair agora, elas serão perdidas.`
    : 'Seus dados continuam salvos na nuvem. O PIN deste aparelho será apagado.';
  if (!(await confirmar(aviso, { titulo: 'Sair da conta?', icone: '👋', confirmar: 'Sair', perigo: pend > 0 }))) return;
  _saindo = true;
  // Dados deste aparelho ligados à pessoa: PIN, biometria e cópia de segurança local
  [KEYS.pinLegacy, KEYS.pinHash, KEYS.pinSalt, KEYS.pinEnabled, KEYS.bioEnabled, KEYS.bioCredId, KEYS.safety]
    .forEach(k => localStorage.removeItem(k));
  loginCarregando('Saindo…');
  try {
    await Nuvem.sair();
  } catch (e) {
    console.error('Erro ao sair', e);
  } finally {
    location.reload();   // sempre volta para a tela inicial, mesmo se algo falhar
  }
}

async function excluirMinhaConta() {
  if (!navigator.onLine) {
    await avisar('Conecte-se à internet para excluir a conta.', { titulo: 'Sem internet', icone: '📡' });
    return;
  }
  const ok = await confirmar(
    'Sua conta e TODOS os seus lançamentos, contas, categorias e orçamentos serão apagados da nuvem para sempre. ' +
    'Isso não pode ser desfeito. Se quiser guardar uma cópia, cancele e use "Exportar backup completo" antes.',
    { titulo: 'Excluir sua conta?', icone: '⛔', confirmar: 'Continuar', perigo: true });
  if (!ok) return;
  const senha = await pedirSenha('Digite sua senha para confirmar a exclusão.',
    { titulo: 'Confirme com a senha', icone: '🔑', confirmar: 'Excluir conta', perigo: true });
  if (senha === false) return;
  if (!senha) { await avisar('Informe a senha.', { titulo: 'Conta não excluída', icone: '⚠️' }); return; }
  _saindo = true;
  loginCarregando('Excluindo conta…');
  try {
    await Nuvem.excluirConta(senha);
  } catch (e) {
    console.error('Erro ao excluir conta', e);
    _saindo = false;
    loginEsconder();
    const senhaErrada = ['auth/invalid-credential', 'auth/wrong-password'].includes(e?.code);
    await avisar(senhaErrada ? 'Senha incorreta.' : Nuvem.traduzirErro(e), { titulo: 'Conta não excluída', icone: '⚠️' });
    return;
  }
  // Apaga do aparelho tudo o que é da pessoa (só o tema fica)
  Object.values(KEYS).filter(k => k !== KEYS.theme).forEach(k => localStorage.removeItem(k));
  sessionStorage.setItem('financa_conta_excluida', '1');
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
