// Confere a configuração de produção antes de publicar.
// Uso: node scripts/verificar-config.js        → valida
//      node scripts/verificar-config.js --id   → imprime só o projectId de produção
const fs = require('node:fs');
const path = require('node:path');
const txt = fs.readFileSync(path.join(__dirname, '..', 'www', 'js', 'firebase-config.js'), 'utf8');
const bloco = txt.match(/const FIREBASE_PRODUCAO = \{([\s\S]*?)\};/);
const id = bloco && bloco[1].match(/projectId:\s*['"]([^'"]+)['"]/);
if (!id || id[1].startsWith('demo-')) {
  console.error('\n✗ www/js/firebase-config.js: FIREBASE_PRODUCAO não tem um projeto real configurado.');
  console.error('  Cole a configuração do seu projeto Firebase antes de publicar. Veja o README.\n');
  process.exit(1);
}
if (process.argv.includes('--id')) console.log(id[1]);
else console.log(`✓ Publicando com o projeto "${id[1]}"`);
