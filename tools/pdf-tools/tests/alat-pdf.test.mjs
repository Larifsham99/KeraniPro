// Ujian Alat PDF — jalankan: node --test tools/pdf-tools/tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import {
  tafsirKumpulan, tafsirHalaman, teksJulat, pecahSetiap, formatSaiz, peratusJimat,
  namaFailHasil, failBesar, pindah, normalSudut
} from '../lib/halaman.js';
import { buatZip, crc32 } from '../lib/zip.js';
import { visualKePdf, rectVisualKePdf, letakBerpusat, muatDalam, selGrid, saizHalamanGambar, hadkanRect, putarVektor } from '../lib/geometri.js';
import * as ops from '../lib/ops.js';
import { PDFDocument, PDFName, degrees } from '../vendor/pdf-lib.esm.min.js';

const dekat = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);

// ---------- halaman.js ----------
test('tafsirKumpulan: julat, tunggal, terbuka, terbalik', () => {
  assert.deepEqual(tafsirKumpulan('1-3, 5', 10), [[0, 1, 2], [4]]);
  assert.deepEqual(tafsirKumpulan('8-', 10), [[7, 8, 9]]);
  assert.deepEqual(tafsirKumpulan('-2', 10), [[0, 1]]);
  assert.deepEqual(tafsirKumpulan('3-1', 5), [[2, 1, 0]]);
  assert.deepEqual(tafsirKumpulan(' 2 – 3 ;4', 5), [[1, 2], [3]]);
});

test('tafsirKumpulan: ralat dalam BM', () => {
  assert.throws(() => tafsirKumpulan('', 5), /masukkan/);
  assert.throws(() => tafsirKumpulan('0', 5), /bermula dari 1/);
  assert.throws(() => tafsirKumpulan('7', 5), /hanya ada 5/);
  assert.throws(() => tafsirKumpulan('abc', 5), /bukan julat/);
  assert.throws(() => tafsirKumpulan('-', 5), /bukan julat/);
});

test('tafsirHalaman unik & tersusun; teksJulat songsang', () => {
  assert.deepEqual(tafsirHalaman('5, 1-3, 2', 6), [0, 1, 2, 4]);
  assert.equal(teksJulat([0, 1, 2, 4, 6, 7]), '1-3, 5, 7-8');
  assert.equal(teksJulat([]), '');
});

test('pecahSetiap', () => {
  assert.deepEqual(pecahSetiap(2, 5), [[0, 1], [2, 3], [4]]);
  assert.throws(() => pecahSetiap(0, 5));
});

test('formatSaiz, peratusJimat, namaFailHasil, failBesar, pindah, normalSudut', () => {
  assert.equal(formatSaiz(500), '500 B');
  assert.equal(formatSaiz(1536), '1.5 KB');
  assert.equal(formatSaiz(5 * 1024 * 1024), '5 MB');
  assert.equal(peratusJimat(1000, 250), 75);
  assert.equal(peratusJimat(0, 10), 0);
  assert.equal(namaFailHasil('Surat Rasmi.PDF', 'gabung'), 'Surat Rasmi-gabung.pdf');
  assert.equal(namaFailHasil('a/b:c.pdf', 'x', 'zip'), 'a-b-c-x.zip');
  assert.equal(namaFailHasil('', ''), 'dokumen.pdf');
  assert.equal(failBesar([10 * 1024 * 1024, 11 * 1024 * 1024]), true);
  assert.equal(failBesar([1024]), false);
  assert.deepEqual(pindah(['a', 'b', 'c', 'd'], 0, 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(pindah(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']);
  assert.equal(normalSudut(-90), 270);
  assert.equal(normalSudut(450), 90);
});

// ---------- zip.js ----------
test('crc32 nilai rujukan', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('buatZip: struktur sah & nama unik', () => {
  const a = new TextEncoder().encode('hello'), b = new Uint8Array([1, 2, 3]);
  const z = buatZip([{ nama: 'hal-1.pdf', data: a }, { nama: 'hal-1.pdf', data: b }]);
  const dv = new DataView(z.buffer);
  assert.equal(dv.getUint32(0, true), 0x04034b50);
  const eocd = z.length - 22;
  assert.equal(dv.getUint32(eocd, true), 0x06054b50);
  assert.equal(dv.getUint16(eocd + 10, true), 2);
  const mulaPusat = dv.getUint32(eocd + 16, true);
  assert.equal(dv.getUint32(mulaPusat, true), 0x02014b50);
  const nama = [];
  let p = mulaPusat;
  for (let i = 0; i < 2; i++) {
    const n = dv.getUint16(p + 28, true);
    nama.push(new TextDecoder().decode(z.subarray(p + 46, p + 46 + n)));
    const off = dv.getUint32(p + 42, true);
    const sz = dv.getUint32(off + 18, true), nl = dv.getUint16(off + 26, true);
    const data = z.subarray(off + 30 + nl, off + 30 + nl + sz);
    assert.equal(crc32(data), dv.getUint32(p + 16, true));
    p += 46 + n;
  }
  assert.deepEqual(nama, ['hal-1.pdf', 'hal-1-2.pdf']);
});

// ---------- geometri.js ----------
const KOTAK = { x0: 0, y0: 0, lebar: 600, tinggi: 800 };

test('visualKePdf untuk setiap putaran', () => {
  assert.deepEqual(visualKePdf(0, 0, KOTAK, 0), { x: 0, y: 800 });
  // 90°: kiri-atas visual = kiri-bawah PDF; kanan visual = +y PDF
  assert.deepEqual(visualKePdf(0, 0, KOTAK, 90), { x: 0, y: 0 });
  assert.deepEqual(visualKePdf(800, 0, KOTAK, 90), { x: 0, y: 800 });
  assert.deepEqual(visualKePdf(0, 0, KOTAK, 180), { x: 600, y: 0 });
  assert.deepEqual(visualKePdf(0, 0, KOTAK, 270), { x: 600, y: 800 });
  assert.deepEqual(visualKePdf(0, 600, KOTAK, 270), { x: 0, y: 800 });
  assert.deepEqual(visualKePdf(10, 20, { ...KOTAK, x0: 5, y0: 7 }, 0), { x: 15, y: 787 });
});

test('rectVisualKePdf: tanpa putaran & diputar 90', () => {
  const r = rectVisualKePdf({ x: 0.5, y: 0.5, w: 0.25, h: 0.1 }, KOTAK, 0);
  assert.deepEqual(r, { x: 300, y: 320, width: 150, height: 80, rotate: 0 });
  const r90 = rectVisualKePdf({ x: 0, y: 0.9, w: 0.5, h: 0.1 }, KOTAK, 90);
  // visual 800×600; kiri-bawah visual (0, 600) → PDF (600, 0)
  assert.deepEqual(r90, { x: 600, y: 0, width: 400, height: 60, rotate: 90 });
});

test('letakBerpusat: pusat objek diputar tepat di (cx, cy)', () => {
  for (const [sudut, rot] of [[0, 0], [45, 0], [30, 90], [-45, 270]]) {
    const p = letakBerpusat(300, 400, 200, 40, sudut, rot);
    const d = putarVektor(100, 20, p.rotate);
    dekat(p.x + d.x, 300); dekat(p.y + d.y, 400);
    assert.equal(p.rotate, sudut + rot);
  }
});

test('muatDalam, selGrid, saizHalamanGambar, hadkanRect', () => {
  const f = muatDalam(200, 100, 100, 100);
  assert.deepEqual([f.lebar, f.tinggi, f.dx, f.dy], [100, 50, 0, 25]);
  const sel = selGrid(4, 600, 800, 10, 10);
  assert.equal(sel.length, 4);
  dekat(sel[0].x, 10); dekat(sel[0].y + sel[0].tinggi, 790); dekat(sel[3].x + sel[3].lebar, 590); dekat(sel[3].y, 10);
  assert.deepEqual(saizHalamanGambar('A4', 'auto', 400, 300), [841.89, 595.28]);
  assert.deepEqual(saizHalamanGambar('A4', 'potret', 400, 300), [595.28, 841.89]);
  assert.deepEqual(saizHalamanGambar('ikut', 'auto', 400, 300), [300, 225]);
  assert.deepEqual(hadkanRect({ x: 0.9, y: -1, w: 0.2, h: 0.2 }), { x: 0.8, y: 0, w: 0.2, h: 0.2 });
});

// ---------- ops.js (pdf-lib) ----------
async function pdfContoh(bil, { saiz = [600, 800], putar = 0 } = {}) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < bil; i++) {
    const p = doc.addPage(saiz);
    p.drawText(`Halaman ${i + 1}`, { x: 50, y: 50, size: 20 });
    if (putar) p.setRotation(degrees(putar));
  }
  return doc.save();
}

/** PNG RGB kecil (bising — sukar dimampat) tanpa kebergantungan. */
function pngBising(w, h) {
  const crcB = (buf) => { const b = Buffer.alloc(4); b.writeUInt32BE(crc32(buf)); return b; };
  const chunk = (jenis, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(jenis), data]);
    return Buffer.concat([len, td, crcB(td)]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  let s = 12345;
  for (let y = 0; y < h; y++) for (let x = 0; x < w * 3; x++) { s = (s * 1103515245 + 12345) >>> 0; raw[y * (w * 3 + 1) + 1 + x] = s >>> 24; }
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

test('gabungPdf: jumlah halaman & susunan', async () => {
  const a = await pdfContoh(2), b = await pdfContoh(3, { saiz: [300, 300] });
  const kemajuan = [];
  const out = await PDFDocument.load(await ops.gabungPdf([b, a], (f) => kemajuan.push(f)));
  assert.equal(out.getPageCount(), 5);
  assert.equal(out.getPage(0).getWidth(), 300);
  assert.equal(out.getPage(3).getWidth(), 600);
  assert.ok(kemajuan.length > 0);
});

test('pisahPdf: setiap kumpulan satu fail', async () => {
  const src = await pdfContoh(5);
  const hasil = await ops.pisahPdf(src, [[0, 1], [4], [2, 3]]);
  const bil = await Promise.all(hasil.map(async (b) => (await PDFDocument.load(b)).getPageCount()));
  assert.deepEqual(bil, [2, 1, 2]);
});

test('susunPdf: susun semula, padam, putar', async () => {
  const src = await pdfContoh(3, { putar: 90 });
  const out = await PDFDocument.load(await ops.susunPdf(src, [{ index: 2 }, { index: 0, putar: 270 }]));
  assert.equal(out.getPageCount(), 2);
  assert.equal(out.getPage(0).getRotation().angle, 90);
  assert.equal(out.getPage(1).getRotation().angle, 0);
  await assert.rejects(() => ops.susunPdf(src, []), /Sekurang-kurangnya/);
});

test('putarPdf: hanya halaman dipilih', async () => {
  const src = await pdfContoh(3);
  const out = await PDFDocument.load(await ops.putarPdf(src, { 1: 90, 2: -90 }));
  assert.deepEqual(out.getPages().map((p) => p.getRotation().angle), [0, 90, 270]);
});

test('gambarKePdf: satu & grid', async () => {
  const png = pngBising(40, 20);
  const g = { data: png, jenis: 'png', lebar: 40, tinggi: 20 };
  const satu = await PDFDocument.load(await ops.gambarKePdf([g, g, g], { saiz: 'A4', orientasi: 'auto' }));
  assert.equal(satu.getPageCount(), 3);
  dekat(satu.getPage(0).getWidth(), 841.89, 0.01); // landskap kerana gambar lebar
  const grid = await PDFDocument.load(await ops.gambarKePdf([g, g, g, g, g], { saiz: 'A4', perHalaman: 4, margin: 20 }));
  assert.equal(grid.getPageCount(), 2);
  const ikut = await PDFDocument.load(await ops.gambarKePdf([g], { saiz: 'ikut' }));
  assert.equal(ikut.getPage(0).getWidth(), 30);
});

test('letakImej & tambahWatermark menghasilkan PDF sah', async () => {
  const src = await pdfContoh(2, { putar: 90 });
  const png = pngBising(10, 10);
  const a = await ops.letakImej(src, [{ data: png, jenis: 'png' }], [{ halaman: 1, imej: 0, rect: { x: 0.1, y: 0.1, w: 0.2, h: 0.1 } }]);
  assert.equal((await PDFDocument.load(a)).getPageCount(), 2);
  await assert.rejects(() => ops.letakImej(src, [], []), /Belum ada/);
  const b = await ops.tambahWatermark(src, { jenis: 'teks', teks: 'SULIT “Dalaman” 中文', saizFon: 50, legap: 0.3, sudut: 45, susunan: 'jubin', halaman: [0] });
  assert.ok(b.length > src.length);
  const c = await ops.tambahWatermark(src, { jenis: 'imej', imej: { data: png, jenis: 'png' }, legap: 0.2, susunan: 'tengah' });
  assert.equal((await PDFDocument.load(c)).getPageCount(), 2);
  await assert.rejects(() => ops.tambahWatermark(src, { jenis: 'teks', teks: '中文' }), /teks tera air/);
});

test('teksSelamat & warnaHex', () => {
  assert.equal(ops.teksSelamat(' “SULIT” – Dalaman 中 '), '"SULIT" - Dalaman');
  const w = ops.warnaHex('#ff0000');
  assert.equal(w.red, 1); assert.equal(w.green, 0);
});

test('mampatImejPdf: imej diganti bila pengekod pulangkan hasil lebih kecil', async () => {
  const doc = await PDFDocument.create();
  const img = await doc.embedPng(pngBising(120, 120));
  doc.addPage([300, 300]).drawImage(img, { x: 0, y: 0, width: 300, height: 300 });
  const src = await doc.save();
  const dilihat = [];
  const r = await ops.mampatImejPdf(src, { minBait: 0,
    kodSemula: async (inp) => { dilihat.push(inp); return { data: new Uint8Array(100).fill(1), lebar: 60, tinggi: 60, komponen: 3 }; }
  });
  assert.equal(r.diganti, 1);
  assert.equal(dilihat[0].jenis, 'mentah');
  assert.equal(dilihat[0].komponen, 3);
  assert.ok(r.bytes.length < src.length);
  const keluar = await PDFDocument.load(r.bytes);
  let filter = null;
  for (const [, o] of keluar.context.enumerateIndirectObjects()) {
    if (o.dict?.get(PDFName.of('Subtype'))?.asString?.() === '/Image') filter = o.dict.get(PDFName.of('Filter')).asString();
  }
  assert.equal(filter, '/DCTDecode');
  // Pengekod gagal / tidak lebih kecil → tiada perubahan
  const r2 = await ops.mampatImejPdf(src, { minBait: 0, kodSemula: async () => null });
  assert.equal(r2.diganti, 0);
});

test('muatPdf: mesej BM untuk fail bukan PDF', async () => {
  await assert.rejects(() => ops.muatPdf(new TextEncoder().encode('bukan pdf')), /tidak dapat/);
});
