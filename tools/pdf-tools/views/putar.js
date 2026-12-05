/** Alat PDF — Putar halaman */
import { h, kadHasil, jalankanProses, rekodSejarah } from '../lib/ui.js';
import { namaFailHasil, normalSudut } from '../lib/halaman.js';
import { putarPdf } from '../lib/ops.js';
import { kerangka, langkahSatuPdf, thumbnailUntuk, kadThumb } from './_asas.js';

export function mount(bekas) {
  const k = kerangka({ tajuk: 'Putar Halaman', ikon: '🔄', keterangan: 'Ketik halaman untuk pilih, kemudian putar 90°, 180° atau 270°. Tiada pilihan = semua halaman.', teksButang: 'Simpan PDF' });
  const thumbs = thumbnailUntuk(k, { lebar: 140 });
  let s = null, putar = [], kad = [];
  const dipilih = new Set();
  const grid = h('div', { class: 'pt-grid' });
  const info = h('p', { class: 'pt-info' });

  const putarDipilih = (d) => {
    const sasaran = dipilih.size ? [...dipilih] : putar.map((_, i) => i);
    for (const i of sasaran) putar[i] = normalSudut(putar[i] + d);
    lukis();
  };
  const pilihIkut = (fn) => { dipilih.clear(); putar.forEach((_, i) => fn(i) && dipilih.add(i)); lukis(); };

  k.kerja.append(
    h('div', { class: 'pt-bar-alat pt-bar-alat--lekat' },
      h('div', { class: 'pt-bar-alat__butang' },
        h('button', { type: 'button', class: 'kp-btn pt-btn--kedua', onclick: () => putarDipilih(-90) }, '↺ 90° kiri'),
        h('button', { type: 'button', class: 'kp-btn pt-btn--kedua', onclick: () => putarDipilih(90) }, '↻ 90° kanan'),
        h('button', { type: 'button', class: 'kp-btn pt-btn--kedua', onclick: () => putarDipilih(180) }, '180°')),
      h('div', { class: 'pt-bar-alat__butang' },
        h('span', { class: 'pt-info' }, 'Pilih:'),
        h('button', { type: 'button', class: 'pt-pautan', onclick: () => pilihIkut(() => true) }, 'Semua'),
        h('button', { type: 'button', class: 'pt-pautan', onclick: () => pilihIkut((i) => i % 2 === 0) }, 'Ganjil'),
        h('button', { type: 'button', class: 'pt-pautan', onclick: () => pilihIkut((i) => i % 2 === 1) }, 'Genap'),
        h('button', { type: 'button', class: 'pt-pautan', onclick: () => pilihIkut(() => false) }, 'Kosongkan'),
        h('button', { type: 'button', class: 'pt-pautan', onclick: () => { putar.fill(0); lukis(); } }, 'Set semula'))),
    info, grid);

  function lukis() {
    kad.forEach((t, i) => {
      t.gambar.style.transform = putar[i] ? `rotate(${putar[i]}deg)` : '';
      t.classList.toggle('pt-thumb--dipilih', dipilih.has(i));
      t.setAttribute('aria-pressed', String(dipilih.has(i)));
      t.querySelector('.pt-thumb__no').textContent = putar[i] ? `${i + 1} · ${putar[i]}°` : `${i + 1}`;
    });
    const diubah = putar.filter(Boolean).length;
    info.textContent = `${dipilih.size ? `${dipilih.size} halaman dipilih` : 'Tiada pilihan — butang putar akan memutar semua halaman'} · ${diubah} halaman akan diputar`;
    k.butang.disabled = !diubah;
  }

  langkahSatuPdf(k, (st) => {
    s = st;
    dipilih.clear();
    putar = new Array(s.bil).fill(0);
    kad = putar.map((_, i) => {
      const t = kadThumb(thumbs, s.doc, i + 1, { kelas: 'pt-thumb--boleh-pilih' });
      t.tabIndex = 0;
      t.setAttribute('role', 'button');
      const togol = () => { dipilih.has(i) ? dipilih.delete(i) : dipilih.add(i); lukis(); };
      t.addEventListener('click', (e) => { if (!e.target.closest('button')) togol(); });
      t.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); togol(); } });
      t.append(h('div', { class: 'pt-thumb__aksi' },
        h('button', { type: 'button', class: 'pt-ikon-btn', 'aria-label': `Putar halaman ${i + 1} ke kiri`, onclick: () => { putar[i] = normalSudut(putar[i] - 90); lukis(); } }, '↺'),
        h('button', { type: 'button', class: 'pt-ikon-btn', 'aria-label': `Putar halaman ${i + 1} ke kanan`, onclick: () => { putar[i] = normalSudut(putar[i] + 90); lukis(); } }, '↻')));
      return t;
    });
    grid.replaceChildren(...kad);
    lukis();
  });

  k.butang.addEventListener('click', () => jalankanProses({
    ...k, tempatHasil: k.hasil, saizInput: [s.file.size],
    fn: async (kemajuan) => {
      const peta = Object.fromEntries(putar.map((d, i) => [i, d]).filter(([, d]) => d));
      const bytes = await putarPdf(s.bytes, peta, kemajuan);
      rekodSejarah({ alat: 'Putar halaman', namaFail: s.file.name, saizAsal: s.file.size, saizHasil: bytes.length, bilHalaman: s.bil });
      return kadHasil({ fail: [{ nama: namaFailHasil(s.file.name, 'diputar'), bytes }], nota: `${Object.keys(peta).length} halaman diputar.` });
    }
  }));

  bekas.replaceChildren(k.root);
  return () => k.bersih.forEach((f) => f());
}
