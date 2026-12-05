/**
 * KeraniPro — service-worker.js
 * Cache shell + semua modul supaya app boleh dibuka tanpa internet.
 *
 * JANGAN edit bahagian PRECACHE dengan tangan: ia dijana oleh `node scripts/build.mjs`
 * (dijalankan automatik oleh GitHub Actions setiap kali ada push). CACHE_VERSION ialah
 * hash kandungan fail — bila mana-mana fail berubah, versi berubah dan pengguna dapat kemas kini.
 */
// PRECACHE:START
const CACHE_VERSION = '5e0db638e412';
const SHELL = [
  './',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/icon.svg',
  './index.html',
  './manifest.json',
  './shared/letterhead.js',
  './shared/pwa.js',
  './shared/storage.js',
  './shared/styles.css',
  './tools/invois/app.js',
  './tools/invois/index.html',
  './tools/invois/kira.js',
  './tools/invois/pdf.js',
  './tools/invois/style.css',
  './tools/invois/vendor/pdfmake.min.js',
  './tools/invois/vendor/vfs_fonts.js',
  './tools/pdf-tools/app.js',
  './tools/pdf-tools/index.html',
  './tools/pdf-tools/lib/geometri.js',
  './tools/pdf-tools/lib/halaman.js',
  './tools/pdf-tools/lib/ops.js',
  './tools/pdf-tools/lib/render.js',
  './tools/pdf-tools/lib/ui.js',
  './tools/pdf-tools/lib/zip.js',
  './tools/pdf-tools/style.css',
  './tools/pdf-tools/vendor/pdf-lib.esm.min.js',
  './tools/pdf-tools/vendor/pdf.min.mjs',
  './tools/pdf-tools/vendor/pdf.worker.min.mjs',
  './tools/pdf-tools/views/_asas.js',
  './tools/pdf-tools/views/gabung.js',
  './tools/pdf-tools/views/gambar.js',
  './tools/pdf-tools/views/mampat.js',
  './tools/pdf-tools/views/pisah.js',
  './tools/pdf-tools/views/putar.js',
  './tools/pdf-tools/views/susun.js',
  './tools/pdf-tools/views/tandatangan.js',
  './tools/pdf-tools/views/watermark.js',
  './tools/sijil/index.html',
  './tools/surat-rasmi/app.js',
  './tools/surat-rasmi/index.html',
  './tools/surat-rasmi/lib/compose.js',
  './tools/surat-rasmi/lib/form.js',
  './tools/surat-rasmi/lib/format.js',
  './tools/surat-rasmi/lib/render-html.js',
  './tools/surat-rasmi/lib/render-pdf.js',
  './tools/surat-rasmi/lib/rujukan.js',
  './tools/surat-rasmi/lib/susun-atur.js',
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
  './tools/surat-rasmi/vendor/pdfmake.min.js',
  './tools/ubat-pdf/app.js',
  './tools/ubat-pdf/index.html',
  './tools/ubat-pdf/lib/diagnosis.js',
  './tools/ubat-pdf/lib/periksa.js',
  './tools/ubat-pdf/lib/render.js',
  './tools/ubat-pdf/lib/struktur.js',
  './tools/ubat-pdf/style.css'
];
// PRECACHE:END

const CACHE_NAME = `keranipro-${CACHE_VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // cache: 'reload' → abaikan cache HTTP pelayar, ambil fail terkini dari pelayan
      .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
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
  if (url.origin !== self.location.origin) return; // CDN luar — biar pelayar urus

  // Navigasi: rangkaian dahulu (sentiasa versi terkini), jatuh balik ke cache bila offline.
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

  // Aset: cache dahulu (cache ini sentiasa sepadan dengan versi semasa), rangkaian jika tiada.
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) =>
      cached || fetch(req).then((res) => { putInCache(req, res.clone()); return res; })
    )
  );
});

function putInCache(req, res) {
  if (res && res.ok && res.type === 'basic') {
    caches.open(CACHE_NAME).then((c) => c.put(req, res));
  }
}
