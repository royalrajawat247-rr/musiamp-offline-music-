const CACHE_NAME = 'musiamp-rrtech-v11';
const IMAGE_EXT_RE = /\.(png|jpe?g|webp|svg)(\?.*)?$/i;

const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './lib/musiamp-core.js?v=7',
  './node_modules/three/build/three.module.js',
  './node_modules/three/build/three.core.js',
  './node_modules/three/examples/jsm/environments/RoomEnvironment.js',
  './icon-192.png',
  './icon-512.png',
  // Pre-cached src/assets/images/
  './src/assets/images/app_lang_typography_1798649844641.jpg',
  './src/assets/images/crossfade_mixer_sliders_1798649844716.jpg',
  './src/assets/images/digiseva_civic_pillars_1798644847698.jpg',
  './src/assets/images/eco_billbook_ledger_1798649846519.jpg',
  './src/assets/images/eco_digiseva_form_clean_1798649863245.jpg',
  './src/assets/images/eco_fonts_calligraphy_1798649844578.jpg',
  './src/assets/images/eco_jobready_resume_1798649843797.jpg',
  './src/assets/images/eco_vault_calculator_1798649844402.jpg',
  './src/assets/images/emblem_faq_orb_1798532299428.jpg',
  './src/assets/images/emblem_hero_vinyl_1798532295500.jpg',
  './src/assets/images/emblem_mega_bass_1798532295462.jpg',
  './src/assets/images/emblem_offline_audio_1798532295061.jpg',
  './src/assets/images/emblem_pro_eq_1798532296608.jpg',
  './src/assets/images/emblem_spatial_8d_1798532296449.jpg',
  './src/assets/images/haptic_phone_button_1798649844817.jpg',
  './src/assets/images/musiamp_hero_3d_1798628882096.jpg',
  './src/assets/images/nav_emblem_eq_1798534447648.jpg',
  './src/assets/images/nav_emblem_settings_1798534446000.jpg',
  './src/assets/images/nav_emblem_songs_1798534444895.jpg',
  './src/assets/images/nav_emblem_studio_1798534445842.jpg',
  './src/assets/images/nav_eq_3d_1798628883787.jpg',
  './src/assets/images/nav_settings_3d_1798628881737.jpg',
  './src/assets/images/nav_songs_3d_1798628881474.jpg',
  './src/assets/images/nav_studio_3d_1798628881628.jpg',
  './src/assets/images/offline_library_headphones_1798649843373.jpg',
  './src/assets/images/purepdf_flatbed_scan_1798644847537.jpg',
  './src/assets/images/rr_website_laptop_1798647917336.jpg',
  './src/assets/images/support_ticket_slip_1798649845201.jpg',
  './src/assets/images/upcoming_astrovani_astrolabe_1798644846923.jpg',
  './src/assets/images/upcoming_ludo_dice_1798644846222.jpg',
  './src/assets/images/upcoming_portfolio_desk_1798644845722.jpg',
  './src/assets/images/upcoming_quicktools_bits_1798644845728.jpg',
  './src/assets/images/vinyl_disc_3d_1798628882154.jpg',
  // Pre-cached public/icons/
  './public/icons/app-billbook-3d.png',
  './public/icons/app-fonts-3d.png',
  './public/icons/app-jobready-3d.png',
  './public/icons/app-purepdf-3d.png',
  './public/icons/app-seva-3d.png',
  './public/icons/app-vault-3d.png',
  './public/icons/faq-install-3d.png',
  './public/icons/faq-offline-3d.png',
  './public/icons/faq-scan-3d.png',
  './public/icons/legal-about-3d.png',
  './public/icons/legal-data-3d.png',
  './public/icons/legal-disclaimer-3d.png',
  './public/icons/legal-privacy-3d.png',
  './public/icons/legal-support-3d.png',
  './public/icons/legal-terms-3d.png',
  './public/icons/musiamp-hero-3d.png',
  './public/icons/nav-eq-3d.png',
  './public/icons/nav-settings-3d.png',
  './public/icons/nav-songs-3d.png',
  './public/icons/nav-studio-3d.png',
  './public/icons/social-ig-3d.png',
  './public/icons/social-tg-3d.png',
  './public/icons/social-wa-3d.png',
  './public/icons/support-mail-3d.png',
  './public/icons/support-ticket-3d.png',
  './public/icons/vinyl-disc-3d.png'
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
  const isSameOrigin = reqUrl.origin === self.location.origin;
  const isImage = isSameOrigin && IMAGE_EXT_RE.test(reqUrl.pathname);

  // Cache-First for all image assets so every photo loads instantly both online & offline
  if (isImage) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return res;
        });
      })
    );
    return;
  }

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
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});