// Testes de ponta a ponta: abrem o app (servido pelo emulador do Firebase Hosting)
// num Chromium sem tela e usam ele de verdade, com login e Firestore emulados.
// Rodar com:  npm test   (sobe os emuladores automaticamente)
const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { chromium } = require('playwright');

const APP = 'http://localhost:5000/';
let browser, ctx, page, jsErrors, externas, nativos;

// CHROMIUM_PATH: opcional, para usar um Chromium já instalado em vez do baixado pelo Playwright
before(async () => { browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await browser.close(); });

async function novoAparelho() {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const ext = [];
  // Nenhuma requisição pode sair para a internet (fontes, CDNs…): só o próprio app e os emuladores
  await c.route(u => !['localhost', '127.0.0.1'].includes(u.hostname), r => { ext.push(r.request().url()); r.abort(); });
  const p = await c.newPage();
  const errs = [], dlg = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('dialog', d => { dlg.push(d.message()); d.accept(); });   // janelas nativas não deveriam aparecer
  await p.goto(APP);
  return { c, p, errs, ext, dlg };
}

beforeEach(async () => {
  ({ c: ctx, p: page, errs: jsErrors, ext: externas, dlg: nativos } = await novoAparelho());
});
afterEach(async () => {
  await ctx.close();
  assert.deepEqual(nativos, [], 'apareceu janela nativa do navegador (use confirmar()/avisar())');
});

const wait = (ms, p = page) => p.waitForTimeout(ms);
const pronto = (p = page) => p.waitForFunction(() => typeof _appIniciado !== 'undefined' && _appIniciado, null, { timeout: 15000 });
const sincronizado = (p = page) => p.waitForFunction(() => window.Nuvem && Nuvem.pendentes === 0, null, { timeout: 15000 });
async function reload(p = page) { await sincronizado(p); await p.reload(); await pronto(p); }
// Clica no botão principal (ou cancelar) do diálogo do app
async function responderDialogo(p = page, botao = '#dialogoOk') {
  await p.waitForSelector('#dialogoApp.visivel');
  await p.click(botao);
  await p.waitForSelector('#dialogoApp:not(.visivel)', { state: 'attached' });
}
const emailNovo = () => `teste-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@exemplo.com`;

async function cadastrar(p = page, email = emailNovo(), senha = 'senha123') {
  await p.waitForSelector('#loginForm', { state: 'visible' });
  await p.click('#loginTrocaModo');               // → modo "Criar conta"
  await p.fill('#loginEmail', email);
  await p.fill('#loginSenha', senha);
  await p.fill('#loginSenha2', senha);
  await p.click('#loginBotao');
  await pronto(p);
  return { email, senha };
}
async function entrar(p, email, senha) {
  await p.waitForSelector('#loginForm', { state: 'visible' });
  await p.fill('#loginEmail', email);
  await p.fill('#loginSenha', senha);
  await p.click('#loginBotao');
  await pronto(p);
}

const today = () => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth(), date: d.toISOString().slice(0, 10) }; };
const tx = (o) => { const { y, m, date } = today(); return { id: Math.random(), amount: 10, date, category: 'Outros', type: 'expense', recurrence: 'once', year: y, month: m, desc: 'x', ...o }; };
const fixa = (o) => { const { y, m } = today(); return { id: Math.random(), amount: 100, category: 'Outros', type: 'expense', recurrence: 'fixed', day: 10, active: true, valueType: 'fixed', createdYear: y, createdMonth: m, desc: 'fixa', ...o }; };

// Grava dados direto no estado do app, espera sincronizar e recarrega
async function seed({ txs = [], recs = [], cats } = {}) {
  await page.evaluate(async ({ txs, recs, cats }) => {
    transactions.push(...txs); recurrents.push(...recs);
    if (cats) customCategories.expense.push(...cats);
    await save(); await saveCategories();
  }, { txs, recs, cats });
  await reload();
}

// ─── Login ────────────────────────────────────────────────────────

test('sem login mostra a tela de entrada; cadastro abre o app', async () => {
  // Ao abrir, mostra o logo de carregamento (sem piscar o formulário) até saber se há login
  await page.waitForSelector('#loginForm', { state: 'visible' });
  await cadastrar();
  assert.ok(!(await page.isVisible('#loginScreen')));
  await page.evaluate(() => openSettings());
  assert.match(await page.innerText('#contaEmail'), /@exemplo\.com/);
});

test('abertura mostra o logo de carregamento antes de decidir entre login e app', async () => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const p = await c.newPage();
  // Atrasa o módulo da nuvem para dar tempo de ver a tela de carregamento
  await p.route('**/js/nuvem.mjs', r => new Promise(ok => setTimeout(ok, 1500)).then(() => r.continue()));
  await p.goto(APP, { waitUntil: 'commit' });
  await p.waitForSelector('.login-carregando-logo', { state: 'visible', timeout: 1000 });
  assert.ok(!(await p.isVisible('#loginForm')));
  await p.waitForSelector('#loginForm', { state: 'visible' });
  assert.ok(!(await p.isVisible('.login-carregando-logo')));
  await c.close();
});

test('erros de login aparecem em português', async () => {
  const conta = await cadastrar();
  await page.evaluate(() => { sairDaConta(); }); await responderDialogo();
  await page.waitForSelector('#loginForm', { state: 'visible' });
  await page.fill('#loginEmail', conta.email);
  await page.fill('#loginSenha', 'senhaErrada');
  await page.click('#loginBotao');
  await page.waitForFunction(() => document.getElementById('loginErro').textContent.length > 0);
  assert.equal(await page.innerText('#loginErro'), 'E-mail ou senha incorretos.');
  // cadastro com senhas diferentes
  await page.click('#loginTrocaModo');
  await page.fill('#loginSenha', 'abcdef'); await page.fill('#loginSenha2', 'abcdeg');
  await page.click('#loginBotao');
  assert.equal(await page.innerText('#loginErro'), 'As senhas não são iguais.');
});

test('continua logado ao reabrir, e sair limpa o aparelho', async () => {
  await cadastrar();
  await seed({ txs: [tx({ desc: 'Persistente' })] });
  assert.equal(await page.evaluate(() => transactions[0].desc), 'Persistente');
  await page.evaluate(() => localStorage.setItem(KEYS.pinHash, 'x'));
  await page.evaluate(() => { sairDaConta(); }); await responderDialogo();
  await page.waitForSelector('#loginForm', { state: 'visible' });
  assert.equal(await page.evaluate(() => localStorage.getItem(KEYS.pinHash)), null);
  assert.equal(await page.evaluate(() => typeof transactions === 'undefined' ? 0 : transactions.length), 0);
});

// ─── Nuvem ────────────────────────────────────────────────────────

test('dados aparecem em outro aparelho com a mesma conta', async () => {
  const conta = await cadastrar();
  await seed({ txs: [tx({ desc: 'Lançado no celular', amount: 42 })], recs: [fixa({ desc: 'Aluguel' })], cats: [{ name: 'Pets', icon: '🐶' }] });
  const outro = await novoAparelho();
  await entrar(outro.p, conta.email, conta.senha);
  const dados = await outro.p.evaluate(() => ({ tx: transactions.map(t => t.desc), rec: recurrents.map(r => r.desc), cats: customCategories.expense.map(c => c.name) }));
  assert.deepEqual(dados, { tx: ['Lançado no celular'], rec: ['Aluguel'], cats: ['Pets'] });
  await outro.c.close();
});

// Parcelas anteriores à inicial (ex.: lançar "3/10") ficam com year/month = -1. Antes iam para um
// documento "-1-00", recusado pelas regras: sumiam no outro aparelho. Vale também para backups do APK.
test('parcelas já pagas (ano -1) e datas estranhas sincronizam', async () => {
  const conta = await cadastrar();
  await seed({ txs: [
    tx({ desc: 'Parcela 1/3', recurrence: 'installment', installId: 9, parcel: 1, totalParcels: 3, paid: true, year: -1, month: -1, date: '1970-01-01' }),
    tx({ desc: 'Sem ano', year: undefined, month: undefined, date: 'lixo' }),
    tx({ desc: 'Normal' }),
  ] });
  assert.equal(await page.evaluate(() => Nuvem.pendentes), 0);
  const outro = await novoAparelho();
  await entrar(outro.p, conta.email, conta.senha);
  assert.deepEqual((await outro.p.evaluate(() => transactions.map(t => t.desc))).sort(), ['Normal', 'Parcela 1/3', 'Sem ano']);
  await outro.c.close();
});

test('outra conta não vê os dados', async () => {
  await cadastrar();
  await seed({ txs: [tx({ desc: 'Segredo' })] });
  const outro = await novoAparelho();
  await cadastrar(outro.p);
  assert.equal(await outro.p.evaluate(() => transactions.length), 0);
  await outro.c.close();
});

test('transações de meses diferentes ficam em documentos separados e excluir sincroniza', async () => {
  const conta = await cadastrar();
  await seed({ txs: [tx({ desc: 'Nov', year: 2026, month: 10, date: '2026-11-05' }), tx({ desc: 'Dez', year: 2026, month: 11, date: '2026-12-05' })] });
  await page.evaluate(async () => { transactions = transactions.filter(t => t.desc !== 'Nov'); await save(); });
  await sincronizado();
  const outro = await novoAparelho();
  await entrar(outro.p, conta.email, conta.senha);
  assert.deepEqual(await outro.p.evaluate(() => transactions.map(t => t.desc)), ['Dez']);
  await outro.c.close();
});

test('funciona offline: abre, lança, e sincroniza ao voltar a internet', async () => {
  const conta = await cadastrar();
  await seed({ txs: [tx({ desc: 'Antes' })] });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await reload();                                    // garante o service worker controlando a página
  await ctx.setOffline(true);
  await page.reload(); await pronto();               // abre sem internet
  assert.deepEqual(await page.evaluate(() => transactions.map(t => t.desc)), ['Antes']);
  await page.evaluate(async () => { transactions.push({ ...transactions[0], id: 999, desc: 'Offline' }); await save(); });
  await page.waitForFunction(() => document.getElementById('syncIndicator').textContent.includes('offline'));
  await ctx.setOffline(false);
  await sincronizado();
  const outro = await novoAparelho();
  await entrar(outro.p, conta.email, conta.senha);
  assert.deepEqual((await outro.p.evaluate(() => transactions.map(t => t.desc))).sort(), ['Antes', 'Offline']);
  await outro.c.close();
});

// ─── App ──────────────────────────────────────────────────────────

test('abre sem erros, com gráficos, e sem acessar sites externos', async () => {
  await cadastrar();
  await seed({ txs: [tx({ type: 'income', amount: 1000, category: 'Salário' }), tx({ amount: 50 })] });
  assert.ok(await page.evaluate(() => Object.keys(Chart.instances).length) >= 3);
  for (const i of [1, 2, 3, 4, 5]) { await page.click(`.tabs button:nth-child(${i})`); await wait(150); }
  assert.deepEqual(jsErrors, []);
  assert.deepEqual(externas, []);
});

test('lançar pelo formulário: única, fixa e parcelada, e persistir', async () => {
  await cadastrar();
  const { date } = today();
  async function add({ type, rec, desc, amount, parcels }) {
    await page.click('.tabs button:nth-child(2)');
    await page.click(type === 'income' ? '#btnIncome' : '#btnExpense');
    await page.click(`label[for="rec-${rec}"]`);
    await page.fill('#desc', desc);
    if (rec === 'fixed') { await page.fill('#amountFixed', String(amount)); await page.fill('#dayOfMonth', '10'); }
    else { await page.fill('#amount', String(amount)); await page.fill('#date', date); }
    if (rec === 'installment') await page.fill('#installmentTotal', String(parcels));
    await page.click('#categoryBtn');
    await page.click('#categoryDropdown .custom-select-option >> nth=0');
    await page.click('.btn-add');
    await wait(200);
  }
  await add({ type: 'income', rec: 'once', desc: 'Salário', amount: 5000 });
  await add({ type: 'expense', rec: 'once', desc: 'Mercado', amount: 350.5 });
  await add({ type: 'expense', rec: 'fixed', desc: 'Aluguel', amount: 1500 });
  await add({ type: 'expense', rec: 'installment', desc: 'TV', amount: 200, parcels: 10 });
  await reload();
  assert.deepEqual(await page.evaluate(() => ({ tx: transactions.length, rec: recurrents.length })), { tx: 12, rec: 1 });
  assert.ok((await page.innerText('#tab-lancamentos')).includes('Mercado'));
});

test('projeção do mês não conta despesa fixa duas vezes', async () => {
  await cadastrar();
  const f = fixa({ amount: 1500, desc: 'Aluguel' });
  await seed({ txs: [tx({ type: 'income', amount: 5000 }), tx({ amount: 350.5 })], recs: [f] });
  const saldo = () => page.innerText('#projecaoSaldo');
  const lista = () => page.innerText('#projecaoList');
  assert.match(await saldo(), /3\.149,50/);
  assert.match(await lista(), /Despesas lançadas\s+R\$\s*350,50/);
  assert.match(await lista(), /Despesas pendentes\s+R\$\s*1\.500,00/);
  const { y, m } = today();
  await seed({ txs: [tx({ recId: f.id, amount: 1500, recurrence: 'fixed', date: `${y}-${String(m + 1).padStart(2, '0')}-10` })] });
  assert.match(await saldo(), /3\.149,50/);
  assert.match(await lista(), /Despesas pendentes\s+R\$\s*0,00/);
});

test('receita futura não confirmada fica fora do saldo, mas aparece em A Receber', async () => {
  await cadastrar();
  await seed({ txs: [tx({ type: 'income', amount: 1000, desc: 'Salário' }), tx({ type: 'income', amount: 777, desc: 'Freela futuro', futura: true, category: 'Salário' })] });
  assert.deepEqual(await page.evaluate(() => getMonthTransactions().map(t => t.desc)), ['Salário']);
  assert.deepEqual((await page.evaluate(() => getMonthTransactionsIncludingFutura().map(t => t.desc))).sort(), ['Freela futuro', 'Salário']);
  await page.click('#abaMais'); await page.click('#maisReceber'); await wait(200);
  assert.ok((await page.innerText('#tab-futuras')).includes('Freela futuro'));
  assert.equal(await page.textContent('#abaMais span'), 'A receber');
  assert.equal(await page.isVisible('#menuMais'), false);
});

test('exporta CSV e backup', async () => {
  await cadastrar();
  await seed({ txs: [tx({ desc: 'Café', amount: 7.5 })] });
  for (const fn of ['exportCSV', 'exportBackup']) {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(f => window[f](), fn)]);
    const file = path.join(os.tmpdir(), dl.suggestedFilename());
    await dl.saveAs(file);
    assert.ok(fs.readFileSync(file, 'utf8').includes('Café'), fn);
  }
});

test('PIN: guarda hash, recusa errado, aceita certo, migra formato antigo', async () => {
  await cadastrar();
  const type = async pin => { for (const k of pin) await page.evaluate(k => pinKeyPress(k), k); await wait(900); };
  const locked = () => page.evaluate(() => document.getElementById('pinLockScreen').classList.contains('visible'));
  await page.evaluate(() => showPinLock('set'));
  await type('1234'); await type('1234');
  const ls = await page.evaluate(() => ({ plain: localStorage.getItem(KEYS.pinLegacy), hash: localStorage.getItem(KEYS.pinHash) }));
  assert.equal(ls.plain, null);
  assert.match(ls.hash, /^[0-9a-f]{64}$/);
  await reload(); assert.ok(await locked());
  await type('0000'); assert.ok(await locked());
  await type('1234'); assert.ok(!(await locked()));
  await page.evaluate(() => { localStorage.removeItem(KEYS.pinHash); localStorage.removeItem(KEYS.pinSalt); localStorage.setItem(KEYS.pinLegacy, '4321'); });
  await reload(); await type('4321');
  assert.ok(!(await locked()));
  assert.equal(await page.evaluate(() => localStorage.getItem(KEYS.pinLegacy)), null);
});

test('texto com HTML/código não é executado e aparece literal', async () => {
  await cadastrar();
  const evil = '<img src=x onerror="window.__pwned=1">';
  await seed({
    cats: [{ name: 'Cat ' + evil, icon: evil }],
    txs: [tx({ desc: 'D ' + evil, note: 'N ' + evil, category: 'Cat ' + evil })],
    recs: [fixa({ desc: 'F ' + evil, category: 'Cat ' + evil })],
  });
  for (const i of [1, 2, 3, 4, 5]) { await page.click(`.tabs button:nth-child(${i})`); await wait(150); }
  await page.click('.tabs button:nth-child(2)'); await page.click('#btnExpense'); await page.click('#categoryBtn'); await wait(200);
  assert.ok(!(await page.evaluate(() => window.__pwned)));
  assert.ok((await page.innerText('#tab-lancamentos')).includes('D <img src=x'));
});

test("categoria com apóstrofo pode ser excluída", async () => {
  await cadastrar();
  await seed({ cats: [{ name: "Pão d'água", icon: '🍞' }] });
  await page.click('.tabs button:nth-child(2)'); await page.click('#btnExpense'); await page.click('#categoryBtn'); await wait(200);
  await page.locator('#categoryDropdown .custom-select-option', { hasText: "Pão d'água" }).locator('.cat-del-act').click();
  await wait(200);
  assert.ok(await page.evaluate(() => !customCategories.expense.some(c => c.name === "Pão d'água")));
});

test('restaurar backup envia para a nuvem, mantém recorrências e dá para desfazer', async () => {
  const conta = await cadastrar();
  await seed({ txs: [tx({ desc: 'Original' })], recs: [fixa({ desc: 'Fixa original' })] });
  const bk = { version: 1, exportedAt: new Date().toISOString(),
    transactions: [tx({ desc: 'Do backup' })], recurrents: [fixa({ desc: 'Internet' })],
    customCategories: { income: [], expense: [] }, pagamentos: {}, futurasConf: {}, dismissedBanners: [] };
  const file = path.join(os.tmpdir(), 'backup-teste.json');
  fs.writeFileSync(file, JSON.stringify(bk));
  await page.evaluate(() => openSettings());
  await page.setInputFiles('input[type=file][accept=".json"]', file); await responderDialogo(); await wait(500);
  await reload();
  assert.deepEqual(await page.evaluate(() => recurrents.map(r => r.desc)), ['Internet']);
  // o backup restaurado está na nuvem: outro aparelho vê
  const outro = await novoAparelho();
  await entrar(outro.p, conta.email, conta.senha);
  assert.deepEqual(await outro.p.evaluate(() => transactions.map(t => t.desc)), ['Do backup']);
  await outro.c.close();
  await page.evaluate(() => openSettings()); await wait(200);
  await page.click('#undoRestoreBtn'); await responderDialogo(); await wait(300); await reload();
  assert.deepEqual(await page.evaluate(() => [transactions[0].desc, recurrents[0].desc]), ['Original', 'Fixa original']);
});

test('apagar tudo pode ser desfeito', async () => {
  await cadastrar();
  await seed({ txs: [tx({ desc: 'Guardar' })] });
  await page.evaluate(() => { resetAllData(); }); await responderDialogo(); await wait(300); await reload();
  assert.equal(await page.evaluate(() => transactions.length), 0);
  await page.evaluate(() => openSettings()); await wait(200);
  await page.click('#undoRestoreBtn'); await responderDialogo(); await wait(300); await reload();
  assert.equal(await page.evaluate(() => transactions[0].desc), 'Guardar');
});

// ─── Orçamento por categoria ──────────────────────────────────────

test('orçamento: define limite, mostra progresso, avisa em 80% e ao estourar, sincroniza', async () => {
  const conta = await cadastrar();
  await seed({ txs: [tx({ desc: 'Mercado', amount: 70, category: 'Outros' })] });
  // Sem limites: mostra o convite para definir
  assert.ok(await page.isVisible('#orcamentoVazio'));
  await page.click('#orcamentoCard .orc-editar');
  const campo = page.locator('.orc-campo', { hasText: 'Outros' }).locator('input');
  await campo.fill('100');
  await page.click('#orcamentoSalvar');
  // Definir o limite não dispara aviso; o quadro mostra 70%
  await wait(200);
  assert.equal(await page.isVisible('#dialogoApp.visivel'), false);
  assert.match(await page.innerText('#orcamentoLista'), /70%[\s\S]*R\$\s?70,00 de R\$\s?100,00/);

  // Lançar mais 15 → 85%: aviso de "quase no limite"
  await page.evaluate(async () => { transactions.push({ id: 1, desc: 'Padaria', amount: 15, category: 'Outros', type: 'expense', recurrence: 'once',
    year: currentDate.getFullYear(), month: currentDate.getMonth(), date: new Date().toISOString().slice(0, 10) }); await save(); await updateAll(); });
  await page.waitForSelector('#dialogoApp.visivel');
  assert.match(await page.innerText('#dialogoTitulo'), /quase no limite/);
  await responderDialogo();
  // Mais 30 → 115%: "estourado"; trocar de mês e voltar não repete o aviso
  await page.evaluate(async () => { transactions.push({ id: 2, desc: 'Feira', amount: 30, category: 'Outros', type: 'expense', recurrence: 'once',
    year: currentDate.getFullYear(), month: currentDate.getMonth(), date: new Date().toISOString().slice(0, 10) }); await save(); await updateAll(); });
  await page.waitForSelector('#dialogoApp.visivel');
  assert.match(await page.innerText('#dialogoTitulo'), /estourado/);
  await responderDialogo();
  await page.evaluate(async () => { await changeMonth(-1); await changeMonth(1); });
  await wait(200);
  assert.equal(await page.isVisible('#dialogoApp.visivel'), false);
  assert.match(await page.innerText('#orcamentoBadge'), /1 estourado/i);

  // Outro aparelho vê o mesmo limite (salvo na nuvem) e o backup inclui os orçamentos
  await sincronizado();
  const outro = await novoAparelho();
  await entrar(outro.p, conta.email, conta.senha);
  assert.deepEqual(await outro.p.evaluate(() => orcamentos), { Outros: 100 });
  assert.deepEqual(await outro.p.evaluate(() => buildBackupObject().orcamentos), { Outros: 100 });
  await outro.c.close();
});

// Lê direto do emulador do Firestore, ignorando as regras ("Bearer owner")
async function docsNaNuvem(uid) {
  const base = `http://localhost:8080/v1/projects/demo-controle-gastos/databases/(default)/documents/usuarios/${uid}`;
  let total = 0;
  for (const sub of ['meses', 'dados', 'banco', 'banco_mov']) {
    const r = await fetch(`${base}/${sub}`, { headers: { Authorization: 'Bearer owner' } });
    total += ((await r.json()).documents || []).length;
  }
  return total;
}

// Grava direto no emulador (como a sincronização do banco faz, com credencial de administrador)
async function gravarComoAdmin(caminho, campos) {
  const url = `http://localhost:8080/v1/projects/demo-controle-gastos/databases/(default)/documents/${caminho}`;
  const fields = Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, { stringValue: v }]));
  const r = await fetch(url, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields }) });
  assert.equal(r.status, 200);
}

test('dados do banco gravados pela sincronização chegam ao app (só leitura)', async () => {
  await cadastrar();
  const uid = await page.evaluate(() => Nuvem.uid);
  await gravarComoAdmin(`usuarios/${uid}/banco/resumo`, { json: JSON.stringify({ atualizadoEm: 'x', contas: [{ id: 'c1', tipo: 'cartao', nome: 'Cartão X' }], faturas: [] }) });
  await gravarComoAdmin(`usuarios/${uid}/banco_mov/2026-12`, { json: JSON.stringify([{ id: 'm1', valor: -10 }, { id: 'm2', valor: 20 }]) });
  await reload();
  const b = await page.evaluate(() => ({ contas: Nuvem.banco.resumo?.contas?.length, movs: Nuvem.banco.movimentos.length }));
  assert.deepEqual(b, { contas: 1, movs: 2 });
});

test('Carteira: cartão com faturas (fechada e atual) e conta corrente do mês', async () => {
  await cadastrar();
  const uid = await page.evaluate(() => Nuvem.uid);
  const mes = await page.evaluate(() => currentMonthKey());
  const evil = '<img src=x onerror="window.__pwned=1">';
  const resumo = {
    atualizadoEm: new Date().toISOString(), desde: mes + '-01',
    contas: [
      { id: 'k1', tipo: 'cartao', nome: 'Ultravioleta', banco: 'Nubank', final: '1234', bandeira: 'MASTERCARD', limite: 5000, disponivel: 3800, fechamento: '2099-01-05', vencimento: '2099-01-12' },
      { id: 'cc', tipo: 'conta', nome: 'Conta corrente', banco: 'Nubank', saldo: 1500.5 },
    ],
    faturas: [{ id: 'f1', conta: 'k1', fechamento: '2099-01-01', vencimento: '2099-01-10', total: 300, minimo: 45, pago: 0 }],
  };
  const movs = [
    { id: 'a', conta: 'k1', tipoConta: 'cartao', data: mes + '-03', desc: 'Mercado ' + evil, valor: 200, cat: 'Groceries', fatura: 'f1' },
    { id: 'b', conta: 'k1', tipoConta: 'cartao', data: mes + '-04', desc: 'Loja parcelada', valor: 100, cat: 'Shopping', fatura: 'f1', parcela: 2, parcelas: 5 },
    { id: 'c', conta: 'k1', tipoConta: 'cartao', data: mes + '-08', desc: 'Compra nova', valor: 80, cat: 'Eating out', fatura: null },
    { id: 'd', conta: 'k1', tipoConta: 'cartao', data: mes + '-09', desc: 'Pagamento recebido', valor: -300, cat: 'Credit card payment', fatura: null, pagFatura: true },
    { id: 'e', conta: 'cc', tipoConta: 'conta', data: mes + '-02', desc: 'Salário', valor: 3000, metodo: 'TEF', cat: 'Salary' },
    { id: 'f', conta: 'cc', tipoConta: 'conta', data: mes + '-05', desc: 'Padaria', valor: -25, metodo: 'PIX', cat: 'Food and drinks' },
    { id: 'g', conta: 'cc', tipoConta: 'conta', data: mes + '-09', desc: 'Pagamento de fatura', valor: -300, metodo: 'OTHER', pagFatura: true },
    { id: 'h', conta: 'cc', tipoConta: 'conta', data: mes + '-10', desc: 'Para minha outra conta', valor: -500, metodo: 'PIX', mesmoTitular: true },
  ];
  await gravarComoAdmin(`usuarios/${uid}/banco/resumo`, { json: JSON.stringify(resumo) });
  await gravarComoAdmin(`usuarios/${uid}/banco_mov/${mes}`, { json: JSON.stringify(movs) });
  await reload();
  await page.click('.tabs button:nth-child(3)'); await wait(250);

  // Abre na fatura fechada que ainda vai vencer
  let txt = await page.innerText('#tab-carteira');
  assert.ok(txt.includes('•••• 1234') && txt.includes('Usado R$ 1.200,00'), txt);
  assert.equal(await page.textContent('.fatura-status'), 'Fechada');
  assert.match(await page.textContent('.fatura-total'), /R\$\s?300,00/);
  assert.ok(txt.includes('2/5') && txt.includes('Mercado'));
  assert.ok(txt.includes('Mercado') && txt.includes('Compras'));   // categoria traduzida (Shopping → Compras)

  // Fatura atual (aberta): compra sem fatura; o pagamento recebido não conta no total
  await page.click('.fatura-chip:last-child'); await wait(150);
  assert.equal(await page.textContent('.fatura-status'), 'Aberta');
  assert.match(await page.textContent('.fatura-total'), /R\$\s?80,00/);
  assert.ok((await page.innerText('#tab-carteira')).includes('Pagamentos recebidos'));

  // Contas: pagamento de fatura e transferência entre suas contas não contam
  await page.click('#carteiraSeletor [data-aba="contas"]'); await wait(150);
  txt = await page.innerText('#tab-carteira');
  assert.ok(txt.includes('1.500,50'), txt);
  assert.match(await page.textContent('.conta-resumo .entrada'), /3\.000,00/);
  assert.match(await page.textContent('.conta-resumo .saida'), /25,00/);
  assert.equal(await page.locator('#tab-carteira .mov.fora').count(), 2);
  assert.ok(!(await page.evaluate(() => window.__pwned)));
});

test('saudação acompanha a hora do dia', async () => {
  await cadastrar();
  const r = await page.evaluate(() => [0, 4, 5, 11, 12, 17, 18, 23].map(saudacaoDaHora));
  assert.deepEqual(r, ['Boa noite', 'Boa noite', 'Bom dia', 'Bom dia', 'Boa tarde', 'Boa tarde', 'Boa noite', 'Boa noite']);
  const agora = await page.evaluate(() => saudacaoDaHora(new Date().getHours()));
  assert.equal(await page.textContent('#saudacao'), agora);
});

test('desativar uma fixa mantém os meses até o atual e para só daqui para frente', async () => {
  await cadastrar();
  const { y, m } = today();
  const ini = new Date(y, m - 2, 1);
  const f = fixa({ desc: 'Nubank PF', createdYear: ini.getFullYear(), createdMonth: ini.getMonth() });
  await seed({ recs: [f] });
  await page.evaluate(id => toggleRecurrent(id, false), f.id);
  const mostra = (dy, dm) => page.evaluate(([dy, dm]) => {
    const d = new Date(new Date().getFullYear(), new Date().getMonth() + dm, 1);
    return _noMes(d.getFullYear(), d.getMonth(), () => getMonthTransactions().filter(t => t.desc === 'Nubank PF' && !t.inactive).length);
  }, [dy, dm]);
  assert.equal(await mostra(0, -2), 1, 'mês antigo continua contando');
  assert.equal(await mostra(0, 0), 1, 'mês atual continua contando');
  assert.equal(await mostra(0, 1), 0, 'mês seguinte não tem mais');
  assert.ok((await page.textContent('#tab-recorrentes')).includes('desativada a partir de'));
  // Reativar volta a valer
  await page.evaluate(id => toggleRecurrent(id, true), f.id);
  assert.equal(await mostra(0, 1), 1);
});

test('excluir uma fixa nunca apaga o histórico (pela aba Fixas ou pela lista)', async () => {
  await cadastrar();
  const { y, m } = today();
  const ini = new Date(y, m - 2, 1);
  const a = fixa({ desc: 'Pela aba', createdYear: ini.getFullYear(), createdMonth: ini.getMonth() });
  const b = fixa({ desc: 'Pela lista', createdYear: ini.getFullYear(), createdMonth: ini.getMonth() });
  await seed({ recs: [a, b] });
  await page.evaluate(([id, y, m]) => { pagamentos[`v-${id}-${y}-${m}`] = true; }, [a.id, ini.getFullYear(), ini.getMonth()]);
  const conta = desc => page.evaluate(desc => [-2, -1, 0, 1].map(dm => {
    const d = new Date(new Date().getFullYear(), new Date().getMonth() + dm, 1);
    return _noMes(d.getFullYear(), d.getMonth(), () => getMonthTransactions().filter(t => t.desc === desc).length);
  }), desc);

  // Aba Fixas
  await page.evaluate(id => deleteRecurrent(id), a.id);
  assert.equal(await page.locator('#confirmRecModal button').count(), 2, 'só Excluir e Cancelar');
  await page.click('#excluirFixaManter'); await wait(200);
  assert.deepEqual(await conta('Pela aba'), [1, 1, 1, 0]);
  const pago = await page.evaluate(([y, m]) => _noMes(y, m, () => estaPaga(getMonthTransactions().find(t => t.desc === 'Pela aba'))), [ini.getFullYear(), ini.getMonth()]);
  assert.equal(pago, true, 'o pago do mês antigo foi mantido');

  // Lista de lançamentos ("Excluir definitivamente" num mês da fixa)
  await page.evaluate(id => deleteTransaction(`v-${id}-${new Date().getFullYear()}-${new Date().getMonth()}`), b.id);
  await page.click('#confirmExcluirTodos'); await wait(200);
  assert.deepEqual(await conta('Pela lista'), [1, 1, 1, 0]);

  await reload();
  assert.deepEqual(await conta('Pela aba'), [1, 1, 1, 0]);
  assert.deepEqual(await conta('Pela lista'), [1, 1, 1, 0]);
  assert.equal(await page.evaluate(() => recurrents.length), 0);
});

test('fatura do cartão (banco) entra no saldo e no A pagar; compras entram nos gráficos', async () => {
  await cadastrar();
  const uid = await page.evaluate(() => Nuvem.uid);
  const resumo = {
    atualizadoEm: new Date().toISOString(), desde: '2098-10-01',
    contas: [{ id: 'k1', tipo: 'cartao', nome: 'Ultravioleta', banco: 'Nubank', final: '1234', limite: 5000, disponivel: 4000, fechamento: '2099-02-03', vencimento: '2099-02-10' }],
    faturas: [
      { id: 'f0', conta: 'k1', fechamento: '2026-11-03', vencimento: '2026-11-10', total: 999, pago: 999 },   // antes de 2027: ignorada
      { id: 'f3', conta: 'k1', fechamento: '2098-12-03', vencimento: '2098-12-10', total: 50, pago: 50 },
      { id: 'f1', conta: 'k1', fechamento: '2099-01-03', vencimento: '2099-01-10', total: 300, pago: 0 },
    ],
  };
  const mv = (id, data, valor, cat, fatura, extra = {}) => ({ id, conta: 'k1', tipoConta: 'cartao', data, desc: 'Compra ' + id, valor, cat, fatura, ...extra });
  const movs = [
    mv('z', '2026-10-20', 999, 'Groceries', 'f0'),
    mv('a', '2098-12-20', 200, 'Groceries', 'f1'), mv('b', '2098-12-21', 100, 'Shopping', 'f1'),
    mv('c', '2099-01-05', 80, 'Eating out', null),
    mv('d', '2099-01-06', -300, 'Credit card payment', null, { pagFatura: true }),
  ];
  await gravarComoAdmin(`usuarios/${uid}/banco/resumo`, { json: JSON.stringify(resumo) });
  await gravarComoAdmin(`usuarios/${uid}/banco_mov/2098-12`, { json: JSON.stringify(movs) });
  await reload();
  const noMes = (y, m) => page.evaluate(async ([y, m]) => { currentDate = new Date(y, m, 1); await updateAll(); }, [y, m]);

  // Janeiro/2099: fatura fechada de 300 no saldo e no A pagar; compras por categoria
  await noMes(2099, 0);
  assert.match(await page.textContent('#expensesAmt'), /300,00/);
  const cats = await page.evaluate(() => Object.fromEntries(getMonthTransactionsPorCategoria().map(t => [t.category, t.amount])));
  assert.deepEqual(cats, { 'Alimentação': 200, 'Outros': 100 });
  await page.click('.tabs button:nth-child(4)'); await wait(200);
  let item = page.locator('#contasList .conta-item', { hasText: 'Fatura Nubank •••• 1234' });
  assert.match(await item.innerText(), /Fatura fechada/);
  await item.locator('.conta-check').click(); await wait(150);
  item = page.locator('#contasList .conta-item', { hasText: 'Fatura Nubank •••• 1234' });
  assert.match(await item.innerText(), /Paga por você/);
  assert.match(await page.textContent('#contasPagas'), /300,00/);

  // No histórico aparece, mas sem editar/excluir
  await page.click('.tabs button:nth-child(2)'); await wait(150);
  const linha = page.locator('#transactionList .transaction-item', { hasText: 'Fatura Nubank' });
  assert.equal(await linha.locator('.btn-edit').count(), 0);

  // Fevereiro: prévia da fatura aberta (o pagamento recebido no cartão não conta)
  await noMes(2099, 1);
  await page.click('.tabs button:nth-child(4)'); await wait(150);
  item = page.locator('#contasList .conta-item', { hasText: 'Fatura Nubank' });
  assert.match(await item.innerText(), /Prévia/);
  assert.match(await item.innerText(), /80,00/);

  // Dezembro/2098: paga pelo banco, não dá para desmarcar
  await noMes(2098, 11);
  item = page.locator('#contasList .conta-item', { hasText: 'Fatura Nubank' });
  assert.match(await item.innerText(), /Paga pelo banco/);
  assert.equal(await item.locator('.conta-check').isDisabled(), true);

  // Antes de 2027 nada do banco entra
  await noMes(2026, 10);
  assert.equal(await page.evaluate(() => getMonthTransactions().filter(t => t.isBanco).length + getMonthTransactionsPorCategoria().filter(t => t.isBanco).length), 0);
});

test('Carteira sem banco conectado mostra aviso', async () => {
  await cadastrar();
  await page.click('.tabs button:nth-child(3)'); await wait(200);
  assert.ok((await page.innerText('#tab-carteira')).includes('Nenhum banco conectado'));
});

test('excluir minha conta: senha errada não apaga nada; senha certa apaga dados e login', async () => {
  const conta = await cadastrar();
  await seed({ txs: [tx({ desc: 'vai sumir' })], recs: [fixa()] });
  const uid = await page.evaluate(() => Nuvem.uid);
  await gravarComoAdmin(`usuarios/${uid}/banco/resumo`, { json: '{}' });
  await gravarComoAdmin(`usuarios/${uid}/banco_mov/2026-12`, { json: '[]' });
  assert.ok(await docsNaNuvem(uid) >= 4);

  await page.evaluate(() => openSettings()); await wait(200);
  // Cancelar no primeiro aviso não faz nada
  await page.click('#excluirContaBtn');
  await responderDialogo(page, '#dialogoCancelar');
  // Senha errada
  await page.click('#excluirContaBtn');
  await page.waitForSelector('#dialogoApp.visivel');
  await page.click('#dialogoOk');                       // o pedido de senha abre em seguida
  await page.waitForSelector('#dialogoSenha', { state: 'visible' });
  await page.fill('#dialogoSenha', 'errada999');
  await page.click('#dialogoOk');
  await page.waitForFunction(() => document.getElementById('dialogoMensagem').textContent === 'Senha incorreta.');
  await responderDialogo(page);
  assert.ok(await docsNaNuvem(uid) >= 2, 'senha errada não pode apagar nada');
  assert.equal(await page.isVisible('#loginScreen'), false);

  // Senha certa (Enter no campo confirma)
  await page.click('#excluirContaBtn');
  await page.waitForSelector('#dialogoApp.visivel');
  await page.click('#dialogoOk');                       // o pedido de senha abre em seguida
  await page.waitForSelector('#dialogoSenha', { state: 'visible' });
  await page.fill('#dialogoSenha', conta.senha);
  await page.press('#dialogoSenha', 'Enter');
  await page.waitForSelector('#loginForm', { state: 'visible', timeout: 20000 });
  assert.match(await page.innerText('#loginInfo'), /foram excluídos/);
  assert.equal(await docsNaNuvem(uid), 0);
  assert.equal(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('financa_') && k !== 'financa_theme').length), 0);

  // O login não existe mais
  await page.fill('#loginEmail', conta.email);
  await page.fill('#loginSenha', conta.senha);
  await page.click('#loginBotao');
  await page.waitForFunction(() => document.getElementById('loginErro').textContent.length > 0);
  assert.match(await page.innerText('#loginErro'), /incorretos/);
});

test('política de privacidade abre pela tela de login e volta ao app', async () => {
  await page.waitForSelector('#loginForm', { state: 'visible' });
  await page.click('#loginScreen .link-privacidade');
  await page.waitForSelector('h1');
  assert.match(await page.innerText('h1'), /Política de privacidade/);
  assert.match(await page.innerText('main'), /Seus direitos/);
  await page.click('.voltar >> nth=0');
  await page.waitForSelector('#loginForm', { state: 'visible' });
});

test('termos de uso abrem pela tela de login e o aviso de aceite aparece só ao criar conta', async () => {
  await page.waitForSelector('#loginForm', { state: 'visible' });
  assert.equal(await page.isVisible('#loginAceite'), false);
  await page.click('#loginTrocaModo');
  assert.equal(await page.isVisible('#loginAceite'), true);
  await page.click('#loginTrocaModo');
  assert.equal(await page.isVisible('#loginAceite'), false);
  await page.click('#loginScreen .link-termos');
  await page.waitForSelector('h1');
  assert.match(await page.innerText('h1'), /Termos de uso/);
  assert.match(await page.innerText('main'), /não é instituição financeira/i);
  await page.click('.voltar >> nth=0');
  await page.waitForSelector('#loginForm', { state: 'visible' });
});

test('A pagar: em aberto por vencimento (mais próximo primeiro), pagas continuam no fim', async () => {
  await cadastrar();
  const { y, m } = today();
  const d = dia => `${y}-${String(m + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
  await seed({
    txs: [tx({ desc: 'Dia 27', date: d(27) }), tx({ desc: 'Paga dia 2', date: d(2) }), tx({ desc: 'Dia 5', date: d(5) })],
    recs: [fixa({ desc: 'Fixa dia 17', day: 17 })],
  });
  await page.evaluate(() => { const t = transactions.find(t => t.desc === 'Paga dia 2'); pagamentos[String(t.id)] = true; });
  await page.click('.tabs button:nth-child(4)'); await wait(200);
  const nomes = await page.$$eval('#contasList .conta-desc', els => els.map(e => e.textContent.replace('⚡', '').trim()));
  assert.deepEqual(nomes, ['Dia 5', 'Fixa dia 17', 'Dia 27', 'Paga dia 2']);
});

test('trocar de aba nunca deixa a página mais larga que a tela (sem "tremida")', async () => {
  await cadastrar();
  const larguras = [];
  for (const i of [5, 1, 4, 2, 3, 1, 5]) {
    await page.click(`.tabs button:nth-child(${i})`);
    // mede a largura durante toda a animação de entrada
    larguras.push(await page.evaluate(() => new Promise(ok => {
      let max = 0; const fim = performance.now() + 600;
      (function medir() {
        max = Math.max(max, document.documentElement.scrollWidth - window.innerWidth);
        performance.now() < fim ? requestAnimationFrame(medir) : ok(max);
      })();
    })));
  }
  assert.deepEqual(larguras, larguras.map(() => 0), 'a página ficou mais larga que a tela durante a troca de aba');
});

test('puxar a tela para baixo não recarrega o app (overscroll desligado)', async () => {
  await cadastrar();
  const v = await page.evaluate(() => [getComputedStyle(document.documentElement).overscrollBehaviorY, getComputedStyle(document.body).overscrollBehaviorY]);
  assert.deepEqual(v, ['none', 'none']);
});

// ─── PWA ──────────────────────────────────────────────────────────

test('service worker lista todos os arquivos do app (para abrir offline)', () => {
  const www = path.join(__dirname, '..', 'www');
  const sw = fs.readFileSync(path.join(www, 'sw.js'), 'utf8');
  const lista = [...sw.matchAll(/^\s*'([^']+)',$/gm)].map(m => m[1]).filter(f => f !== './');
  const todos = [];
  (function andar(dir) {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) andar(p);
      else todos.push(path.relative(www, p).split(path.sep).join('/'));
    }
  })(www);
  const precisa = todos.filter(f => f !== 'sw.js' && !f.endsWith('.txt'));
  assert.deepEqual(precisa.filter(f => !lista.includes(f)), [], 'arquivos faltando na lista ARQUIVOS do sw.js');
  assert.deepEqual(lista.filter(f => !todos.includes(f)), [], 'arquivos na lista do sw.js que não existem');
});

test('localhost usa emuladores; endereço publicado usa o projeto real', () => {
  const vm = require('node:vm');
  const codigo = fs.readFileSync(path.join(__dirname, '..', 'www', 'js', 'firebase-config.js'), 'utf8');
  const projeto = host => { const w = {}; vm.runInNewContext(codigo, { window: w, location: { hostname: host } }); return w.FIREBASE_CONFIG.projectId; };
  assert.match(projeto('localhost'), /^demo-/);
  assert.match(projeto('127.0.0.1'), /^demo-/);
  assert.doesNotMatch(projeto('controle-de-gastos-75339.web.app'), /^demo-/);
});

test('diálogos do app: cancelar e Esc não executam a ação; texto não vira HTML', async () => {
  await cadastrar();
  await seed({ txs: [tx({ desc: 'Fica' })] });
  await page.evaluate(() => { resetAllData(); });
  await responderDialogo(page, '#dialogoCancelar');
  await page.evaluate(() => { resetAllData(); });
  await page.waitForSelector('#dialogoApp.visivel'); await page.keyboard.press('Escape');
  await wait(200);
  assert.equal(await page.evaluate(() => transactions.length), 1);
  assert.equal(await page.innerText('#dialogoTitulo'), 'Apagar todos os dados?');
  await page.evaluate(() => { avisar('<b>x</b>'); });
  assert.equal(await page.innerText('#dialogoMensagem'), '<b>x</b>');
  await responderDialogo();
});
