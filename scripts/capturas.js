// Tira prints de todas as telas do app com dados fictícios (para revisar o visual).
// Uso: npx firebase emulators:exec --only auth,firestore,hosting --project demo-controle-gastos \
//        "node scripts/capturas.js <pasta-de-saida> [escuro|claro]"
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');

const saida = process.argv[2] || 'capturas';
const tema = process.argv[3] || 'escuro';
fs.mkdirSync(saida, { recursive: true });

// Banco fictício (Open Finance) gravado direto no emulador, como faria a sincronização
async function gravarBancoDemo(uid) {
  const h = new Date(); const mes = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}`;
  const prox = new Date(h.getFullYear(), h.getMonth() + 1, 1); const mp = `${prox.getFullYear()}-${String(prox.getMonth() + 1).padStart(2, '0')}`;
  const resumo = {
    atualizadoEm: h.toISOString(), desde: mes + '-01',
    contas: [
      { id: 'k1', tipo: 'cartao', nome: 'Ultravioleta', banco: 'Nubank', final: '4821', bandeira: 'MASTERCARD', limite: 8000, disponivel: 5230.4, fechamento: mp + '-03', vencimento: mp + '-10' },
      { id: 'cc', tipo: 'conta', nome: 'Conta corrente', banco: 'Nubank', saldo: 2384.17 },
    ],
    faturas: [{ id: 'f1', conta: 'k1', fechamento: mes + '-03', vencimento: mes + '-28', total: 1689.9, minimo: 253.49, pago: 0 }],
  };
  const c = (id, d, desc, valor, cat, extra = {}) => ({ id, conta: 'k1', tipoConta: 'cartao', data: `${mes}-${d}`, desc, valor, cat, fatura: 'f1', ...extra });
  const cc = (id, d, desc, valor, metodo, cat, extra = {}) => ({ id, conta: 'cc', tipoConta: 'conta', data: `${mes}-${d}`, desc, valor, metodo, cat, ...extra });
  const movs = [
    c('a', '01', 'Supermercado Bom Preço', 412.35, 'Groceries'), c('b', '01', 'Posto Shell', 230, 'Gas stations'),
    c('c', '02', 'Magazine Online', 299.9, 'Shopping', { parcela: 3, parcelas: 10 }), c('d', '02', 'Restaurante Sabor', 148.5, 'Eating out'),
    c('e', '02', 'Farmácia Vida', 89.15, 'Pharmacy'), c('f', '03', 'Streaming Filmes', 55.9, 'Video streaming'), c('g', '03', 'Uber', 454.1, 'Taxi and ride-hailing'),
    c('h', '06', 'Padaria Central', 32.4, 'Food and drinks', { fatura: null }), c('i', '08', 'Livraria Cultura', 129.9, 'Bookstore', { fatura: null }),
    c('j', '09', 'iFood', 67.8, 'Food delivery', { fatura: null }),
    cc('m1', '01', 'Salário Empresa', 6500, 'TEF', 'Salary'), cc('m2', '02', 'Aluguel', -1800, 'BOLETO', 'Rent'),
    cc('m3', '03', 'Mercadinho', -45.9, 'PIX', 'Groceries'), cc('m4', '05', 'Conta de luz', -187.33, 'BOLETO', 'Electricity'),
    cc('m5', '06', 'Pagamento de fatura', -1520.4, 'OTHER', 'Credit card payment', { pagFatura: true }),
    cc('m6', '06', 'Transferência para poupança', -500, 'PIX', 'Same person transfer', { mesmoTitular: true }),
    cc('m7', '08', 'Pix recebido Ana', 120, 'PIX', 'Transfer - PIX'),
  ];
  const grava = async (caminho, json) => {
    const r = await fetch(`http://localhost:8080/v1/projects/demo-controle-gastos/databases/(default)/documents/usuarios/${uid}/${caminho}`,
      { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields: { json: { stringValue: JSON.stringify(json) } } }) });
    if (!r.ok) throw new Error('gravar ' + caminho + ': ' + r.status);
  };
  await grava('banco/resumo', resumo);
  await grava(`banco_mov/${mes}`, movs);
}

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.error('ERRO JS:', e.message));
  await page.goto('http://localhost:5000/');
  await page.waitForSelector('#loginForm', { state: 'visible' });
  await page.screenshot({ path: path.join(saida, '00-login.png') });
  await page.click('#loginTrocaModo');
  await page.fill('#loginEmail', `demo-${Date.now()}@exemplo.com`);
  await page.fill('#loginSenha', 'senha123');
  await page.fill('#loginSenha2', 'senha123');
  await page.click('#loginBotao');
  await page.waitForFunction(() => window._appIniciado === true || (typeof _appIniciado !== 'undefined' && _appIniciado), null, { timeout: 20000 });

  await page.evaluate(async (tema) => {
    const hoje = new Date();
    const Y = hoje.getFullYear(), M = hoje.getMonth();
    let id = 1;
    const ym = (k) => { let y = Y, m = M - k; while (m < 0) { m += 12; y--; } return { y, m }; };
    const dt = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const once = (k, d, desc, amount, category, type = 'expense') => {
      const { y, m } = ym(k);
      transactions.push({ id: id++, desc, amount, date: dt(y, m, d), category, type, recurrence: 'once', year: y, month: m });
    };
    for (let k = 5; k >= 0; k--) {
      const f = 1 + (k % 3) * 0.08;
      once(k, 3, 'Mercado Pão de Açúcar', Math.round(620 * f), 'Alimentação');
      once(k, 9, 'iFood', Math.round(148 * f), 'Alimentação');
      once(k, 12, 'Combustível', Math.round(260 / f), 'Transporte');
      once(k, 15, 'Farmácia', Math.round(89 * f), 'Saúde');
      once(k, 18, 'Cinema e jantar', Math.round(210 * f), 'Lazer');
      once(k, 21, 'Uber', Math.round(74 * f), 'Transporte');
      if (k % 2 === 0) once(k, 25, 'Tênis de corrida', 399, 'Vestuário');
      if (k === 0 || k === 2) once(k, 20, 'Projeto freelance', 1800, 'Freelance', 'income');
    }
    recurrents.push(
      { id: 900, desc: 'Salário', amount: 7200, category: 'Salário', type: 'income', recurrence: 'fixed', day: 5, active: true, valueType: 'fixed', createdYear: ym(5).y, createdMonth: ym(5).m },
      { id: 901, desc: 'Aluguel', amount: 1900, category: 'Moradia', type: 'expense', recurrence: 'fixed', day: 10, active: true, valueType: 'fixed', createdYear: ym(5).y, createdMonth: ym(5).m },
      { id: 902, desc: 'Internet fibra', amount: 119.9, category: 'Contas', type: 'expense', recurrence: 'fixed', day: 15, active: true, valueType: 'fixed', createdYear: ym(5).y, createdMonth: ym(5).m },
      { id: 903, desc: 'Academia', amount: 99.9, category: 'Saúde', type: 'expense', recurrence: 'fixed', day: 7, active: true, valueType: 'fixed', createdYear: ym(5).y, createdMonth: ym(5).m },
      { id: 904, desc: 'Streaming', amount: 55.9, category: 'Lazer', type: 'expense', recurrence: 'fixed', day: 22, active: true, valueType: 'fixed', createdYear: ym(5).y, createdMonth: ym(5).m },
    );
    // Parcelado: notebook 10x começando há 3 meses
    const inst = 5000; const ini = ym(3);
    for (let i = 0; i < 10; i++) {
      let y = ini.y, m = ini.m + i; while (m > 11) { m -= 12; y++; }
      transactions.push({ id: inst + i + 1, desc: `Notebook (${i + 1}/10)`, amount: 450, category: 'Cartão de Crédito', type: 'expense', recurrence: 'installment', installId: inst, parcel: i + 1, totalParcels: 10, year: y, month: m, date: dt(y, m, 8) });
    }
    // Entrada futura
    transactions.push({ id: id++, desc: 'Reembolso viagem', amount: 640, date: dt(Y, M, 27), category: 'Outros', type: 'income', recurrence: 'once', year: Y, month: M, futura: true });
    orcamentos = { 'Alimentação': 800, 'Lazer': 250, 'Transporte': 400 };
    localStorage.setItem(KEYS.theme, tema === 'claro' ? 'light' : 'dark');
    await save(); await saveCategories();
    await storageSet(KEYS.orc, JSON.stringify(orcamentos));
  }, tema);
  await page.waitForFunction(() => Nuvem.pendentes === 0, null, { timeout: 15000 });
  await gravarBancoDemo(await page.evaluate(() => Nuvem.uid));
  await page.reload();
  await page.waitForFunction(() => typeof _appIniciado !== 'undefined' && _appIniciado, null, { timeout: 20000 });
  await page.evaluate(t => { if (typeof applyTheme === 'function') applyTheme(t === 'claro' ? 'light' : 'dark'); }, tema);
  await page.waitForTimeout(1200);

  async function foto(nome) {
    await page.waitForTimeout(900);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(saida, `${nome}.png`) });
    await page.screenshot({ path: path.join(saida, `${nome}-inteira.png`), fullPage: true });
  }
  const abas = ['inicio', 'lancamentos', 'carteira', 'contas'];
  for (let i = 0; i < abas.length; i++) {
    await page.click(`.tabs button:nth-child(${i + 1})`);
    await foto(`${String(i + 1).padStart(2, '0')}-${abas[i]}`);
  }
  await page.click('.tabs button:nth-child(3)');
  await page.click('#carteiraSeletor [data-aba="contas"]');
  await foto('03b-carteira-contas');
  await page.click('#carteiraSeletor [data-aba="cartoes"]');
  await page.click('#abaMais'); await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(saida, '05-menu-mais.png') });
  await page.click('#maisFixas'); await foto('05a-fixas');
  await page.click('#abaMais'); await page.click('#maisReceber'); await foto('05b-a-receber');
  // Mês seguinte no A pagar: prévia da fatura do cartão (vinda do banco)
  await page.evaluate(() => changeMonth(1));
  await page.click('.tabs button:nth-child(4)'); await foto('04b-a-pagar-mes-seguinte');
  await page.evaluate(() => changeMonth(-1));
  await page.click('.tabs button:nth-child(1)'); await page.waitForTimeout(500);
  await page.evaluate(() => openSettings()); await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(saida, '06-configuracoes.png') });
  await page.evaluate(() => closeSettings()); await page.waitForTimeout(300);
  await page.evaluate(() => abrirOrcamentos()); await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(saida, '07-orcamentos.png') });
  await page.evaluate(() => fecharOrcamentos()); await page.waitForTimeout(300);
  await page.evaluate(() => { void confirmar('Tem certeza que deseja excluir este lançamento?', { titulo: 'Excluir?', icone: '🗑️', confirmar: 'Excluir', perigo: true }); });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(saida, '08-dialogo.png') });
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
