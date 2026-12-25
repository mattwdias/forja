// Service worker da Forja: guarda a casca do app para abrir rápido e sem rede.
// Dados (/api, /media) nunca vão para o cache: sempre vêm do servidor.
// Modelos de voz (/ai) também não: o Transformers.js já guarda os dele no cache próprio.
// Caminhos relativos: o app pode estar na raiz (computador, CDN) ou em /prod/ (direto no API Gateway).
const CACHE = 'forja-shell-v6';
const ROOT = new URL('./', location).pathname; // '/' ou '/prod/'
const SHELL = ['./', 'manifest.webmanifest', 'favicon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'fundo-estacao.jpg',
  'companion.html', 'companion.webmanifest', 'companion-192.png', 'companion-512.png', 'companion-touch.png']; // o companion (Faísca) também abre sem rede
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('forja-shell-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), p = url.pathname.slice(ROOT.length - 1);
  if (e.request.method !== 'GET' || url.origin !== location.origin || p.startsWith('/api') || p.startsWith('/media') || p.startsWith('/ai/')) return;
  // rede primeiro (pega a versão nova do app); sem rede, usa o que está guardado
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('./'))));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(cs => cs[0] ? cs[0].focus() : self.clients.openWindow('./#/assistant'))); });
