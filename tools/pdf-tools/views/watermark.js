/** Alat PDF — Tambah tera air (watermark) */
import { h, kadHasil, jalankanProses, rekodSejarah, dataUrlKeBytes, muatImej, sediaImej, adakahImej, toast } from '../lib/ui.js';
import { namaFailHasil, tafsirHalaman } from '../lib/halaman.js';
import { tambahWatermark, satuHalaman, teksSelamat } from '../lib/ops.js';
import { bukaDokumen, renderHalaman } from '../lib/render.js';
import { getLetterhead } from '../../../shared/letterhead.js';
import { kerangka, langkahSatuPdf, medan, pilih, radio } from './_asas.js';

export function mount(bekas) {
  const k = kerangka({ tajuk: 'Tambah Tera Air (Watermark)', ikon: '💧', keterangan: 'Tambah teks (cth "SULIT", "DRAF") atau logo lut sinar pada semua atau halaman pilihan.', teksButang: 'Tambah tera air' });
  let s = null;
  const o = { jenis: 'teks', teks: 'SULIT', saizFon: 72, warna: '#c0392b', legap: 0.25, sudut: 45, susunan: 'tengah', skala: 0.5, imej: null, halamanMod: 'semua', julat: '', halPratonton: 1 };
  let imejPilihan = []; // { label, data, jenis, url }

  // ---- Kawalan ----
  const inTeks = h('input', { type: 'text', class: 'pt-input', value: o.teks, maxlength: '60', oninput: () => { o.teks = inTeks.value; jadual(); } });
  const inSaiz = h('input', { type: 'range', min: '16', max: '160', value: String(o.saizFon), oninput: () => { o.saizFon = +inSaiz.value; jadual(); } });
  const inWarna = h('input', { type: 'color', value: o.warna, oninput: () => { o.warna = inWarna.value; jadual(); } });
  const inLegap = h('input', { type: 'range', min: '5', max: '90', value: String(o.legap * 100), oninput: () => { o.legap = inLegap.value / 100; labelLegap.textContent = `${inLegap.value}%`; jadual(); } });
  const labelLegap = h('output', {}, `${o.legap * 100}%`);
  const inSkala = h('input', { type: 'range', min: '10', max: '100', value: String(o.skala * 100), oninput: () => { o.skala = inSkala.value / 100; jadual(); } });
  const inJulat = h('input', { type: 'text', class: 'pt-input', inputmode: 'numeric', placeholder: 'cth: 1-3, 5', oninput: () => { o.julat = inJulat.value; semak(); } });
  const pemilihImej = h('div', { class: 'pt-imej-senarai' });
  const inputImej = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
    const f = inputImej.files[0]; inputImej.value = '';
    if (!f || !adakahImej(f)) return;
    try {
      const im = await sediaImej(f, { maksPiksel: 1600, kekalLutSinar: true });
      imejPilihan.push({ label: f.name, ...im, url: URL.createObjectURL(f) });
      o.imej = imejPilihan.at(-1);
      lukisImej(); jadual();
    } catch (e) { toast(e.message, 'ralat'); }
  } });

  const blokTeks = h('div', { class: 'pt-kumpulan--grid' },
    medan('Teks', inTeks, 'Huruf rumi sahaja (A–Z, 0–9, tanda baca).'),
    medan('Saiz huruf', inSaiz),
    medan('Warna', h('div', { class: 'pt-warna' }, inWarna, ...['#c0392b', '#7a1f3d', '#555555', '#1f4e79'].map((w) =>
      h('button', { type: 'button', class: 'pt-warna__pilih', style: `background:${w}`, 'aria-label': `Warna ${w}`, onclick: () => { inWarna.value = w; o.warna = w; jadual(); } })))));
  const blokImej = h('div', {},
    pemilihImej,
    h('button', { type: 'button', class: 'kp-btn pt-btn--kedua', onclick: () => inputImej.click() }, '＋ Muat naik imej'), inputImej,
    medan('Saiz imej (lebar halaman)', inSkala));
  const medanJulat = medan('Halaman', inJulat);

  k.pilihan.append(
    h('fieldset', { class: 'pt-kumpulan' }, h('legend', {}, 'Jenis tera air'),
      radio('pt-wm-jenis', [['teks', 'Teks'], ['imej', 'Imej / logo']], o.jenis, (v) => { o.jenis = v; tunjukJenis(); jadual(); }),
      blokTeks, blokImej),
    h('fieldset', { class: 'pt-kumpulan pt-kumpulan--grid' }, h('legend', {}, 'Rupa & kedudukan'),
      medan('Kelegapan', h('div', { class: 'pt-julat' }, inLegap, labelLegap)),
      medan('Sudut', pilih([['45', 'Pepenjuru ↗ (45°)'], ['0', 'Mendatar (0°)'], ['-45', 'Pepenjuru ↘ (-45°)'], ['90', 'Menegak (90°)']], String(o.sudut), (v) => { o.sudut = +v; jadual(); })),
      medan('Susunan', pilih([['tengah', 'Satu di tengah'], ['jubin', 'Berulang (jubin)']], o.susunan, (v) => { o.susunan = v; jadual(); }))),
    h('fieldset', { class: 'pt-kumpulan' }, h('legend', {}, 'Halaman'),
      radio('pt-wm-hal', [['semua', 'Semua halaman'], ['julat', 'Halaman pilihan']], o.halamanMod, (v) => { o.halamanMod = v; semak(); }),
      medanJulat));

  // ---- Pratonton ----
  const pratonton = h('div', { class: 'pt-pratonton' }, h('p', { class: 'pt-info' }, 'Pratonton akan dipaparkan di sini.'));
  const pilihHal = h('select', { onchange: () => { o.halPratonton = +pilihHal.value; jadual(0); } });
  k.kerja.append(h('div', { class: 'pt-bar-alat' }, h('strong', {}, 'Pratonton'), h('label', { class: 'pt-info' }, 'Halaman ', pilihHal)), pratonton);

  function tunjukJenis() {
    blokTeks.hidden = o.jenis !== 'teks';
    blokImej.hidden = o.jenis !== 'imej';
  }
  function lukisImej() {
    pemilihImej.replaceChildren(...(imejPilihan.length ? imejPilihan.map((im) => h('button', {
      type: 'button', class: `pt-imej${im === o.imej ? ' pt-imej--aktif' : ''}`, onclick: () => { o.imej = im; lukisImej(); jadual(); }
    }, h('img', { src: im.url, alt: '' }), h('span', {}, im.label))) : [h('p', { class: 'pt-info' }, 'Tiada logo/cop dalam Kepala Surat — muat naik imej.')]));
  }

  function senaraiHalaman() {
    if (o.halamanMod === 'semua') return null;
    return tafsirHalaman(o.julat, s.bil);
  }

  function semak() {
    medanJulat.hidden = o.halamanMod !== 'julat';
    let ok = true;
    k.ralat.sorok();
    try {
      if (o.halamanMod === 'julat') senaraiHalaman();
      if (o.jenis === 'teks' && !teksSelamat(o.teks)) throw new Error('Masukkan teks tera air (huruf rumi).');
      if (o.jenis === 'imej' && !o.imej) throw new Error('Pilih atau muat naik imej tera air.');
    } catch (e) { ok = false; if (o.halamanMod === 'julat' && !o.julat.trim()) { /* belum diisi */ } else k.ralat.tunjuk(e); }
    k.butang.disabled = !ok || !s;
    return ok;
  }

  function opsyen(halaman) {
    return { jenis: o.jenis, teks: o.teks, saizFon: o.saizFon, warna: o.warna, legap: o.legap, sudut: o.sudut, susunan: o.susunan, skala: o.skala, imej: o.imej && { data: o.imej.data, jenis: o.imej.jenis }, halaman };
  }

  // pratonton: salin satu halaman → tambah tera air → render (tepat seperti hasil akhir)
  let tPratonton, token = 0, cacheHal = null;
  function jadual(tunda = 350) {
    clearTimeout(tPratonton);
    tPratonton = setTimeout(kemasPratonton, tunda);
  }
  async function kemasPratonton() {
    if (!s || !semak()) return;
    const t = ++token;
    try {
      if (!cacheHal || cacheHal.no !== o.halPratonton) cacheHal = { no: o.halPratonton, bytes: await satuHalaman(s.bytes, o.halPratonton - 1) };
      const bytes = await tambahWatermark(cacheHal.bytes, opsyen(null));
      if (t !== token) return;
      const doc = await bukaDokumen(bytes);
      const { kanvas } = await renderHalaman(doc, 1, { lebar: Math.min(pratonton.clientWidth || 500, 700) });
      setTimeout(() => doc.destroy().catch(() => {}), 1500); // tunda: elak ralat pdf.js jika tugasan dalaman masih berjalan
      if (t !== token) return;
      kanvas.className = 'pt-pratonton__kanvas';
      pratonton.replaceChildren(kanvas);
    } catch (e) {
      if (t === token) pratonton.replaceChildren(h('p', { class: 'pt-info pt-info--ralat' }, e.message));
    }
  }

  async function muatImejKepalaSurat() {
    imejPilihan = [];
    try {
      const lh = await getLetterhead();
      for (const [m, label] of [['logo', 'Logo'], ['cop', 'Cop']]) {
        if (!lh[m]) continue;
        try {
          let im = dataUrlKeBytes(lh[m]);
          if (im.jenis !== 'png' && im.jenis !== 'jpg') im = await sediaImej(new Blob([im.data]), { kekalLutSinar: true });
          await muatImej(lh[m]);
          imejPilihan.push({ label: `${label} (Kepala Surat)`, data: im.data, jenis: im.jenis, url: lh[m] });
        } catch { /* abaikan */ }
      }
    } catch { /* abaikan */ }
    o.imej = imejPilihan[0] || null;
    lukisImej();
  }

  tunjukJenis();
  langkahSatuPdf(k, async (st) => {
    s = st; cacheHal = null; o.halPratonton = 1;
    pilihHal.replaceChildren(...Array.from({ length: s.bil }, (_, i) => h('option', { value: String(i + 1) }, String(i + 1))));
    await muatImejKepalaSurat();
    semak();
    jadual(0);
  });

  k.butang.addEventListener('click', () => {
    if (!semak()) return;
    jalankanProses({
      ...k, tempatHasil: k.hasil, saizInput: [s.file.size],
      fn: async (kemajuan) => {
        const halaman = senaraiHalaman();
        const bytes = await tambahWatermark(s.bytes, opsyen(halaman), kemajuan);
        rekodSejarah({ alat: 'Tera air', namaFail: s.file.name, saizAsal: s.file.size, saizHasil: bytes.length, bilHalaman: s.bil });
        return kadHasil({ fail: [{ nama: namaFailHasil(s.file.name, 'teraair'), bytes }], nota: `Tera air ditambah pada ${halaman ? halaman.length : s.bil} halaman.` });
      }
    });
  });

  bekas.replaceChildren(k.root);
  return () => { clearTimeout(tPratonton); token++; k.bersih.forEach((f) => f()); };
}
