/**
 * KeraniPro — service-worker.js
 * Cache shell aplikasi supaya boleh dibuka tanpa internet.
 * PENTING: naikkan CACHE_VERSION setiap kali fail dalam SHELL berubah / fail baharu ditambah.
 */
const CACHE_VERSION = 'v2';
const CACHE_NAME = `keranipro-shell-${CACHE_VERSION}`;

const SHELL = [
  './',
  './index.html',
  './manifest.json',
  './shared/styles.css',
  './shared/storage.js',
  './shared/letterhead.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './tools/surat-rasmi/index.html',
  './tools/invois/index.html',
  './tools/pdf-tools/index.html',
  './tools/ubat-pdf/index.html',
  './tools/sijil/index.html',
  // Modul: Surat Rasmi & Invois
  './tools/invois/app.js',
  './tools/invois/kira.js',
  './tools/invois/pdf.js',
  './tools/invois/style.css',
  './tools/invois/vendor/pdfmake.min.js',
  './tools/invois/vendor/vfs_fonts.js',
  './tools/surat-rasmi/app.js',
  './tools/surat-rasmi/lib/compose.js',
  './tools/surat-rasmi/lib/form.js',
  './tools/surat-rasmi/lib/format.js',
  './tools/surat-rasmi/lib/render-html.js',
  './tools/surat-rasmi/lib/render-pdf.js',
  './tools/surat-rasmi/lib/rujukan.js',
  './tools/surat-rasmi/style.css',
  './tools/surat-rasmi/templates/index.js',
  './tools/surat-rasmi/templates/jemputan.js',
  './tools/surat-rasmi/templates/kebenaran.js',
  './tools/surat-rasmi/templates/kosong.js',
  './tools/surat-rasmi/templates/minit.js',
  './tools/surat-rasmi/templates/notis.js',
  './tools/surat-rasmi/templates/pengesahan.js',
  './tools/surat-rasmi/templates/permohonan.js',
  './tools/surat-rasmi/templates/tawaran.js',
  './tools/surat-rasmi/vendor/fonts/Arimo-Bold.ttf',
  './tools/surat-rasmi/vendor/fonts/Arimo-BoldItalic.ttf',
  './tools/surat-rasmi/vendor/fonts/Arimo-Italic.ttf',
  './tools/surat-rasmi/vendor/fonts/Arimo-Regular.ttf',
  './tools/surat-rasmi/vendor/pdfmake.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('keranipro-') && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // CDN luar (pdf-lib dsb) — biar pelayar urus

  // Navigasi: rangkaian dahulu (dapat versi terkini), jatuh balik ke cache bila offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => { putInCache(req, res.clone()); return res; })
        .catch(async () => (await caches.match(req, { ignoreSearch: true })) ||
                           (await caches.match(new URL('index.html', url).href)) ||
                           caches.match('./index.html'))
    );
    return;
  }

  // Aset statik: cache dahulu, kemas kini di latar (stale-while-revalidate).
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req).then((res) => { putInCache(req, res.clone()); return res; }).catch(() => cached);
      return cached || network;
    })
  );
});

function putInCache(req, res) {
  if (res && res.ok && res.type === 'basic') {
    caches.open(CACHE_NAME).then((c) => c.put(req, res));
  }
}
