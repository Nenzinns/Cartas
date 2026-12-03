/* Service worker do aplicativo (PWA): guarda o jogo no aparelho para abrir rápido e mesmo com internet ruim.
   - index.html: sempre tenta a internet primeiro (assim uma versão nova aparece logo); sem internet usa a guardada.
   - arquivos do jogo, fontes e biblioteca: abre a cópia guardada na hora e confere por trás se mudou.
   - artes das cartas (Storage): cada arte tem um endereço próprio que nunca muda, então basta guardar.
   - contas, saves, pacotes e partidas (resto do Supabase) NUNCA passam por aqui.
   A lista de arquivos sai do próprio index.html: não é preciso mexer aqui ao criar arquivos ou subir o ?v=. */
const APP = 'opentcg-app-1', ART = 'opentcg-art-1', ART_MAX = 400;
const LIBS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const INDEX = new URL('./', self.registration.scope).href;
const good = r => r && r.ok && r.type !== 'opaque';

// guarda e apaga as versões antigas do mesmo arquivo (app.js?v=87 sai quando entra app.js?v=88)
async function keep(req, res) {
  const c = await caches.open(APP), url = new URL(req.url || req);
  await c.put(req, res);
  if (url.origin !== location.origin) return;
  for (const k of await c.keys()) { const u = new URL(k.url); if (u.origin === url.origin && u.pathname === url.pathname && u.search !== url.search) await c.delete(k); }
}

self.addEventListener('install', e => e.waitUntil((async () => {
  const res = await fetch(INDEX, { cache: 'no-cache' }); if (!good(res)) throw new Error('index indisponível');
  const html = await res.clone().text(); await keep(INDEX, res);
  const files = [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"[^>]*>/g)]
    .filter(m => !/rel="preconnect"/.test(m[0])).map(m => new URL(m[1].replace(/&amp;/g, '&'), INDEX).href);
  await Promise.all([...new Set(files)].map(async u => { try { const r = await fetch(u, { mode: 'cors', cache: 'no-cache' }); if (good(r)) await keep(u, r); } catch (err) {} }));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('opentcg-') && k !== APP && k !== ART) await caches.delete(k);
  await self.clients.claim();
})()));

async function page(e) {
  const net = fetch(INDEX, { cache: 'no-cache' }).then(async r => { if (good(r)) await keep(INDEX, r.clone()); return r; });
  e.waitUntil(net.catch(() => {}));
  const saved = () => caches.match(INDEX);
  try {
    // internet lenta: depois de 4 s abre a versão guardada
    const r = await Promise.race([net, new Promise(ok => setTimeout(ok, 4000))]);
    if (good(r)) return r;
    return (await saved()) || r || net;
  } catch (err) { return (await saved()) || Response.error(); }
}
async function file(e) {
  const req = e.request, hit = await caches.match(req.url);
  const net = fetch(req.url, { mode: 'cors', credentials: 'omit', cache: 'no-cache' }).then(async r => { if (good(r)) await keep(req.url, r.clone()); return r; });
  if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
  try { const r = await net; if (good(r)) return r; return (await caches.match(req.url, { ignoreSearch: new URL(req.url).origin === location.origin })) || r; }
  catch (err) { return (await caches.match(req.url, { ignoreSearch: new URL(req.url).origin === location.origin })) || Response.error(); }
}
async function art(e) {
  const url = e.request.url, c = await caches.open(ART), hit = await c.match(url);
  if (hit) return hit;
  let r; try { r = await fetch(url, { mode: 'cors', credentials: 'omit' }); } catch (err) { return Response.error(); }
  if (good(r)) e.waitUntil(c.put(url, r.clone()).then(async () => { const ks = await c.keys(); for (const k of ks.slice(0, Math.max(0, ks.length - ART_MAX))) await c.delete(k); }).catch(() => {}));
  return r;
}

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate') { if (url.origin === location.origin && url.pathname === new URL(INDEX).pathname) e.respondWith(page(e)); return; }
  if (req.cache === 'no-store') return;   // o jogo conferindo se há versão nova
  if (url.origin === location.origin ? url.href.startsWith(INDEX) : LIBS.includes(url.hostname)) e.respondWith(file(e));
  else if (url.hostname.endsWith('.supabase.co') && url.pathname.startsWith('/storage/v1/object/public/card-art/')) e.respondWith(art(e));
});
