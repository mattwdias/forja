// Service worker do Sigo: guarda a casca do app para abrir rápido e sem rede.
// Dados (/api, /media) nunca vão para o cache: sempre vêm do servidor.
// Modelos de voz (/ai) também não: o Transformers.js já guarda os dele no cache próprio.
// Caminhos relativos: o app pode estar na raiz (computador, CDN) ou em /prod/ (direto no API Gateway).
const BUILD = { version: 'dev', files: [], screens: [] }; // preenchido pelo build-extras.mjs: cada versão do app tem o seu cache
const PREFIX = 'forja-shell-', CACHE = PREFIX + BUILD.version;
const ROOT = new URL('./', location).pathname; // '/' ou '/prod/'
const SHELL = ['./', ...BUILD.files, 'manifest.webmanifest', 'favicon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'fundo-estacao.jpg',
  'companion.html', 'companion.webmanifest', 'companion-192.png', 'companion-512.png', 'companion-touch.png']; // o companion (Faísca) também abre sem rede

self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  for (const file of SHELL) await cache.add(file); // um por vez: na AWS cada arquivo é uma Lambda, e a conta roda poucas juntas
  // as telas também, para abrirem sem rede; se uma falhar, ela entra no cache quando a pessoa abrir
  for (const file of BUILD.screens) await cache.add(file).catch(() => undefined);
  await self.skipWaiting();
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener('fetch', event => {
  const { request } = event, url = new URL(request.url), path = url.pathname.slice(ROOT.length - 1);
  if (request.method !== 'GET' || url.origin !== location.origin || /^\/(api|media|ai)(\/|$)/.test(path)) return;
  event.respondWith(respond(request));
});

/** Rede primeiro, para pegar a versão nova do app; sem rede, o que está guardado. */
async function respond(request) {
  try {
    const response = await fetch(request);
    if (response.ok) { const copy = response.clone(); caches.open(CACHE).then(cache => cache.put(request, copy)); }
    return response;
  } catch (error) {
    const saved = await caches.match(request) ?? (request.mode === 'navigate' ? await caches.match('./') : undefined);
    if (saved) return saved;
    throw error;
  }
}

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then(windows => windows[0] ? windows[0].focus() : self.clients.openWindow('./#/assistant')));
});
