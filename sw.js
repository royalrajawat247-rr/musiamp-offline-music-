const CACHE_NAME = 'musiamp-rrtech-v10';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './lib/musiamp-core.js?v=7',
  './src/assets/images/emblem_hero_vinyl_1798532295500.jpg',
  './src/assets/images/emblem_offline_audio_1798532295061.jpg',
  './src/assets/images/emblem_pro_eq_1798532296608.jpg',
  './src/assets/images/emblem_spatial_8d_1798532296449.jpg',
  './src/assets/images/emblem_mega_bass_1798532295462.jpg',
  './src/assets/images/emblem_faq_orb_1798532299428.jpg',
  './src/assets/images/nav_emblem_songs_1798534444895.jpg',
  './src/assets/images/nav_emblem_studio_1798534445842.jpg',
  './src/assets/images/nav_emblem_eq_1798534447648.jpg',
  './src/assets/images/nav_emblem_settings_1798534446000.jpg',
  './node_modules/three/build/three.module.js',
  './node_modules/three/build/three.core.js',
  './node_modules/three/examples/jsm/environments/RoomEnvironment.js',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);
  const isHtmlOrRoot =
    event.request.mode === 'navigate' ||
    reqUrl.pathname === '/' ||
    reqUrl.pathname.endsWith('.html');

  // Network-first for HTML so UI updates always load immediately, fallback to cache offline
  if (isHtmlOrRoot) {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' })
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          return res;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});