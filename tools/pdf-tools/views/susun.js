/** Alat PDF — Susun semula / Padam halaman */
import { h, kadHasil, jalankanProses, rekodSejarah, bolehSusun } from '../lib/ui.js';
import { pindah, namaFailHasil } from '../lib/halaman.js';
import { susunPdf } from '../lib/ops.js';
import { kerangka, langkahSatuPdf, thumbnailUntuk, kadThumb } from './_asas.js';

export function mount(bekas) {
  const k = kerangka({ tajuk: 'Susun Semula / Padam Halaman', ikon: '🔀', keterangan: 'Seret ⠿ untuk ubah susunan halaman, ketik 🗑 untuk padam halaman yang tidak perlu.', teksButang: 'Simpan PDF' });
  const thumbs = thumbnailUntuk(k, { lebar: 140 });
  let s = null;
  let halaman = []; // { index, putar, padam, el }
  const grid = h('div', { class: 'pt-grid pt-grid--susun' });
  const info = h('p', { class: 'pt-info' });
  k.kerja.append(h('div', { class: 'pt-bar-alat' }, info, h('div', { class: 'pt-bar-alat__butang' },
    h('button', { type: 'button', class: 'pt-pautan', onclick: () => { halaman.reverse(); lukis(); } }, 'Terbalikkan susunan'),
    h('button', { type: 'button', class: 'pt-pautan', onclick: () => { halaman.sort((a, b) => a.index - b.index).forEach((p) => { p.padam = false; p.putar = 0; }); lukis(); } }, 'Set semula'))), grid);
  bolehSusun(grid, { onSusun: (dari, ke) => { halaman = pindah(halaman, dari, ke); lukis(); } });

  function binaKad(p) {
    const kad = kadThumb(thumbs, s.doc, p.index + 1, { kelas: 'pt-thumb--susun' });
    kad.dataset.susun = '';
    const label = kad.querySelector('.pt-thumb__no');
    kad.append(
      h('span', { class: 'pt-pegang pt-thumb__pegang', title: 'Seret untuk susun', 'aria-hidden': 'true' }, '⠿'),
      h('div', { class: 'pt-thumb__aksi' },
        h('button', { type: 'button', class: 'pt-ikon-btn', title: 'Ke kiri', 'aria-label': `Alih halaman ${p.index + 1} ke kiri`, onclick: () => alih(p, -1) }, '◀'),
        h('button', { type: 'button', class: 'pt-ikon-btn', title: 'Putar 90°', 'aria-label': `Putar halaman ${p.index + 1}`, onclick: () => { p.putar = (p.putar + 90) % 360; lukis(); } }, '↻'),
        h('button', { type: 'button', class: 'pt-ikon-btn pt-ikon-btn--padam', title: 'Padam / pulih', 'aria-label': `Padam atau pulih halaman ${p.index + 1}`, onclick: () => { p.padam = !p.padam; lukis(); } }, '🗑'),
        h('button', { type: 'button', class: 'pt-ikon-btn', title: 'Ke kanan', 'aria-label': `Alih halaman ${p.index + 1} ke kanan`, onclick: () => alih(p, 1) }, '▶')));
    kad.label = label;
    return kad;
  }

  function alih(p, arah) {
    const i = halaman.indexOf(p);
    halaman = pindah(halaman, i, i + arah);
    lukis();
  }

  function lukis() {
    let no = 0;
    for (const p of halaman) {
      grid.append(p.el); // susun semula nod sedia ada (kanvas dikekalkan)
      p.el.classList.toggle('pt-thumb--dipadam', p.padam);
      p.el.gambar.style.transform = p.putar ? `rotate(${p.putar}deg)` : '';
      p.el.label.textContent = p.padam ? `Dipadam (asal ${p.index + 1})` : `${++no}${no !== p.index + 1 ? ` · asal ${p.index + 1}` : ''}`;
    }
    const kekal = halaman.filter((p) => !p.padam).length;
    const berubah = halaman.some((p, i) => p.padam || p.putar || p.index !== i);
    info.textContent = `${kekal} daripada ${halaman.length} halaman dikekalkan`;
    k.butang.disabled = !kekal || !berubah;
    k.butang.title = !kekal ? 'Sekurang-kurangnya satu halaman mesti dikekalkan' : !berubah ? 'Tiada perubahan lagi' : '';
  }

  langkahSatuPdf(k, (st) => {
    s = st;
    grid.replaceChildren();
    halaman = Array.from({ length: s.bil }, (_, index) => ({ index, putar: 0, padam: false }));
    halaman.forEach((p) => { p.el = binaKad(p); });
    lukis();
  });

  k.butang.addEventListener('click', () => jalankanProses({
    ...k, tempatHasil: k.hasil, saizInput: [s.file.size],
    fn: async (kemajuan) => {
      const kekal = halaman.filter((p) => !p.padam).map((p) => ({ index: p.index, putar: p.putar }));
      const bytes = await susunPdf(s.bytes, kekal, kemajuan);
      const nama = namaFailHasil(s.file.name, 'disusun');
      rekodSejarah({ alat: 'Susun / Padam', namaFail: s.file.name, saizAsal: s.file.size, saizHasil: bytes.length, bilHalaman: kekal.length });
      return kadHasil({ fail: [{ nama, bytes }], nota: `${kekal.length} halaman (${s.bil - kekal.length} dipadam).` });
    }
  }));

  bekas.replaceChildren(k.root);
  return () => k.bersih.forEach((f) => f());
}
