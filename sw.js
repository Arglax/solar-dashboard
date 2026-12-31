// Keeps the last copy of the site so it opens without internet. Online, the newest files always win.
const CACHE = 'solar-home', WAIT = 5000;
const FILES = ['./', 'css/app.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png',
  'data/news.json', 'data/sample-home.json', 'data/weather-metro-manila.json',
  ...['app', 'buildscene', 'charts', 'family', 'forecast', 'format', 'help', 'install', 'qr', 'scene', 'settings-family', 'sky', 'specs', 'store', 'theme-early'].map(f => `js/${f}.js`),
  ...['build', 'ingest', 'insights', 'model', 'products', 'sealed', 'simulate', 'sizing-worker', 'sun', 'tariff'].map(f => `js/engine/${f}.js`),
  ...['history', 'join', 'live', 'news', 'planner', 'reports', 'simulator'].map(f => `js/views/${f}.js`)];
addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(registration.scope)) return;
  const key = q.mode === 'navigate' ? new URL('./', registration.scope).href : u.origin + u.pathname;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), net = fetch(q.mode === 'navigate' ? q : new Request(q, { cache: 'no-cache' })).then(async r => { if (r.ok) await c.put(key, r.clone()); return r; });
    e.waitUntil(net.catch(() => {}));
    try { return await Promise.race([net, new Promise((_, no) => setTimeout(no, WAIT))]); } catch { return await c.match(key) ?? net; }
  })());
});
