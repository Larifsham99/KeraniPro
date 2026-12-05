/**
 * KeraniPro — shared/pwa.js
 * Daftar service worker + kemas kini automatik. SEMUA halaman mesti muatkan fail ini:
 *   <script type="module" src="../../shared/pwa.js"></script>   (dari tools/<modul>/)
 *   <script type="module" src="shared/pwa.js"></script>         (dari root)
 *
 * - Semak versi baharu semasa dibuka, setiap kali app kembali ke depan, dan setiap 30 minit.
 * - Bila versi baharu dipasang, papar notis "Versi baharu tersedia" dengan butang Muat semula.
 *   (Tidak muat semula sendiri supaya borang yang sedang diisi tidak hilang.)
 */
const SW_URL = new URL('../service-worker.js', import.meta.url);
const SCOPE = new URL('../', import.meta.url);

function showUpdateBanner() {
  if (document.getElementById('kp-update')) return;
  const bar = document.createElement('div');
  bar.id = 'kp-update';
  bar.setAttribute('role', 'status');
  bar.style.cssText = 'position:fixed;left:50%;bottom:max(1rem,env(safe-area-inset-bottom));transform:translateX(-50%);' +
    'z-index:9999;display:flex;gap:.75rem;align-items:center;padding:.6rem .9rem;border-radius:12px;' +
    'background:#2a1a20;color:#fff;font:14px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25);max-width:calc(100% - 2rem)';
  bar.innerHTML = '<span>Versi baharu KeraniPro tersedia.</span>' +
    '<button type="button" style="border:0;border-radius:8px;padding:.4rem .8rem;background:#d4a24c;color:#2a1a20;font:inherit;font-weight:600;cursor:pointer">Muat semula</button>';
  bar.querySelector('button').addEventListener('click', () => location.reload());
  document.body.appendChild(bar);
}

async function init() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  let reg;
  try {
    reg = await navigator.serviceWorker.register(SW_URL, { scope: SCOPE.pathname, updateViaCache: 'none' });
  } catch (e) {
    console.warn('[pwa] Service worker gagal didaftar:', e);
    return;
  }
  // SW baharu mengambil alih (skipWaiting + clients.claim) → maklumkan pengguna.
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) showUpdateBanner(); });

  const check = () => reg.update().catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  addEventListener('online', check);
  setInterval(check, 30 * 60 * 1000);
}

init();
