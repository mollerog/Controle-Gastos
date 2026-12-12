// Sincroniza os dados do banco (Pluggy / Meu Pluggy) com o Firestore do app.
// Roda no GitHub Actions (agendado e manual). Segredos usados:
//   PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET, PLUGGY_ITEM_IDS   — acesso à Pluggy
//   FIREBASE_SERVICE_ACCOUNT                                  — gravar no Firestore
//   APP_USER_EMAIL                                            — e-mail da conta do app que recebe os dados
// Grava em:
//   usuarios/{uid}/banco/resumo          { json: {atualizadoEm, contas[], faturas[]} }
//   usuarios/{uid}/banco_mov/{AAAA-MM}   { json: [movimentos do mês] }
// O app só LÊ esses documentos (as regras do Firestore bloqueiam gravação pelo app).
//
// O repositório e o log do Actions são PÚBLICOS: este script só imprime contagens.
import { createRequire } from 'node:module';
import path from 'node:path';
import {
  converterConta, converterFatura, converterMovimento, porMes, mesesEntre, bancoDaConta,
} from './banco-transformar.mjs';

const BASE = 'https://api.pluggy.ai';
const MESES_PARA_TRAS = Number(process.env.MESES_PARA_TRAS || 4);
const env = process.env;

function falhar(msg) { console.log('::error::' + msg); process.exit(1); }
for (const k of ['PLUGGY_CLIENT_ID', 'PLUGGY_CLIENT_SECRET', 'PLUGGY_ITEM_IDS', 'FIREBASE_SERVICE_ACCOUNT', 'APP_USER_EMAIL']) {
  if (!env[k]) falhar(`Falta o segredo ${k} no GitHub.`);
}
const itens = env.PLUGGY_ITEM_IDS.split(/[\s,;]+/).filter(Boolean);
itens.forEach(id => console.log('::add-mask::' + id));
console.log('::add-mask::' + env.APP_USER_EMAIL);

// ── Pluggy ──
const auth = await fetch(BASE + '/auth', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ clientId: env.PLUGGY_CLIENT_ID, clientSecret: env.PLUGGY_CLIENT_SECRET }),
}).then(r => r.json()).catch(() => ({}));
if (!auth.apiKey) falhar('Autenticação na Pluggy falhou. Confira PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET.');
console.log('::add-mask::' + auth.apiKey);
const headers = { 'X-API-KEY': auth.apiKey };

async function get(caminho) {
  for (let tentativa = 1; ; tentativa++) {
    const res = await fetch(BASE + caminho, { headers });
    if (res.status === 200) return res.json();
    if ((res.status === 429 || res.status >= 500) && tentativa < 4) { await new Promise(r => setTimeout(r, 2000 * tentativa)); continue; }
    const corpo = await res.json().catch(() => null);
    // A mensagem da Pluggy descreve o erro (ex.: período não permitido); não contém dados da pessoa
    const erro = new Error(`HTTP ${res.status}${corpo?.code ? ' ' + corpo.code : ''}${corpo?.message ? ' — ' + String(corpo.message).slice(0, 160) : ''}`);
    erro.status = res.status;
    throw erro;
  }
}

async function transacoes(accountId, dateFrom, dateTo) {
  const linhas = []; let next = null, paginas = 0;
  do {
    const url = next ? `/v2/transactions${next}&dateFrom=${dateFrom}&dateTo=${dateTo}`
                     : `/v2/transactions?accountId=${encodeURIComponent(accountId)}&dateFrom=${dateFrom}&dateTo=${dateTo}`;
    const p = await get(url);
    linhas.push(...(p.results ?? [])); next = p.next ?? null;
  } while (next && ++paginas < 100);
  return linhas;
}

const hoje = new Date();
const dateTo = hoje.toISOString().slice(0, 10);
// Períodos tentados, do maior para o menor: o plano pessoal pode limitar quanto tempo para trás dá para ler
const iso = d => d.toISOString().slice(0, 10);
const opcoesDeInicio = [...new Set([
  ...[MESES_PARA_TRAS, 3, 2].filter(n => n <= MESES_PARA_TRAS).map(n => iso(new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - n, 1)))),
  iso(new Date(hoje.getTime() - 89 * 864e5)), iso(new Date(hoje.getTime() - 59 * 864e5)),
])];
let dateFrom = opcoesDeInicio[0];
async function transacoesComRecuo(accountId) {
  while (true) {
    try { return await transacoes(accountId, dateFrom, dateTo); }
    catch (e) {
      const proxima = opcoesDeInicio[opcoesDeInicio.indexOf(dateFrom) + 1];
      if (e.status !== 400 || !proxima) throw e;
      console.log(`  período a partir de ${dateFrom} recusado (${e.message}); tentando a partir de ${proxima}`);
      dateFrom = proxima;
    }
  }
}

const contas = [], faturas = [], movimentos = [];
for (const [i, itemId] of itens.entries()) {
  const item = await get('/items/' + encodeURIComponent(itemId));
  const brutas = (await get('/accounts?itemId=' + encodeURIComponent(itemId))).results ?? [];
  const bancoDoItem = brutas.map(bancoDaConta).find(Boolean) || null;
  console.log(`Banco ${i + 1}: status ${item.status}, ${brutas.length} conta(s)`);
  for (const bruta of brutas) {
    const conta = converterConta(bruta, bancoDoItem);
    conta.statusItem = item.status || null;
    contas.push(conta);
    const txs = await transacoesComRecuo(bruta.id);
    movimentos.push(...txs.map(t => converterMovimento(t, conta)));
    if (conta.tipo === 'cartao') {
      const fs = (await get('/bills?accountId=' + encodeURIComponent(bruta.id))).results ?? [];
      faturas.push(...fs.map(f => converterFatura(f, conta.id)));
    }
    console.log(`  ${conta.tipo}: ${txs.length} movimento(s)` + (conta.tipo === 'cartao' ? `, ${faturas.filter(f => f.conta === conta.id).length} fatura(s) fechada(s)` : ''));
  }
}

// ── Firestore ──
const deps = env.DEPS_DIR || path.resolve('.');
const require = createRequire(path.join(deps, 'package.json'));
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');

const contaServico = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
initializeApp({ credential: cert(contaServico) });
const db = getFirestore();
let uid;
try { uid = (await getAuth().getUserByEmail(env.APP_USER_EMAIL.trim())).uid; }
catch { falhar('Não achei a conta do app com o e-mail de APP_USER_EMAIL.'); }
console.log('::add-mask::' + uid);

const base = db.collection('usuarios').doc(uid);
const lote = db.batch();
const atualizadoEm = new Date().toISOString();
lote.set(base.collection('banco').doc('resumo'), {
  json: JSON.stringify({ atualizadoEm, desde: dateFrom, contas, faturas }),
  atualizadoEm: FieldValue.serverTimestamp(),
});
const meses = porMes(movimentos);
let gravados = 0, apagados = 0;
for (const mes of mesesEntre(dateFrom, dateTo)) {
  const ref = base.collection('banco_mov').doc(mes);
  if (meses[mes]?.length) { lote.set(ref, { json: JSON.stringify(meses[mes]), atualizadoEm: FieldValue.serverTimestamp() }); gravados++; }
  else { lote.delete(ref); apagados++; }
}
await lote.commit();
console.log(`Firestore: resumo + ${gravados} mês(es) gravado(s), ${apagados} vazio(s). Total: ${movimentos.length} movimento(s), ${faturas.length} fatura(s).`);
