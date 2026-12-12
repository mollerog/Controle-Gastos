// Login (Firebase Auth) e sincronização dos dados (Firestore).
// Expõe window.Nuvem para os demais scripts (que são scripts comuns, não módulos).
//
// Estrutura no Firestore (tudo dentro do usuário — as regras só liberam o próprio uid):
//   usuarios/{uid}/meses/{AAAA-MM}   { txs: "<JSON das transações do mês>" }
//   usuarios/{uid}/dados/{chave}     { valor: "<JSON>" }   (recorrentes, categorias…)
// Transações ficam separadas por mês para nenhum documento passar de 1 MB e para
// cada gravação enviar só o mês alterado (economiza a cota gratuita).
import { initializeApp } from '../vendor/firebase/firebase-app.js';
import {
  getAuth, connectAuthEmulator, onAuthStateChanged, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, sendPasswordResetEmail, signOut,
  EmailAuthProvider, reauthenticateWithCredential, deleteUser,
} from '../vendor/firebase/firebase-auth.js';
import {
  initializeFirestore, connectFirestoreEmulator, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, getDocs, getDocsFromServer, setDoc, deleteDoc, writeBatch, serverTimestamp,
} from '../vendor/firebase/firebase-firestore.js';

const cfg = window.FIREBASE_CONFIG;
const usandoEmulador = String(cfg.projectId).startsWith('demo-');
const app = initializeApp(cfg);
const auth = getAuth(app);
auth.languageCode = 'pt-BR';   // e-mails (ex.: recuperação de senha) em português
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
if (usandoEmulador) {
  const host = location.hostname || 'localhost';
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, host, 8080);
}

// Chaves guardadas na nuvem (o resto — tema, PIN — fica só no aparelho)
const CHAVE_TXS = 'financa_txs';
const CHAVES_DADOS = ['financa_rec', 'financa_dismissed', 'financa_pag', 'financa_fut', 'financa_cats', 'financa_orc'];

let uid = null;
const cache = {};
// Dados do banco (Open Finance), gravados pela sincronização; o app só lê.
let banco = { resumo: null, movimentos: [] };          // chave → string JSON (o que o app lê)
let mesesEnviados = {};    // 'AAAA-MM' → string JSON já gravada (para enviar só o que mudou)
let pendentes = 0;

// Promessa com prazo: se não terminar em `ms`, falha (nunca deixa a tela presa em "Carregando…")
const comPrazo = (promessa, ms) => Promise.race([promessa,
  new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('Tempo esgotado'), { code: 'tempo-esgotado' })), ms))]);

function avisarStatus() {
  window.dispatchEvent(new CustomEvent('nuvem-status', { detail: { pendentes, online: navigator.onLine } }));
}
window.addEventListener('online', avisarStatus);
window.addEventListener('offline', avisarStatus);

// Gravação sem esperar o servidor: offline, o Firestore guarda e envia depois.
function gravar(promessa) {
  pendentes++; avisarStatus();
  promessa.catch(e => {
    console.error('Falha ao sincronizar', e);
    window.dispatchEvent(new CustomEvent('nuvem-erro', { detail: e }));
  }).finally(() => { pendentes--; avisarStatus(); });
}

// Documento do mês onde a transação é guardada ('AAAA-MM'). Qualquer coisa fora disso vai para
// 'sem-data' — ex.: parcelas já pagas antes da inicial, que o app grava com year/month = -1.
function chaveMes(t) {
  const y = Number(t.year), m = Number(t.month);
  if (Number.isInteger(y) && Number.isInteger(m) && y >= 1000 && y <= 9999 && m >= 0 && m <= 11) {
    return `${y}-${String(m + 1).padStart(2, '0')}`;
  }
  if (t.year === undefined && /^[0-9]{4}-[0-9]{2}/.test(String(t.date || ''))) return String(t.date).slice(0, 7);
  return 'sem-data';
}

async function carregarTudo() {
  const base = `usuarios/${uid}`;
  const [meses, dados, bancoDocs, bancoMov] = await comPrazo(Promise.all([
    getDocs(collection(db, `${base}/meses`)),
    getDocs(collection(db, `${base}/dados`)),
    getDocs(collection(db, `${base}/banco`)).catch(() => null),
    getDocs(collection(db, `${base}/banco_mov`)).catch(() => null),
  ]), 25000);
  banco = { resumo: null, movimentos: [] };
  try {
    bancoDocs?.forEach(d => { if (d.id === 'resumo') banco.resumo = JSON.parse(d.data().json || 'null'); });
    bancoMov?.forEach(d => { banco.movimentos.push(...JSON.parse(d.data().json || '[]')); });
  } catch (e) { console.error('Dados do banco ilegíveis', e); banco = { resumo: null, movimentos: [] }; }
  mesesEnviados = {};
  let txs = [];
  meses.forEach(d => {
    const s = d.data().txs || '[]';
    mesesEnviados[d.id] = s;
    txs = txs.concat(JSON.parse(s));
  });
  cache[CHAVE_TXS] = JSON.stringify(txs);
  for (const k of CHAVES_DADOS) cache[k] = null;
  dados.forEach(d => { if (CHAVES_DADOS.includes(d.id)) cache[d.id] = d.data().valor; });
}

function salvarTxs(json) {
  cache[CHAVE_TXS] = json;
  const porMes = {};
  for (const t of JSON.parse(json || '[]')) (porMes[chaveMes(t)] ||= []).push(t);
  const novos = {};
  for (const [mes, lista] of Object.entries(porMes)) novos[mes] = JSON.stringify(lista);
  for (const [mes, s] of Object.entries(novos)) {
    if (mesesEnviados[mes] !== s) {
      gravar(setDoc(doc(db, `usuarios/${uid}/meses/${mes}`), { txs: s, atualizadoEm: serverTimestamp() }));
    }
  }
  for (const mes of Object.keys(mesesEnviados)) {
    if (!(mes in novos)) gravar(deleteDoc(doc(db, `usuarios/${uid}/meses/${mes}`)));
  }
  mesesEnviados = novos;
}

const MENSAGENS = {
  'auth/invalid-email': 'E-mail inválido.',
  'auth/missing-password': 'Informe a senha.',
  'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
  'auth/email-already-in-use': 'Já existe uma conta com esse e-mail.',
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/user-not-found': 'E-mail ou senha incorretos.',
  'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos e tente de novo.',
  'auth/network-request-failed': 'Sem conexão com a internet.',
  'auth/missing-email': 'Informe o e-mail.',
  'auth/requires-recent-login': 'Por segurança, saia e entre de novo na conta antes de excluí-la.',
  'tempo-esgotado': 'A conexão demorou demais. Verifique a internet e tente de novo.',
};
const traduzirErro = e => MENSAGENS[e?.code] || 'Não foi possível concluir. Tente novamente.';

window.Nuvem = {
  usandoEmulador,
  chavesNaNuvem: [CHAVE_TXS, ...CHAVES_DADOS],
  get email() { return auth.currentUser?.email || null; },
  get uid() { return uid; },
  // { resumo: {atualizadoEm, contas[], faturas[]} | null, movimentos: [] } — vazio se não há banco conectado
  get banco() { return banco; },
  get pendentes() { return pendentes; },

  // cb(usuario|null) — chamado ao abrir o app e a cada login/logout
  aoMudarUsuario(cb) {
    return onAuthStateChanged(auth, async user => {
      uid = user ? user.uid : null;
      let erro = null;
      if (user) { try { await carregarTudo(); } catch (e) { erro = e; console.error(e); } }
      cb(user, erro);
    });
  },
  entrar: (email, senha) => signInWithEmailAndPassword(auth, email.trim(), senha),
  cadastrar: (email, senha) => createUserWithEmailAndPassword(auth, email.trim(), senha),
  recuperarSenha: email => sendPasswordResetEmail(auth, email.trim()),
  traduzirErro,

  // Só desconecta a conta. A cópia local do Firestore NÃO é apagada aqui: apagar o banco local
  // trava (e trava o próximo login) se outra janela do app estiver aberta ou congelada em segundo plano.
  // Os dados de outra conta nesse cache nunca aparecem no app (cada conta só lê usuarios/{seu uid}).
  async sair() {
    await signOut(auth);
  },

  // Exclui a conta e TODOS os dados dela na nuvem. Pede a senha de novo (o Firebase exige login
  // recente para excluir). Ordem: confirma a senha → apaga os documentos → apaga o login.
  // Se algo falhar antes do último passo, a conta continua existindo e dá para tentar de novo.
  async excluirConta(senha) {
    const user = auth.currentUser;
    if (!user) throw new Error('Sem usuário logado');
    await comPrazo(reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, senha)), 20000);
    const base = `usuarios/${user.uid}`;
    const [meses, dados, bancoDocs, bancoMov] = await comPrazo(Promise.all([
      getDocsFromServer(collection(db, `${base}/meses`)),
      getDocsFromServer(collection(db, `${base}/dados`)),
      getDocsFromServer(collection(db, `${base}/banco`)),
      getDocsFromServer(collection(db, `${base}/banco_mov`)),
    ]), 25000);
    // Inclui também o que ainda pode estar a caminho do servidor (gravações pendentes)
    const caminhos = new Set([
      ...meses.docs.map(d => d.ref.path), ...dados.docs.map(d => d.ref.path),
      ...bancoDocs.docs.map(d => d.ref.path), ...bancoMov.docs.map(d => d.ref.path),
      ...Object.keys(mesesEnviados).map(m => `${base}/meses/${m}`),
      ...CHAVES_DADOS.map(k => `${base}/dados/${k}`),
    ]);
    const lista = [...caminhos];
    const uidAntes = uid;
    uid = null;   // a partir daqui o app não grava mais nada
    try {
      for (let i = 0; i < lista.length; i += 400) {
        const lote = writeBatch(db);
        lista.slice(i, i + 400).forEach(c => lote.delete(doc(db, c)));
        await comPrazo(lote.commit(), 25000);
      }
      await comPrazo(deleteUser(user), 20000);
    } catch (e) {
      uid = uidAntes;
      throw e;
    }
  },

  ler(chave) { return cache[chave] ?? null; },
  salvar(chave, valor) {
    if (!uid) throw new Error('Sem usuário logado');
    if (chave === CHAVE_TXS) return salvarTxs(valor);
    cache[chave] = valor;
    gravar(setDoc(doc(db, `usuarios/${uid}/dados/${chave}`), { valor, atualizadoEm: serverTimestamp() }));
  },
};
window.dispatchEvent(new Event('nuvem-carregada'));
