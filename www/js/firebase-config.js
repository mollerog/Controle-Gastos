// Configuração do Firebase.
//
// ▶ Desenvolvimento/testes: deixe projectId começando com "demo-". O app usa os
//   EMULADORES locais (npm run dev) — nada vai para a nuvem.
//
// ▶ Produção: cole aqui a configuração do seu projeto
//   (Console do Firebase → Configurações do projeto → Seus apps → App da Web).
//   Esses valores NÃO são secretos: ficam visíveis no navegador de qualquer forma.
//   Quem protege os dados são as regras em firestore.rules.
window.FIREBASE_CONFIG = {
  apiKey: 'demo-api-key',
  authDomain: 'demo-controle-gastos.firebaseapp.com',
  projectId: 'demo-controle-gastos',
  appId: 'demo-app-id',
};
