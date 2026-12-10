// Gera os PNGs dos ícones a partir dos SVGs em www/icones (usa o Chromium do Playwright).
// Uso: node scripts/gerar-icones.js
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');

const pasta = path.join(__dirname, '..', 'www', 'icones');
const fonte = path.join(__dirname, '..', 'www', 'vendor', 'fontes', 'fraunces-latin-900-normal.woff2');
const saidas = [
  ['icone.svg', 'icone-192.png', 192],
  ['icone.svg', 'icone-512.png', 512],
  ['icone-maskable.svg', 'icone-maskable-512.png', 512],
  ['icone-maskable.svg', 'apple-touch-icon.png', 180],
];

(async () => {
  const opcoes = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {};
  const navegador = await chromium.launch(opcoes);
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'icones-')), 'icone.html');
  for (const [svg, png, n] of saidas) {
    const conteudo = fs.readFileSync(path.join(pasta, svg), 'utf8');
    fs.writeFileSync(tmp, `<style>@font-face{font-family:Fraunces;font-weight:900;src:url("file://${fonte}")}
      html,body{margin:0;background:transparent}svg{width:${n}px;height:${n}px;display:block}</style>${conteudo}`);
    const p = await navegador.newPage({ viewport: { width: n, height: n } });
    await p.goto('file://' + tmp);
    await p.evaluate(() => document.fonts.load('900 10px Fraunces'));
    await p.screenshot({ path: path.join(pasta, png), omitBackground: true });
    await p.close();
    console.log('gerado', png);
  }
  await navegador.close();
})();
