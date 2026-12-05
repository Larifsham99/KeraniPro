/** Alat PDF — Mampat PDF */
import { h, kadHasil, jalankanProses, rekodSejarah } from '../lib/ui.js';
import { namaFailHasil, formatSaiz } from '../lib/halaman.js';
import { mampatImejPdf, pdfDaripadaImejHalaman, rehat } from '../lib/ops.js';
import { renderHalaman, kanvasKeJpeg } from '../lib/render.js';
import { kerangka, langkahSatuPdf, radio } from './_asas.js';

const TAHAP = {
  ringan: { maksPiksel: 2400, kualiti: 0.82, dpi: 150 },
  sederhana: { maksPiksel: 1600, kualiti: 0.68, dpi: 120 },
  kuat: { maksPiksel: 1100, kualiti: 0.5, dpi: 96 }
};

/** Pengekod imej berasaskan kanvas untuk mampatImejPdf. */
function pengekod({ maksPiksel, kualiti }) {
  return async ({ jenis, data, lebar, tinggi, komponen, bolehSkala }) => {
    let sumber;
    if (jenis === 'jpeg') {
      sumber = await createImageBitmap(new Blob([data], { type: 'image/jpeg' }));
    } else {
      const piksel = new Uint8ClampedArray(lebar * tinggi * 4);
      for (let i = 0, j = 0; i < lebar * tinggi; i++, j += komponen) {
        const r = data[j], g = komponen === 3 ? data[j + 1] : r, b = komponen === 3 ? data[j + 2] : r;
        piksel[i * 4] = r; piksel[i * 4 + 1] = g; piksel[i * 4 + 2] = b; piksel[i * 4 + 3] = 255;
      }
      sumber = await createImageBitmap(new ImageData(piksel, lebar, tinggi));
    }
    const s = bolehSkala ? Math.min(1, maksPiksel / Math.max(lebar, tinggi)) : 1;
    const w = Math.max(1, Math.round(lebar * s)), hh = Math.max(1, Math.round(tinggi * s));
    const kanvas = document.createElement('canvas');
    kanvas.width = w; kanvas.height = hh;
    const ctx = kanvas.getContext('2d', { alpha: false });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, hh);
    ctx.drawImage(sumber, 0, 0, w, hh);
    sumber.close?.();
    const jpeg = await kanvasKeJpeg(kanvas, kualiti);
    kanvas.width = kanvas.height = 0;
    return { data: jpeg, lebar: w, tinggi: hh, komponen: 3 };
  };
}

export function mount(bekas) {
  const k = kerangka({ tajuk: 'Mampat PDF', ikon: '🗜️', keterangan: 'Kecilkan saiz fail dengan memampatkan imej dalam PDF. Saiz sebelum & selepas dipaparkan.', teksButang: 'Mampatkan' });
  let s = null, tahap = 'sederhana', mod = 'imej';
  const info = h('div', { class: 'pt-info-besar' });
  k.kerja.append(info);
  k.pilihan.append(
    h('fieldset', { class: 'pt-kumpulan' }, h('legend', {}, 'Tahap mampatan'), radio('pt-mampat-tahap', [
      ['ringan', 'Ringan', 'Kualiti hampir sama, pengurangan sederhana'],
      ['sederhana', 'Sederhana (disyorkan)', 'Seimbang antara saiz & kualiti'],
      ['kuat', 'Kuat', 'Fail paling kecil, imej kurang tajam']
    ], tahap, (v) => { tahap = v; })),
    h('fieldset', { class: 'pt-kumpulan' }, h('legend', {}, 'Kaedah'), radio('pt-mampat-mod', [
      ['imej', 'Mampat imej sahaja', 'Teks kekal boleh dipilih & dicari. Sesuai untuk kebanyakan PDF.'],
      ['raster', 'Tukar setiap halaman jadi imej', 'Untuk PDF imbasan. Teks TIDAK lagi boleh dipilih/dicari.']
    ], mod, (v) => { mod = v; })));

  langkahSatuPdf(k, (st) => {
    s = st;
    info.replaceChildren(h('span', {}, 'Saiz asal: '), h('strong', {}, formatSaiz(s.file.size)), h('span', {}, ` · ${s.bil} halaman`));
    k.butang.disabled = false;
  });

  k.butang.addEventListener('click', () => jalankanProses({
    ...k, tempatHasil: k.hasil, saizInput: [s.file.size],
    fn: async (kemajuan) => {
      const t = TAHAP[tahap];
      let bytes, nota;
      if (mod === 'raster') {
        const halaman = [];
        for (let i = 1; i <= s.bil; i++) {
          kemajuan(((i - 1) / s.bil) * 0.9, `Merender halaman ${i}/${s.bil}…`);
          await rehat();
          const r = await renderHalaman(s.doc, i, { skala: t.dpi / 72 / Math.min(globalThis.devicePixelRatio || 1, 2) });
          halaman.push({ data: await kanvasKeJpeg(r.kanvas, t.kualiti), lebarPt: r.lebarVisual, tinggiPt: r.tinggiVisual });
          r.kanvas.width = r.kanvas.height = 0; // bebaskan memori segera
        }
        bytes = await pdfDaripadaImejHalaman(halaman, (f, m) => kemajuan(0.9 + f * 0.1, m));
        nota = `${s.bil} halaman ditukar kepada imej (${t.dpi} dpi).`;
      } else {
        const r = await mampatImejPdf(s.bytes, { kodSemula: pengekod(t), kemajuan });
        bytes = r.bytes;
        nota = r.jumlahImej ? `${r.diganti} daripada ${r.jumlahImej} imej dimampatkan.` : 'Tiada imej dalam PDF ini — hanya struktur fail dipadatkan. Cuba kaedah "Tukar setiap halaman jadi imej" untuk PDF imbasan.';
      }
      let fail = { nama: namaFailHasil(s.file.name, 'mampat'), bytes };
      if (bytes.length >= s.file.size) {
        nota += ' Hasil tidak lebih kecil daripada asal — fail asal dikekalkan.';
        fail = { nama: s.file.name, bytes: s.bytes };
      }
      rekodSejarah({ alat: 'Mampat PDF', namaFail: s.file.name, saizAsal: s.file.size, saizHasil: fail.bytes.length, bilHalaman: s.bil });
      return kadHasil({ fail: [fail], saizAsal: s.file.size, nota });
    }
  }));

  bekas.replaceChildren(k.root);
  return () => k.bersih.forEach((f) => f());
}
