// Deixa instalar como aplicativo. Ao publicar mudança: aumente a VERSAO aqui e o ?v= no index.html.
const VERSAO = 'quempode-v11';
const ARQUIVOS = ['./', 'style.css', 'config.js', 'app.js', 'rua.svg', 'manifest.json', 'icones/icone-192.png', 'icones/icone-512.png', 'icones/marca.svg'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// Primeiro a internet; sem internet, usa a cópia guardada. Só arquivos do próprio site, nunca dados das pessoas.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await caches.match('./')) || Response.error()));
});
// Aviso de trabalho novo, enviado pela função avisar-vaga do Supabase.
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { corpo: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.titulo || 'QuemPode', {
    body: d.corpo || 'Tem trabalho novo no QuemPode.', tag: d.tag, icon: 'icones/icone-192.png', badge: 'icones/icone-192.png', data: { url: d.url || './' },
  }));
});
// Toque no aviso: abre o anúncio no app (ou no site).
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(abas => {
    const aba = abas.find(a => a.url.startsWith(self.registration.scope));
    return aba ? aba.navigate(url).then(a => (a || aba).focus()) : self.clients.openWindow(url);
  }));
});
