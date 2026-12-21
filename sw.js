/* رَتِّل | RATTIL — service worker */
const VERSION = 'rattil-v2.2.0';
const SHELL = [
  '/', '/index.html',
  '/assets/css/app.css', '/assets/css/views.css', '/assets/css/components.css',
  '/assets/js/core.js', '/assets/js/quran.js', '/assets/js/player.js', '/assets/js/prayer.js',
  '/assets/js/adhkar.js', '/assets/js/progress.js', '/assets/js/settings.js', '/assets/js/content.js', '/assets/js/extra.js', '/assets/js/icons.js', '/assets/js/main.js',
  '/data/quran.json', '/data/adhkar.json', '/data/hadith.json', '/data/duas.json', '/data/names.json',
  '/icon.svg', '/icon-192.png', '/icon-512.png', '/manifest.webmanifest'
];
const API_HOSTS = ['api.aladhan.com', 'api.alquran.cloud'];
const MEDIA_HOSTS = ['everyayah.com', 'www.everyayah.com', 'cdn.aladhan.com', 'mp3quran.net'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.all(SHELL.map(url => cache.add(new Request(url, { cache: 'reload' })).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const host = url.hostname;

  if (MEDIA_HOSTS.some(h => host === h || host.endsWith('.' + h))) return; /* audio: straight to network */

  if (API_HOSTS.includes(host)) {
    e.respondWith(networkFirst(req));
    return;
  }
  if (url.origin === location.origin) {
    e.respondWith(staleWhileRevalidate(req));
  }
});

async function networkFirst(req) {
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    const hit = await cache.match(req);
    if (hit) return hit;
    return new Response(JSON.stringify({ error: 'offline' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(req, { ignoreSearch: true });
  const fetching = fetch(req).then(res => {
    if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
    return res;
  }).catch(() => null);
  if (hit) return hit;
  const res = await fetching;
  if (res) return res;
  if (req.mode === 'navigate') {
    const shell = await cache.match('/index.html');
    if (shell) return shell;
  }
  return new Response('offline', { status: 503 });
}

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) { if ('focus' in c) return c.focus(); }
    return self.clients.openWindow('/');
  })());
});
