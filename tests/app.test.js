// Testes de ponta a ponta: abrem www/index.html num Chromium sem tela e usam o app.
// Rodar:  npm install  →  npx playwright install chromium  →  npm test
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { chromium } = require('playwright');

const APP = 'file://' + path.join(__dirname, '..', 'www', 'index.html');
let browser, ctx, page, jsErrors;

before(async () => { browser = await chromium.launch(); });
after(async () => { await browser.close(); });

beforeEach(async () => {
  if (ctx) await ctx.close();
  ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await ctx.route(/^https?:/, r => r.abort()); // simula celular sem internet
  page = await ctx.newPage();
  jsErrors = [];
  page.on('pageerror', e => jsErrors.push(e.message));
  page.on('dialog', d => d.accept());           // confirma todos os confirm()/alert()
  await page.goto(APP);
  await page.waitForFunction(() => typeof updateAll === 'function');
});

const wait = ms => page.waitForTimeout(ms);
async function reload() { await page.reload(); await wait(800); }
const today = () => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth(), date: d.toISOString().slice(0, 10) }; };

// Grava dados direto no estado do app e recarrega
async function seed({ txs = [], recs = [], cats } = {}) {
  await page.evaluate(async ({ txs, recs, cats }) => {
    transactions.push(...txs); recurrents.push(...recs);
    if (cats) customCategories.expense.push(...cats);
    await save(); await saveCategories();
  }, { txs, recs, cats });
  await reload();
}
const tx = (o) => { const { y, m, date } = today(); return { id: Math.random(), amount: 10, date, category: 'Outros', type: 'expense', recurrence: 'once', year: y, month: m, desc: 'x', ...o }; };
const fixa = (o) => { const { y, m } = today(); return { id: Math.random(), amount: 100, category: 'Outros', type: 'expense', recurrence: 'fixed', day: 10, active: true, valueType: 'fixed', createdYear: y, createdMonth: m, desc: 'fixa', ...o }; };

test('abre sem internet, sem erros e com os gráficos', async () => {
  await seed({ txs: [tx({ type: 'income', amount: 1000, category: 'Salário' }), tx({ amount: 50 })] });
  const charts = await page.evaluate(() => Object.keys(Chart.instances).length);
  assert.ok(charts >= 3, `esperava gráficos, achei ${charts}`);
  for (const i of [1, 2, 3, 4, 5]) { await page.click(`.tabs button:nth-child(${i})`); await wait(150); }
  assert.deepEqual(jsErrors, []);
});

test('lançar pelo formulário: única, fixa e parcelada, e persistir', async () => {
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
  const st = await page.evaluate(() => ({ tx: transactions.length, rec: recurrents.length }));
  assert.deepEqual(st, { tx: 12, rec: 1 }); // 1 + 1 + 10 parcelas, 1 fixa
  assert.ok((await page.innerText('#tab-lancamentos')).includes('Mercado'));
});

test('projeção do mês não conta despesa fixa duas vezes', async () => {
  const f = fixa({ amount: 1500, desc: 'Aluguel' });
  await seed({ txs: [tx({ type: 'income', amount: 5000 }), tx({ amount: 350.5 })], recs: [f] });
  const saldo = () => page.innerText('#projecaoSaldo');
  const lista = () => page.innerText('#projecaoList');
  assert.match(await saldo(), /3\.149,50/);
  assert.match(await lista(), /Despesas lançadas\s+R\$\s*350,50/);
  assert.match(await lista(), /Despesas pendentes\s+R\$\s*1\.500,00/);
  // depois de lançar o aluguel, o saldo projetado continua o mesmo
  const { y, m } = today();
  await seed({ txs: [tx({ recId: f.id, amount: 1500, recurrence: 'fixed', date: `${y}-${String(m + 1).padStart(2, '0')}-10` })] });
  assert.match(await saldo(), /3\.149,50/);
  assert.match(await lista(), /Despesas pendentes\s+R\$\s*0,00/);
});

test('exporta CSV e backup', async () => {
  await seed({ txs: [tx({ desc: 'Café', amount: 7.5 })] });
  for (const fn of ['exportCSV', 'exportBackup']) {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(f => window[f](), fn)]);
    const file = path.join(os.tmpdir(), dl.suggestedFilename());
    await dl.saveAs(file);
    assert.ok(fs.readFileSync(file, 'utf8').includes('Café'), fn);
  }
});

test('PIN: guarda hash, recusa errado, aceita certo, migra formato antigo', async () => {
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
  // formato antigo (texto puro) continua funcionando e é convertido
  await page.evaluate(() => { localStorage.removeItem(KEYS.pinHash); localStorage.removeItem(KEYS.pinSalt); localStorage.setItem(KEYS.pinLegacy, '4321'); });
  await reload(); await type('4321');
  assert.ok(!(await locked()));
  assert.equal(await page.evaluate(() => localStorage.getItem(KEYS.pinLegacy)), null);
});

test('texto com HTML/código não é executado e aparece literal', async () => {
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
  await seed({ cats: [{ name: "Pão d'água", icon: '🍞' }] });
  await page.click('.tabs button:nth-child(2)'); await page.click('#btnExpense'); await page.click('#categoryBtn'); await wait(200);
  await page.locator('#categoryDropdown .custom-select-option', { hasText: "Pão d'água" }).locator('.cat-del-act').click();
  await wait(200);
  assert.ok(await page.evaluate(() => !customCategories.expense.some(c => c.name === "Pão d'água")));
});

test('restaurar backup mantém recorrências após reabrir, e dá para desfazer', async () => {
  await seed({ txs: [tx({ desc: 'Original' })], recs: [fixa({ desc: 'Fixa original' })] });
  const bk = { version: 1, exportedAt: new Date().toISOString(),
    transactions: [tx({ desc: 'Do backup' })], recurrents: [fixa({ desc: 'Internet' })],
    customCategories: { income: [], expense: [] }, pagamentos: {}, futurasConf: {}, dismissedBanners: [] };
  const file = path.join(os.tmpdir(), 'backup-teste.json');
  fs.writeFileSync(file, JSON.stringify(bk));
  await page.evaluate(() => openSettings());
  await page.setInputFiles('input[type=file][accept=".json"]', file); await wait(500);
  await reload();
  assert.deepEqual(await page.evaluate(() => recurrents.map(r => r.desc)), ['Internet']);
  await page.evaluate(() => openSettings()); await wait(200);
  await page.click('#undoRestoreBtn'); await wait(300); await reload();
  assert.deepEqual(await page.evaluate(() => [transactions[0].desc, recurrents[0].desc]), ['Original', 'Fixa original']);
});

test('apagar tudo pode ser desfeito', async () => {
  await seed({ txs: [tx({ desc: 'Guardar' })] });
  await page.evaluate(() => resetAllData()); await wait(300); await reload();
  assert.equal(await page.evaluate(() => transactions.length), 0);
  await page.evaluate(() => openSettings()); await wait(200);
  await page.click('#undoRestoreBtn'); await wait(300); await reload();
  assert.equal(await page.evaluate(() => transactions[0].desc), 'Guardar');
});

test('receita futura não confirmada fica fora do saldo, mas aparece em A Receber', async () => {
  await seed({ txs: [tx({ type: 'income', amount: 1000, desc: 'Salário' }), tx({ type: 'income', amount: 777, desc: 'Freela futuro', futura: true, category: 'Salário' })] });
  const mes = await page.evaluate(() => getMonthTransactions().map(t => t.desc));
  const todas = await page.evaluate(() => getMonthTransactionsIncludingFutura().map(t => t.desc));
  assert.deepEqual(mes, ['Salário']);
  assert.deepEqual(todas.sort(), ['Freela futuro', 'Salário']);
  await page.click('.tabs button:nth-child(5)'); await wait(200);
  assert.ok((await page.innerText('#tab-futuras')).includes('Freela futuro'));
});
