// Impede publicar o app apontando para o projeto de teste (demo-).
const fs = require('node:fs');
const path = require('node:path');
const txt = fs.readFileSync(path.join(__dirname, '..', 'www', 'js', 'firebase-config.js'), 'utf8');
const m = txt.match(/projectId:\s*['"]([^'"]+)['"]/);
if (!m || m[1].startsWith('demo-')) {
  console.error('\n✗ www/js/firebase-config.js ainda está com o projeto de teste (demo-).');
  console.error('  Cole a configuração do seu projeto Firebase antes de publicar. Veja o README.\n');
  process.exit(1);
}
console.log(`✓ Publicando com o projeto "${m[1]}"`);
