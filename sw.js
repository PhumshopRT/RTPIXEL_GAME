const CACHE = 'radtech-pixel-mx4r9x5z';
const PRECACHE = ["/RTPIXEL_GAME/","/RTPIXEL_GAME/apple-touch-icon.png","/RTPIXEL_GAME/assets/combat-icons.json","/RTPIXEL_GAME/assets/combat-icons.png","/RTPIXEL_GAME/assets/dungeon-crypt.json","/RTPIXEL_GAME/assets/dungeon-crypt.png","/RTPIXEL_GAME/assets/dungeon-noise-lab.json","/RTPIXEL_GAME/assets/dungeon-noise-lab.png","/RTPIXEL_GAME/assets/fonts/noto-sans-thai-latin-400.woff2","/RTPIXEL_GAME/assets/fonts/noto-sans-thai-latin-700.woff2","/RTPIXEL_GAME/assets/fonts/noto-sans-thai-thai-400.woff2","/RTPIXEL_GAME/assets/fonts/noto-sans-thai-thai-700.woff2","/RTPIXEL_GAME/assets/fonts/OFL-NOTO-SANS-THAI.txt","/RTPIXEL_GAME/assets/fonts/OFL-SILKSCREEN.txt","/RTPIXEL_GAME/assets/fonts/silkscreen-latin-400.woff2","/RTPIXEL_GAME/assets/fonts/silkscreen-latin-700.woff2","/RTPIXEL_GAME/assets/fx/pixelfx-combat-m1.json","/RTPIXEL_GAME/assets/fx/pixelfx-combat-m1.png","/RTPIXEL_GAME/assets/fx/pixelfx-combat-m3.json","/RTPIXEL_GAME/assets/fx/pixelfx-combat-m3.png","/RTPIXEL_GAME/assets/fx/pixelfx-combat-m456.json","/RTPIXEL_GAME/assets/fx/pixelfx-combat-m456.png","/RTPIXEL_GAME/assets/hospital-campus.json","/RTPIXEL_GAME/assets/hospital-campus.png","/RTPIXEL_GAME/assets/hospital-chars.png","/RTPIXEL_GAME/assets/hospital-people.png","/RTPIXEL_GAME/assets/hospital-tiles.png","/RTPIXEL_GAME/assets/index-BNdecqif.css","/RTPIXEL_GAME/assets/index-C3IjZnrM.js","/RTPIXEL_GAME/assets/paper-doll-layers.json","/RTPIXEL_GAME/assets/paper-doll-layers.png","/RTPIXEL_GAME/assets/patient-rig-parts.json","/RTPIXEL_GAME/assets/patient-rig-parts.png","/RTPIXEL_GAME/assets/pixelfx-combat-common.json","/RTPIXEL_GAME/assets/pixelfx-combat-common.png","/RTPIXEL_GAME/assets/pixelfx-confetti.json","/RTPIXEL_GAME/assets/pixelfx-confetti.png","/RTPIXEL_GAME/assets/pixelfx-core-ui.json","/RTPIXEL_GAME/assets/pixelfx-core-ui.png","/RTPIXEL_GAME/assets/pixelfx-crypt-pack.json","/RTPIXEL_GAME/assets/pixelfx-crypt-pack.png","/RTPIXEL_GAME/assets/pixelfx-exclamation.json","/RTPIXEL_GAME/assets/pixelfx-exclamation.png","/RTPIXEL_GAME/assets/pixelfx-fountain.json","/RTPIXEL_GAME/assets/pixelfx-fountain.png","/RTPIXEL_GAME/assets/pixelfx-gold-sparkle.json","/RTPIXEL_GAME/assets/pixelfx-gold-sparkle.png","/RTPIXEL_GAME/assets/pixelfx-heart-lost.json","/RTPIXEL_GAME/assets/pixelfx-heart-lost.png","/RTPIXEL_GAME/assets/pixelfx-level-up.json","/RTPIXEL_GAME/assets/pixelfx-level-up.png","/RTPIXEL_GAME/assets/pixelfx-LICENSE.txt","/RTPIXEL_GAME/assets/pixelfx-NOTICE.md","/RTPIXEL_GAME/assets/pixelfx-quest-complete.json","/RTPIXEL_GAME/assets/pixelfx-quest-complete.png","/RTPIXEL_GAME/assets/pixelfx-scanner.json","/RTPIXEL_GAME/assets/pixelfx-scanner.png","/RTPIXEL_GAME/assets/pixelfx-xray-acquisition.json","/RTPIXEL_GAME/assets/pixelfx-xray-acquisition.png","/RTPIXEL_GAME/assets/player-combat-actions.json","/RTPIXEL_GAME/assets/player-combat-actions.png","/RTPIXEL_GAME/assets/portrait-student-coat.png","/RTPIXEL_GAME/assets/portrait-student.png","/RTPIXEL_GAME/assets/portraits-cast.json","/RTPIXEL_GAME/assets/portraits-cast.png","/RTPIXEL_GAME/assets/rolldown-runtime-WkwZ5CU-.js","/RTPIXEL_GAME/assets/ui-atlas.json","/RTPIXEL_GAME/assets/ui-atlas.png","/RTPIXEL_GAME/assets/vendor-phaser-BdPmfaKR.js","/RTPIXEL_GAME/assets/xray-actors-strip.png","/RTPIXEL_GAME/assets/xray-chest-layers.json","/RTPIXEL_GAME/assets/xray-chest-layers.png","/RTPIXEL_GAME/assets/xray-equipment.json","/RTPIXEL_GAME/assets/xray-equipment.png","/RTPIXEL_GAME/assets/xray-proj-layers.json","/RTPIXEL_GAME/assets/xray-proj-layers.png","/RTPIXEL_GAME/assets/xray-room-walls.png","/RTPIXEL_GAME/assets/zone-props.json","/RTPIXEL_GAME/assets/zone-props.png","/RTPIXEL_GAME/icons/apple-touch-icon.png","/RTPIXEL_GAME/icons/favicon-32.png","/RTPIXEL_GAME/icons/favicon-64.png","/RTPIXEL_GAME/icons/icon-192.png","/RTPIXEL_GAME/icons/icon-512.png","/RTPIXEL_GAME/icons/icon.svg","/RTPIXEL_GAME/index.html","/RTPIXEL_GAME/manifest.webmanifest"];
self.addEventListener('install', (event) =>
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener('activate', (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key.startsWith('radtech-pixel-') && key !== CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== location.origin) return;
  if (event.request.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html')) {
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' })
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => caches.match(event.request).then((c) => c || caches.match('./'))),
    );
    return;
  }
  const isHashedAsset = /\/assets\/(?:index|vendor)-[^/]+\.(?:js|css)$/i.test(url.pathname) || url.pathname.includes('/assets/fonts/');
  if (!isHashedAsset) {
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' })
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => caches.match(event.request)),
    );
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || networkFetch;
    }),
  );
});
