// Configuração do Firebase.
//
// No computador (localhost: npm run dev / npm test) o app usa os EMULADORES locais,
// com o projeto de teste "demo-" — nada vai para a nuvem real.
// No endereço publicado, usa o projeto de PRODUÇÃO abaixo.
//
// Esses valores NÃO são secretos: ficam visíveis no navegador de qualquer forma.
// Quem protege os dados são as regras em firestore.rules.
const FIREBASE_PRODUCAO = {
  apiKey: 'AIzaSyCiTfPfTKCgfT2up3sUTXmpC1aejIsBWaM',
  authDomain: 'controle-de-gastos-75339.firebaseapp.com',
  projectId: 'controle-de-gastos-75339',
  storageBucket: 'controle-de-gastos-75339.firebasestorage.app',
  messagingSenderId: '822407277751',
  appId: '1:822407277751:web:469ce737d403acbc807132',
};

const FIREBASE_EMULADOR = {
  apiKey: 'demo-api-key',
  authDomain: 'demo-controle-gastos.firebaseapp.com',
  projectId: 'demo-controle-gastos',
  appId: 'demo-app-id',
};

window.FIREBASE_CONFIG = ['localhost', '127.0.0.1'].includes(location.hostname)
  ? FIREBASE_EMULADOR
  : FIREBASE_PRODUCAO;
