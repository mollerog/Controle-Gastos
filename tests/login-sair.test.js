// Bug: com o app aberto em duas abas/janelas, "Sair" deslogava mas a tela não voltava ao login.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

test('sair funciona mesmo com o app aberto em outra aba', async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const a = await ctx.newPage();
    await a.goto('http://localhost:5000/');
    await a.waitForSelector('#loginForm', { state: 'visible' });
    await a.click('#loginTrocaModo');
    await a.fill('#loginEmail', `duas-abas-${Date.now()}@exemplo.com`);
    await a.fill('#loginSenha', 'senha123'); await a.fill('#loginSenha2', 'senha123');
    await a.click('#loginBotao');
    await a.waitForFunction(() => typeof _appIniciado !== 'undefined' && _appIniciado, null, { timeout: 15000 });

    const b = await ctx.newPage();                        // segunda aba, mesma sessão
    await b.goto('http://localhost:5000/');
    await b.waitForFunction(() => typeof _appIniciado !== 'undefined' && _appIniciado, null, { timeout: 15000 });

    await a.evaluate(() => { sairDaConta(); });
    await a.waitForSelector('#dialogoApp.visivel'); await a.click('#dialogoOk');
    await a.waitForSelector('#loginForm', { state: 'visible', timeout: 8000 });   // antes: travava aqui
    await b.waitForSelector('#loginForm', { state: 'visible', timeout: 8000 });   // a outra aba também sai
  } finally {
    await browser.close();
  }
});

async function novaConta(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  const email = `conta-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@exemplo.com`;
  await p.goto('http://localhost:5000/');
  await p.waitForSelector('#loginForm', { state: 'visible' });
  await p.click('#loginTrocaModo');
  await p.fill('#loginEmail', email);
  await p.fill('#loginSenha', 'senha123'); await p.fill('#loginSenha2', 'senha123');
  await p.click('#loginBotao');
  await p.waitForFunction(() => typeof _appIniciado !== 'undefined' && _appIniciado, null, { timeout: 15000 });
  return { ctx, p, email };
}
const lancar = () => chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});

// Bug: outra janela (ex.: aba congelada no celular) segurando o banco local fazia o "Sair" travar
// e, depois, o próximo login ficar preso em "Carregando…".
test('sair e entrar de novo com o banco local preso por outra janela', async () => {
  const browser = await lancar();
  try {
    const { ctx, p, email } = await novaConta(browser);
    const nome = (await p.evaluate(async () => (await indexedDB.databases()).map(d => d.name))).find(n => n.startsWith('firestore/'));
    const x = await ctx.newPage();
    await x.goto('http://localhost:5000/manifest.webmanifest');
    await x.evaluate(n => new Promise(r => { const q = indexedDB.open(n); q.onsuccess = () => { window.__conn = q.result; r(); }; }), nome);

    await p.evaluate(() => { sairDaConta(); });
    await p.waitForSelector('#dialogoApp.visivel'); await p.click('#dialogoOk');
    await p.waitForSelector('#loginForm', { state: 'visible', timeout: 8000 });

    await p.fill('#loginEmail', email); await p.fill('#loginSenha', 'senha123'); await p.click('#loginBotao');
    await p.waitForFunction(() => _appIniciado, null, { timeout: 15000 });
  } finally {
    await browser.close();
  }
});

test('esqueci a senha: avisa, bloqueia reenvio e a senha atual continua valendo', async () => {
  const browser = await lancar();
  try {
    const { p, email } = await novaConta(browser);
    await p.evaluate(() => { sairDaConta(); });
    await p.waitForSelector('#dialogoApp.visivel'); await p.click('#dialogoOk');
    await p.waitForSelector('#loginForm', { state: 'visible', timeout: 8000 });

    await p.click('#loginEsqueci');
    await p.fill('#loginEmail', email);
    await p.click('#loginBotao');
    await p.waitForSelector('#dialogoApp.visivel');
    assert.match(await p.textContent('#dialogoTitulo'), /E-mail enviado/);
    await p.click('#dialogoOk');

    assert.equal(await p.textContent('#loginTitulo'), 'Entrar na sua conta');
    assert.match(await p.textContent('#loginInfo'), /Link de recuperação enviado/);
    assert.equal(await p.isDisabled('#loginEsqueci'), true);
    assert.match(await p.textContent('#loginEsqueci'), /Reenviar em \d+s/);

    // Sem redefinir: entra com a mesma senha
    await p.fill('#loginSenha', 'senha123');
    await p.click('#loginBotao');
    await p.waitForFunction(() => _appIniciado, null, { timeout: 15000 });
  } finally {
    await browser.close();
  }
});
