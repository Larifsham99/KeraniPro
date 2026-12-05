/** Alat PDF — Gambar ke PDF */
import { h, zonMuatNaik, butangTambahFail, adakahImej, bolehSusun, kadHasil, jalankanProses, rekodSejarah, sediaImej } from '../lib/ui.js';
import { formatSaiz, pindah, namaFailHasil } from '../lib/halaman.js';
import { gambarKePdf, rehat } from '../lib/ops.js';
import { kerangka, medan, pilih } from './_asas.js';

const KUALITI = {
  tinggi: { maksPiksel: 3000, kualiti: 0.9 },
  sederhana: { maksPiksel: 2000, kualiti: 0.8 },
  rendah: { maksPiksel: 1400, kualiti: 0.65 }
};
const MARGIN = { tiada: 0, kecil: 18, sederhana: 36 };

export function mount(bekas) {
  const k = kerangka({ tajuk: 'Gambar ke PDF', ikon: '🖼️', keterangan: 'Tukar gambar JPG/PNG kepada satu fail PDF. Seret ⠿ untuk susun urutan.', teksButang: 'Jana PDF' });
  let gambar = []; // { id, file, url }
  let id = 0;
  const op = { saiz: 'A4', orientasi: 'auto', margin: 'kecil', perHalaman: '1', kualiti: 'sederhana' };

  const senarai = h('div', { class: 'pt-grid pt-grid--gambar' });
  const info = h('p', { class: 'pt-info' });
  k.kerja.append(h('div', { class: 'pt-bar-alat' }, info,
    butangTambahFail({ accept: 'image/*', teks: '＋ Tambah gambar', tapis: adakahImej, onFail: tambah })), senarai);
  bolehSusun(senarai, { onSusun: (dari, ke) => { gambar = pindah(gambar, dari, ke); lukis(); } });

  const ubah = (kunci) => (v) => { op[kunci] = v; };
  k.pilihan.append(h('fieldset', { class: 'pt-kumpulan pt-kumpulan--grid' }, h('legend', {}, 'Tetapan PDF'),
    medan('Saiz halaman', pilih([['A4', 'A4'], ['Letter', 'Letter'], ['ikut', 'Ikut saiz gambar']], op.saiz, ubah('saiz'))),
    medan('Orientasi', pilih([['auto', 'Automatik'], ['potret', 'Potret'], ['landskap', 'Landskap']], op.orientasi, ubah('orientasi'))),
    medan('Jidar (margin)', pilih([['tiada', 'Tiada'], ['kecil', 'Kecil'], ['sederhana', 'Sederhana']], op.margin, ubah('margin'))),
    medan('Gambar setiap halaman', pilih([['1', '1 (satu gambar satu halaman)'], ['2', '2'], ['4', '4'], ['6', '6'], ['9', '9']], op.perHalaman, ubah('perHalaman'))),
    medan('Kualiti / saiz fail', pilih([['tinggi', 'Tinggi (fail besar)'], ['sederhana', 'Sederhana (disyorkan)'], ['rendah', 'Rendah (fail kecil)']], op.kualiti, ubah('kualiti')))));

  k.langkahFail.append(zonMuatNaik({ accept: 'image/*', multiple: true, tajuk: 'Pilih gambar (JPG, PNG)', ikon: '🖼️', tapis: adakahImej, onFail: tambah }));

  function tambah(files) {
    for (const file of files) gambar.push({ id: ++id, file, url: URL.createObjectURL(file) });
    lukis();
  }
  const buang = (g) => { URL.revokeObjectURL(g.url); gambar = gambar.filter((x) => x !== g); lukis(); };

  function lukis() {
    const ada = gambar.length > 0;
    k.langkahFail.hidden = ada;
    k.sedia(ada);
    info.textContent = `${gambar.length} gambar · ${formatSaiz(gambar.reduce((a, g) => a + g.file.size, 0))}`;
    k.butang.disabled = !ada;
    senarai.replaceChildren(...gambar.map((g, i) => h('div', { class: 'pt-thumb pt-thumb--susun', dataset: { susun: '' } },
      h('div', { class: 'pt-thumb__gambar' }, h('img', { src: g.url, alt: g.file.name, loading: 'lazy', decoding: 'async' })),
      h('span', { class: 'pt-thumb__no' }, `${i + 1}. ${g.file.name}`),
      h('span', { class: 'pt-pegang pt-thumb__pegang', title: 'Seret untuk susun', 'aria-hidden': 'true' }, '⠿'),
      h('div', { class: 'pt-thumb__aksi' },
        h('button', { type: 'button', class: 'pt-ikon-btn', 'aria-label': 'Ke kiri', disabled: i === 0, onclick: () => { gambar = pindah(gambar, i, i - 1); lukis(); } }, '◀'),
        h('button', { type: 'button', class: 'pt-ikon-btn pt-ikon-btn--padam', 'aria-label': `Buang ${g.file.name}`, onclick: () => buang(g) }, '✕'),
        h('button', { type: 'button', class: 'pt-ikon-btn', 'aria-label': 'Ke kanan', disabled: i === gambar.length - 1, onclick: () => { gambar = pindah(gambar, i, i + 1); lukis(); } }, '▶')))));
  }

  k.butang.addEventListener('click', () => jalankanProses({
    ...k, tempatHasil: k.hasil, saizInput: gambar.map((g) => g.file.size),
    fn: async (kemajuan) => {
      const sedia = [];
      for (let i = 0; i < gambar.length; i++) {
        kemajuan((i / gambar.length) * 0.6, `Menyediakan gambar ${i + 1}/${gambar.length}…`);
        await rehat();
        try { sedia.push(await sediaImej(gambar[i].file, KUALITI[op.kualiti])); } catch { throw new Error(`Gambar "${gambar[i].file.name}" tidak dapat dibaca.`); }
      }
      const bytes = await gambarKePdf(sedia, { saiz: op.saiz, orientasi: op.orientasi, margin: MARGIN[op.margin], perHalaman: Number(op.perHalaman) },
        (f, m) => kemajuan(0.6 + f * 0.4, m));
      const nama = namaFailHasil(gambar.length === 1 ? gambar[0].file.name : 'gambar', gambar.length === 1 ? '' : `${gambar.length}`);
      rekodSejarah({ alat: 'Gambar ke PDF', namaFail: `${gambar.length} gambar → ${nama}`, saizAsal: gambar.reduce((a, g) => a + g.file.size, 0), saizHasil: bytes.length, bilHalaman: Math.ceil(gambar.length / Number(op.perHalaman)) });
      return kadHasil({ fail: [{ nama, bytes }], nota: `${gambar.length} gambar → ${Math.ceil(gambar.length / Number(op.perHalaman))} halaman.` });
    }
  }));

  bekas.replaceChildren(k.root);
  return () => { gambar.forEach((g) => URL.revokeObjectURL(g.url)); k.bersih.forEach((f) => f()); };
}
