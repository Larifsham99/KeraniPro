/**
 * Alat PDF — lib/ops.js
 * Operasi PDF menggunakan pdf-lib (salinan tempatan vendor/). Tiada DOM — boleh diuji di Node.
 * Setiap operasi terima Uint8Array dan pulangkan Uint8Array (atau senarai), dengan
 * panggilan balik `kemajuan(pecahan 0..1, mesej)`. Kerja dibuat halaman demi halaman dan
 * memberi laluan kepada pelayar (rehat) supaya telefon rendah spec tidak "hang".
 */
import {
  PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFDict, PDFArray, StandardFonts,
  degrees, rgb, decodePDFRawStream
} from '../vendor/pdf-lib.esm.min.js';
import { rectVisualKePdf, letakBerpusat, muatDalam, selGrid, saizHalamanGambar, saizVisual } from './geometri.js';

const PENGELUAR = 'KeraniPro — Alat PDF';
const tiadaApa = () => {};

/** Beri laluan kepada event loop (UI kekal responsif). */
export const rehat = () => new Promise((r) => setTimeout(r, 0));

/** Buka PDF dengan mesej ralat BM yang mesra. */
export async function muatPdf(bytes) {
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (e) {
    const m = String(e?.message || e);
    if (/encrypt/i.test(m)) throw new Error('PDF ini dilindungi kata laluan/penyulitan. Buka kunci dahulu sebelum diubah suai.');
    if (/header|parse|invalid|expected/i.test(m)) throw new Error('Fail ini tidak dapat dibaca sebagai PDF. Jika fail rosak, cuba modul "Ubat PDF".');
    throw new Error(`PDF tidak dapat dibuka: ${m}`);
  }
}

async function simpan(doc, opsyen = {}) {
  doc.setProducer(PENGELUAR);
  doc.setModificationDate(new Date());
  return doc.save({ useObjectStreams: true, ...opsyen });
}

/** Bilangan halaman. */
export async function kiraHalaman(bytes) {
  return (await muatPdf(bytes)).getPageCount();
}

/** Gabung beberapa PDF ikut susunan. */
export async function gabungPdf(senarai, kemajuan = tiadaApa) {
  if (!senarai.length) throw new Error('Tiada fail untuk digabung.');
  const out = await PDFDocument.create();
  for (let f = 0; f < senarai.length; f++) {
    kemajuan(f / senarai.length, `Membaca fail ${f + 1} daripada ${senarai.length}…`);
    await rehat();
    const src = await muatPdf(senarai[f]);
    const n = src.getPageCount();
    for (let i = 0; i < n; i++) {
      const [hal] = await out.copyPages(src, [i]);
      out.addPage(hal);
      if (i % 5 === 4) {
        kemajuan((f + (i + 1) / n) / senarai.length, `Fail ${f + 1}: halaman ${i + 1}/${n}`);
        await rehat();
      }
    }
  }
  kemajuan(0.97, 'Menyimpan…');
  await rehat();
  return simpan(out);
}

/** Salin halaman tertentu (indeks 0-based) dari doc sumber ke doc baharu. */
async function salinHalaman(src, indeks, putaran = null) {
  const out = await PDFDocument.create();
  for (let i = 0; i < indeks.length; i++) {
    const [hal] = await out.copyPages(src, [indeks[i]]);
    if (putaran && putaran[i]) hal.setRotation(degrees((hal.getRotation().angle + putaran[i]) % 360));
    out.addPage(hal);
  }
  return out;
}

/**
 * Pisah PDF. `kumpulan` = senarai senarai indeks; setiap kumpulan jadi satu fail.
 * @returns {Promise<Uint8Array[]>}
 */
export async function pisahPdf(bytes, kumpulan, kemajuan = tiadaApa) {
  const src = await muatPdf(bytes);
  const hasil = [];
  for (let k = 0; k < kumpulan.length; k++) {
    kemajuan(k / kumpulan.length, `Menjana fail ${k + 1} daripada ${kumpulan.length}…`);
    await rehat();
    hasil.push(await simpan(await salinHalaman(src, kumpulan[k])));
  }
  kemajuan(1, 'Siap');
  return hasil;
}

/**
 * Susun semula / padam / putar halaman.
 * @param {{index:number, putar?:number}[]} susunan  halaman yang dikekalkan, ikut susunan baharu;
 *   `putar` = tambahan putaran (darjah, gandaan 90) pada putaran sedia ada.
 */
export async function susunPdf(bytes, susunan, kemajuan = tiadaApa) {
  if (!susunan.length) throw new Error('Sekurang-kurangnya satu halaman mesti dikekalkan.');
  const src = await muatPdf(bytes);
  const out = await PDFDocument.create();
  for (let i = 0; i < susunan.length; i++) {
    const { index, putar = 0 } = susunan[i];
    const [hal] = await out.copyPages(src, [index]);
    if (putar) hal.setRotation(degrees((((hal.getRotation().angle + putar) % 360) + 360) % 360));
    out.addPage(hal);
    if (i % 5 === 4) { kemajuan(i / susunan.length, `Halaman ${i + 1}/${susunan.length}`); await rehat(); }
  }
  kemajuan(0.97, 'Menyimpan…');
  return simpan(out);
}

/** Putar halaman terpilih (tanpa salin dokumen — kekalkan bookmark/borang). */
export async function putarPdf(bytes, putaranIkutIndeks, kemajuan = tiadaApa) {
  const doc = await muatPdf(bytes);
  const halaman = doc.getPages();
  let n = 0;
  for (const [i, d] of Object.entries(putaranIkutIndeks)) {
    const hal = halaman[Number(i)];
    if (!hal || !d) continue;
    hal.setRotation(degrees((((hal.getRotation().angle + Number(d)) % 360) + 360) % 360));
    if (++n % 20 === 0) { kemajuan(n / halaman.length, 'Memutar…'); await rehat(); }
  }
  kemajuan(0.97, 'Menyimpan…');
  return simpan(doc);
}

async function benamImej(doc, imej) {
  if (imej.jenis === 'png') return doc.embedPng(imej.data);
  if (imej.jenis === 'jpg' || imej.jenis === 'jpeg') return doc.embedJpg(imej.data);
  throw new Error('Format imej tidak disokong (guna JPG atau PNG).');
}

/**
 * Gambar ke PDF.
 * @param {{data:Uint8Array, jenis:'jpg'|'png', lebar:number, tinggi:number}[]} gambar  lebar/tinggi dalam piksel
 * @param {{saiz?:'A4'|'Letter'|'ikut', orientasi?:'auto'|'potret'|'landskap', margin?:number, perHalaman?:number, jarak?:number}} opsyen
 */
export async function gambarKePdf(gambar, opsyen = {}, kemajuan = tiadaApa) {
  if (!gambar.length) throw new Error('Tiada gambar dipilih.');
  const { saiz = 'A4', orientasi = 'auto', margin = 0, perHalaman = 1, jarak = 12 } = opsyen;
  const doc = await PDFDocument.create();
  doc.setTitle('Gambar ke PDF');
  const n = Math.max(1, perHalaman | 0);
  for (let i = 0; i < gambar.length; i += n) {
    const set = gambar.slice(i, i + n);
    let w, h;
    if (n === 1) [w, h] = saizHalamanGambar(saiz, orientasi, set[0].lebar, set[0].tinggi);
    else [w, h] = saizHalamanGambar(saiz === 'ikut' ? 'A4' : saiz, orientasi === 'auto' ? 'potret' : orientasi, 1, 1);
    const m = n === 1 && saiz === 'ikut' ? 0 : margin;
    const hal = doc.addPage([w, h]);
    const sel = n === 1 ? [{ x: m, y: m, lebar: w - 2 * m, tinggi: h - 2 * m }] : selGrid(n, w, h, m, jarak);
    for (let j = 0; j < set.length; j++) {
      const img = await benamImej(doc, set[j]);
      const s = sel[j];
      const f = muatDalam(img.width, img.height, s.lebar, s.tinggi);
      hal.drawImage(img, { x: s.x + f.dx, y: s.y + f.dy, width: f.lebar, height: f.tinggi });
      kemajuan((i + j + 1) / gambar.length, `Gambar ${i + j + 1}/${gambar.length}`);
      await rehat();
    }
  }
  kemajuan(0.98, 'Menyimpan…');
  return simpan(doc);
}

function kotakHalaman(hal) {
  const c = hal.getCropBox();
  return { x0: c.x, y0: c.y, lebar: c.width, tinggi: c.height };
}

/**
 * Letak imej (tandatangan/cop) pada halaman.
 * @param {{data:Uint8Array, jenis:'png'|'jpg'}[]} imej
 * @param {{halaman:number, imej:number, rect:{x:number,y:number,w:number,h:number}}[]} letakan  rect = pecahan visual
 */
export async function letakImej(bytes, imej, letakan, kemajuan = tiadaApa) {
  if (!letakan.length) throw new Error('Belum ada tandatangan/cop diletakkan pada mana-mana halaman.');
  const doc = await muatPdf(bytes);
  const halaman = doc.getPages();
  const dibenam = new Map();
  for (let i = 0; i < letakan.length; i++) {
    const l = letakan[i];
    const hal = halaman[l.halaman];
    if (!hal) continue;
    if (!dibenam.has(l.imej)) dibenam.set(l.imej, await benamImej(doc, imej[l.imej]));
    const p = rectVisualKePdf(l.rect, kotakHalaman(hal), hal.getRotation().angle);
    hal.drawImage(dibenam.get(l.imej), { x: p.x, y: p.y, width: p.width, height: p.height, rotate: degrees(p.rotate) });
    if (i % 10 === 9) { kemajuan(i / letakan.length, 'Meletakkan…'); await rehat(); }
  }
  kemajuan(0.97, 'Menyimpan…');
  return simpan(doc);
}

/** "#rrggbb" → rgb() pdf-lib. */
export function warnaHex(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  const n = m ? parseInt(m[1], 16) : 0x888888;
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Buang aksara yang tidak boleh dikod oleh fon standard (WinAnsi). */
export function teksSelamat(teks) {
  return String(teks ?? '')
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-')
    .replace(/[^\x20-\x7e\xa0-\xff]/g, '')
    .trim();
}

/** Pusat-pusat jubin (koordinat PDF) yang meliputi halaman. */
function pusatJubin(kotak, langkahX, langkahY) {
  const out = [];
  const { x0, y0, lebar, tinggi } = kotak;
  const nx = Math.max(1, Math.ceil(lebar / langkahX) + 1), ny = Math.max(1, Math.ceil(tinggi / langkahY) + 1);
  const ox = x0 + (lebar - (nx - 1) * langkahX) / 2, oy = y0 + (tinggi - (ny - 1) * langkahY) / 2;
  for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) out.push([ox + c * langkahX + (r % 2 ? langkahX / 2 : 0), oy + r * langkahY]);
  return out;
}

/**
 * Tera air (watermark).
 * @param {object} o
 * @param {'teks'|'imej'} o.jenis
 * @param {number[]|null} o.halaman  indeks 0-based; null = semua
 * @param {number} o.legap  0..1
 * @param {'tengah'|'jubin'} o.susunan
 * @param {string} [o.teks] @param {number} [o.saizFon] @param {string} [o.warna] @param {number} [o.sudut]
 * @param {{data:Uint8Array,jenis:string}} [o.imej] @param {number} [o.skala]  lebar imej sebagai pecahan lebar halaman
 */
export async function tambahWatermark(bytes, o, kemajuan = tiadaApa) {
  const doc = await muatPdf(bytes);
  const semua = doc.getPages();
  const indeks = o.halaman ?? semua.map((_, i) => i);
  const legap = Math.min(Math.max(Number(o.legap ?? 0.25), 0.02), 1);
  const sudut = Number(o.sudut ?? 0);
  let fon, teks, img;
  if (o.jenis === 'imej') {
    if (!o.imej) throw new Error('Sila pilih imej tera air.');
    img = await benamImej(doc, o.imej);
  } else {
    teks = teksSelamat(o.teks);
    if (!teks) throw new Error('Sila masukkan teks tera air (huruf rumi sahaja).');
    fon = await doc.embedFont(StandardFonts.HelveticaBold);
  }
  const warna = warnaHex(o.warna);
  for (let k = 0; k < indeks.length; k++) {
    const hal = semua[indeks[k]];
    if (!hal) continue;
    const kotak = kotakHalaman(hal);
    const rot = hal.getRotation().angle;
    const [vw] = saizVisual(kotak.lebar, kotak.tinggi, rot);
    let lebar, tinggi, lukis;
    if (img) {
      lebar = vw * Math.min(Math.max(Number(o.skala ?? 0.5), 0.05), 1.5);
      tinggi = lebar * (img.height / img.width);
      lukis = (p) => hal.drawImage(img, { x: p.x, y: p.y, width: lebar, height: tinggi, rotate: degrees(p.rotate), opacity: legap });
    } else {
      const saiz = Math.max(6, Number(o.saizFon) || 60);
      lebar = fon.widthOfTextAtSize(teks, saiz);
      tinggi = fon.heightAtSize(saiz, { descender: false }) * 0.8;
      lukis = (p) => hal.drawText(teks, { x: p.x, y: p.y, size: saiz, font: fon, color: warna, opacity: legap, rotate: degrees(p.rotate) });
    }
    const pusat = o.susunan === 'jubin'
      ? pusatJubin(kotak, Math.max(lebar * 0.9, 60) + 80, Math.max(tinggi * 3, 60) + 60)
      : [[kotak.x0 + kotak.lebar / 2, kotak.y0 + kotak.tinggi / 2]];
    for (const [cx, cy] of pusat) lukis(letakBerpusat(cx, cy, lebar, tinggi, sudut, rot));
    if (k % 5 === 4) { kemajuan(k / indeks.length, `Halaman ${k + 1}/${indeks.length}`); await rehat(); }
  }
  kemajuan(0.97, 'Menyimpan…');
  return simpan(doc);
}

/** Ambil nama Filter imej (null jika berbilang/tiada). */
function satuFilter(dict) {
  const f = dict.get(PDFName.of('Filter'));
  if (f instanceof PDFName) return f.asString();
  if (f instanceof PDFArray && f.size() === 1) return f.get(0).asString?.() ?? null;
  return f ? 'berbilang' : null;
}

function nombor(dict, kunci, ctx) {
  const v = ctx.lookup(dict.get(PDFName.of(kunci)));
  return v instanceof PDFNumber ? v.asNumber() : null;
}

/** Bilangan komponen warna (1/3/4) atau null jika tidak disokong. */
function komponenWarna(dict, ctx) {
  const cs = ctx.lookup(dict.get(PDFName.of('ColorSpace')));
  if (cs instanceof PDFName) return { '/DeviceRGB': 3, '/DeviceGray': 1, '/DeviceCMYK': 4, '/CalRGB': 3, '/CalGray': 1 }[cs.asString()] ?? null;
  if (cs instanceof PDFArray) {
    const jenis = cs.get(0)?.asString?.();
    if (jenis === '/ICCBased') {
      const aliran = ctx.lookup(cs.get(1));
      const n = aliran?.dict?.get(PDFName.of('N'));
      return n instanceof PDFNumber ? n.asNumber() : null;
    }
    if (jenis === '/CalRGB') return 3;
    if (jenis === '/CalGray') return 1;
  }
  return null;
}

/**
 * Mampat imej dalam PDF (teks & vektor kekal). Pengekod imej disuntik (pelayar guna kanvas):
 *   kodSemula({ jenis:'jpeg'|'mentah', data, lebar, tinggi, komponen, bolehSkala }) →
 *     Promise<{ data:Uint8Array (JPEG), lebar, tinggi } | null>
 * Imej hanya diganti jika hasilnya lebih kecil.
 * @returns {Promise<{bytes:Uint8Array, diganti:number, jumlahImej:number}>}
 */
export async function mampatImejPdf(bytes, { kodSemula, minBait = 12 * 1024, kemajuan = tiadaApa } = {}) {
  const doc = await muatPdf(bytes);
  const ctx = doc.context;
  const calon = [];
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const d = obj.dict;
    if (d.get(PDFName.of('Subtype'))?.asString?.() !== '/Image') continue;
    calon.push([ref, obj]);
  }
  let diganti = 0;
  for (let i = 0; i < calon.length; i++) {
    const [ref, obj] = calon[i];
    kemajuan(i / calon.length, `Imej ${i + 1}/${calon.length}`);
    await rehat();
    const d = obj.dict;
    if (obj.contents.length < minBait) continue;
    if (d.get(PDFName.of('ImageMask')) || d.get(PDFName.of('Decode')) || d.get(PDFName.of('Mask'))) continue;
    const lebar = nombor(d, 'Width', ctx), tinggi = nombor(d, 'Height', ctx);
    const bpc = nombor(d, 'BitsPerComponent', ctx);
    const komponen = komponenWarna(d, ctx);
    if (!lebar || !tinggi || !komponen || komponen === 4) continue;
    const filter = satuFilter(d);
    let input;
    if (filter === '/DCTDecode') {
      input = { jenis: 'jpeg', data: obj.contents };
    } else if (filter === '/FlateDecode' && bpc === 8 && !d.get(PDFName.of('DecodeParms'))) {
      let piksel;
      try { piksel = decodePDFRawStream(obj).decode(); } catch { continue; }
      if (piksel.length < lebar * tinggi * komponen) continue;
      input = { jenis: 'mentah', data: piksel };
    } else continue;
    let hasil = null;
    try {
      hasil = await kodSemula({ ...input, lebar, tinggi, komponen, bolehSkala: !d.get(PDFName.of('SMask')) });
    } catch { hasil = null; }
    if (!hasil || !hasil.data || hasil.data.length >= obj.contents.length * 0.95) continue;
    const baru = PDFDict.withContext(ctx);
    for (const [k, v] of d.entries()) baru.set(k, v);
    baru.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
    baru.set(PDFName.of('Width'), PDFNumber.of(hasil.lebar));
    baru.set(PDFName.of('Height'), PDFNumber.of(hasil.tinggi));
    baru.set(PDFName.of('ColorSpace'), PDFName.of(hasil.komponen === 1 ? 'DeviceGray' : 'DeviceRGB'));
    baru.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8));
    baru.delete(PDFName.of('DecodeParms'));
    baru.set(PDFName.of('Length'), PDFNumber.of(hasil.data.length));
    ctx.assign(ref, PDFRawStream.of(baru, hasil.data));
    diganti++;
  }
  kemajuan(0.97, 'Menyimpan…');
  await rehat();
  return { bytes: await simpan(doc), diganti, jumlahImej: calon.length };
}

/**
 * Bina PDF daripada imej JPEG setiap halaman (mampatan "kuat"/rasterkan).
 * @param {{data:Uint8Array, lebarPt:number, tinggiPt:number}[]} halaman
 */
export async function pdfDaripadaImejHalaman(halaman, kemajuan = tiadaApa) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < halaman.length; i++) {
    const h = halaman[i];
    const img = await doc.embedJpg(h.data);
    doc.addPage([h.lebarPt, h.tinggiPt]).drawImage(img, { x: 0, y: 0, width: h.lebarPt, height: h.tinggiPt });
    if (i % 5 === 4) { kemajuan(i / halaman.length, 'Membina PDF…'); await rehat(); }
  }
  return simpan(doc);
}

/** Salin satu halaman sahaja (untuk pratonton tera air yang cepat). */
export async function satuHalaman(bytes, indeks) {
  const src = await muatPdf(bytes);
  return simpan(await salinHalaman(src, [Math.min(indeks, src.getPageCount() - 1)]));
}
