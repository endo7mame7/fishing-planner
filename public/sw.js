/* 釣りプランナーの Service Worker：電波のない店内でも買い物リストを開けるようにする */
const VER = 'v1';
const APP = `app-${VER}`;
const TILES = 'tiles-v1';
const MAX_TILES = 400;
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'data/catalog.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(APP).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== APP && k !== TILES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(req) {
  const c = await caches.open(APP);
  try {
    const res = await fetch(req);
    if (res.ok) c.put(req, res.clone());
    return res;
  } catch {
    return (await c.match(req, { ignoreSearch: true })) || (await c.match('index.html')) || Response.error();
  }
}

async function cacheFirst(req, name) {
  const c = await caches.open(name);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') {
    c.put(req, res.clone());
    if (name === TILES) trim(c);
  }
  return res;
}

async function trim(c) {
  const ks = await c.keys();
  for (let i = 0; i < ks.length - MAX_TILES; i++) await c.delete(ks[i]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin) {
    // 画面と表のデータは新しいものを先に、取れなければ前の写し
    if (req.mode === 'navigate' || u.pathname.endsWith('/data/catalog.json')) return e.respondWith(networkFirst(req));
    return e.respondWith(cacheFirst(req, APP));
  }
  if (u.hostname === 'cyberjapandata.gsi.go.jp') return e.respondWith(cacheFirst(req, TILES));
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') return e.respondWith(cacheFirst(req, APP));
  // 水温（Open-Meteo）はアプリ側で端末に保存するので、ここでは扱わない
});
