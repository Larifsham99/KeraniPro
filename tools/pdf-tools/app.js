/**
 * Alat PDF — app.js
 * Penghala hash: #  (menu alat)  · #gabung · #pisah · #susun · #putar · #gambar · #mampat · #tandatangan · #watermark
 * Setiap sub-alat ialah modul views/<id>.js yang mengeksport mount(bekas) → fungsi bersih.
 * Semua pemprosesan dalam pelayar — tiada fail dihantar ke mana-mana server.
 */
import { h, senaraiSejarah, padamSejarah, sahkan } from './lib/ui.js';
import { formatSaiz } from './lib/halaman.js';

export const ALAT = [
  { id: 'gabung', ikon: '🧩', nama: 'Gabung PDF', ket: 'Satukan beberapa PDF ikut susunan' },
  { id: 'pisah', ikon: '✂️', nama: 'Pisah PDF', ket: 'Ekstrak halaman atau pecah jadi beberapa fail' },
  { id: 'susun', ikon: '🔀', nama: 'Susun / Padam Halaman', ket: 'Ubah urutan & buang halaman' },
  { id: 'putar', ikon: '🔄', nama: 'Putar Halaman', ket: 'Putar 90°, 180° atau 270°' },
  { id: 'gambar', ikon: '🖼️', nama: 'Gambar ke PDF', ket: 'JPG/PNG jadi satu fail PDF' },
  { id: 'mampat', ikon: '🗜️', nama: 'Mampat PDF', ket: 'Kecilkan saiz fail' },
  { id: 'tandatangan', ikon: '✍️', nama: 'Tandatangan / Cop', ket: 'Letak tandatangan atau cop pada halaman' },
  { id: 'watermark', ikon: '💧', nama: 'Tera Air (Watermark)', ket: 'Teks atau logo lut sinar' }
];

const bekas = document.getElementById('pt-app');
let bersih = null;
let nombor = 0;

function menu() {
  const senaraiSej = h('div', { class: 'pt-sejarah' });
  const el = h('div', {},
    h('p', { class: 'kp-main__intro' }, 'Ubah suai fail PDF yang biasa (boleh dibuka). Semua pemprosesan berlaku dalam peranti anda — fail tidak dimuat naik ke mana-mana. ',
      'Untuk PDF rosak/tidak boleh dibuka, guna ', h('a', { href: '../ubat-pdf/index.html' }, 'Ubat PDF'), '.'),
    h('ul', { class: 'kp-grid pt-menu' }, ALAT.map((a) => h('li', {},
      h('a', { class: 'kp-card', href: `#${a.id}` },
        h('span', { class: 'kp-card__icon', 'aria-hidden': 'true' }, a.ikon),
        h('span', { class: 'kp-card__name' }, a.nama),
        h('span', { class: 'kp-card__desc' }, a.ket))))),
    senaraiSej);
  lukisSejarah(senaraiSej);
  bekas.replaceChildren(el);
  document.title = 'Alat PDF — KeraniPro';
}

async function lukisSejarah(tempat) {
  const rekod = await senaraiSejarah();
  if (!rekod.length) { tempat.replaceChildren(); return; }
  const fmt = new Intl.DateTimeFormat('ms-MY', { dateStyle: 'medium', timeStyle: 'short' });
  tempat.replaceChildren(
    h('div', { class: 'pt-sejarah__kepala' },
      h('h2', {}, 'Sejarah terkini'),
      h('button', { type: 'button', class: 'pt-pautan', onclick: async () => {
        if (await sahkan('Padam sejarah?', 'Rekod sejarah akan dipadam. Fail anda tidak terjejas.', { ya: 'Padam' })) { await padamSejarah(); lukisSejarah(tempat); }
      } }, 'Padam sejarah')),
    h('p', { class: 'pt-info' }, 'Hanya rekod ringkas disimpan dalam peranti ini — kandungan fail tidak disimpan.'),
    h('ul', { class: 'pt-sejarah__senarai' }, rekod.slice(0, 10).map((r) => h('li', {},
      h('span', { class: 'pt-sejarah__alat' }, r.alat),
      h('span', { class: 'pt-sejarah__nama' }, r.namaFail),
      h('small', {}, `${fmt.format(new Date(r.masa))} · ${formatSaiz(r.saizAsal)} → ${formatSaiz(r.saizHasil)}${r.bilFail > 1 ? ` (${r.bilFail} fail)` : ''}`)))));
}

async function hala() {
  const id = location.hash.replace(/^#\/?/, '');
  const n = ++nombor;
  try { bersih?.(); } catch (e) { console.warn(e); }
  bersih = null;
  const alat = ALAT.find((a) => a.id === id);
  if (!alat) { menu(); return; }
  bekas.replaceChildren(h('p', { class: 'pt-memuat' }, h('span', { class: 'pt-spinner' }), ' Memuatkan…'));
  try {
    const mod = await import(`./views/${alat.id}.js`);
    if (n !== nombor) return;
    bersih = mod.mount(bekas) || null;
    document.title = `${alat.nama} — Alat PDF — KeraniPro`;
    window.scrollTo(0, 0);
  } catch (e) {
    console.error(e);
    bekas.replaceChildren(h('div', { class: 'pt-ralat', role: 'alert' }, `⚠ Alat tidak dapat dimuatkan: ${e.message}. Semak sambungan internet atau muat semula halaman.`));
  }
}

window.addEventListener('hashchange', hala);
hala();
