// Deixa instalar como aplicativo. Ao publicar mudança: aumente a VERSAO aqui e o ?v= no index.html.
const VERSAO = 'quempode-v34';
const ARQUIVOS = ['./', 'style.css', 'config.js', 'app.js', 'rua.svg', 'manifest.json', 'icones/icone-192.png', 'icones/icone-512.png', 'icones/marca.svg', 'aviso.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// Primeiro a internet; sem internet, usa a cópia guardada. Só arquivos do próprio site, nunca dados das pessoas.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await caches.match('./')) || Response.error()));
});
// Aviso de trabalho ou mensagem nova, enviado pela função avisar-vaga do Supabase.
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { corpo: e.data && e.data.text() }; }
  const url = new URL(d.url || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(abas => {
    const aberto = abas.filter(a => a.visibilityState === 'visible'); aberto.forEach(a => a.postMessage({ chegou: true })); // o app aberto toca o som dele
    if (abas.some(a => a.url === url && a.visibilityState === 'visible' && a.focused)) return; // já está com essa conversa aberta
    return self.registration.showNotification(d.titulo || 'Trampo Certo', {
      body: d.corpo || 'Tem novidade no Trampo Certo.', tag: d.tag, renotify: !!d.tag, icon: 'icones/icone-192.png', badge: 'aviso.png', // badge: desenho branco pequeno da barra do Android
      silent: aberto.length > 0, ...(aberto.length ? {} : { vibrate: [90, 60, 140] }), timestamp: Date.now(), actions: d.botao ? [{ action: 'abrir', title: d.botao }] : [], data: { url },
    });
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
