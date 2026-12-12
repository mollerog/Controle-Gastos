// Service worker: deixa o app abrir sem internet.
// Estratégia "rede primeiro": online, sempre busca a versão mais nova (e atualiza o cache);
// offline, usa a última versão guardada. Assim ninguém fica preso numa versão antiga.
//
// ARQUIVOS lista tudo que o app precisa para abrir offline.
// Ao criar/remover arquivos em www/, atualize esta lista (o teste "service worker" avisa).
const CACHE = 'financa-app';
const ARQUIVOS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/estilos.css',
  'css/tema.css',
  'js/firebase-config.js',
  'js/estado.js',
  'js/armazenamento.js',
  'js/dialogo.js',
  'js/configuracoes.js',
  'js/formulario.js',
  'js/transacoes.js',
  'js/listas.js',
  'js/painel.js',
  'js/banco.js',
  'js/orcamentos.js',
  'privacidade.html',
  'termos.html',
  'js/pin.js',
  'js/conta.js',
  'js/inicio.js',
  'js/nuvem.mjs',
  'vendor/chart.umd.min.js',
  'vendor/firebase/firebase-app.js',
  'vendor/firebase/firebase-auth.js',
  'vendor/firebase/firebase-firestore.js',
  'vendor/fontes/fontes.css',
  'vendor/fontes/dm-mono-latin-300-normal.woff2',
  'vendor/fontes/dm-mono-latin-400-normal.woff2',
  'vendor/fontes/dm-mono-latin-500-normal.woff2',
  'vendor/fontes/fraunces-latin-300-italic.woff2',
  'vendor/fontes/fraunces-latin-300-normal.woff2',
  'vendor/fontes/fraunces-latin-600-normal.woff2',
  'vendor/fontes/fraunces-latin-900-normal.woff2',
  'vendor/fontes/plus-jakarta-sans-latin-wght-normal.woff2',
  'icones/icone.svg',
  'icones/icone-maskable.svg',
  'icones/icone-192.png',
  'icones/icone-512.png',
  'icones/icone-maskable-512.png',
  'icones/apple-touch-icon.png',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(ARQUIVOS.map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(nomes => Promise.all(nomes.filter(n => n !== CACHE).map(n => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  // Só arquivos do próprio app. Firebase (login/dados) tem seu próprio esquema offline.
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const resp = await fetch(req, { cache: 'no-cache' });
      if (resp.ok) cache.put(req, resp.clone());
      return resp;
    } catch (e) {
      const salvo = await cache.match(req, { ignoreSearch: true });
      if (salvo) return salvo;
      if (req.mode === 'navigate') return cache.match('index.html');
      throw e;
    }
  })());
});
