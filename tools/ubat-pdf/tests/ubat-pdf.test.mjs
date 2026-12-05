// Ujian Ubat PDF — jalankan: node --test tools/ubat-pdf/tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { semakBait, kenalJenisLain, offsetXrefSah, formatSaiz, namaFailHasil, peratusUbah, HAD_BESAR } from '../lib/periksa.js';
import { susunDiagnosis, tetapanRatakan, skalaRender, anggarSaizRatakan, halamanContoh, MOD, MAKS_PIKSEL, MAKS_SISI } from '../lib/diagnosis.js';
import { analisisStruktur, baikiRingan, namaFonBersih } from '../lib/struktur.js';
import { PDFDocument, PDFName, StandardFonts } from '../../pdf-tools/vendor/pdf-lib.esm.min.js';

const enc = (s) => new TextEncoder().encode(s);
const kod = (diag) => diag.isu.map((i) => i.kod);

async function pdfMudah({ fon = true, halaman = 2 } = {}) {
  const doc = await PDFDocument.create();
  const f = fon ? await doc.embedFont(StandardFonts.Helvetica) : null;
  for (let i = 0; i < halaman; i++) {
    const p = doc.addPage([300, 400]);
    if (f) p.drawText(`Halaman ${i + 1}`, { x: 20, y: 350, size: 14, font: f });
  }
  return doc.save({ useObjectStreams: false });
}

/** PDF dengan fon TrueType "Arial" yang TIDAK dibenamkan (seperti output sesetengah apl). */
async function pdfFonTakBenam() {
  const doc = await PDFDocument.create();
  const ctx = doc.context;
  const desc = ctx.obj({ Type: 'FontDescriptor', FontName: 'Arial', Flags: 32, FontBBox: [0, 0, 1000, 1000], ItalicAngle: 0, Ascent: 900, Descent: -200, CapHeight: 700, StemV: 80 });
  const fon = ctx.obj({ Type: 'Font', Subtype: 'TrueType', BaseFont: 'ABCDEF+Arial', FirstChar: 32, LastChar: 126, FontDescriptor: ctx.register(desc) });
  const ref = ctx.register(fon);
  const p = doc.addPage([300, 400]);
  p.node.setFontDictionary(PDFName.of('F1'), ref);
  return doc.save({ useObjectStreams: false });
}

// ---------- periksa.js ----------
test('kenalJenisLain: kosong, zip, jpeg, html', () => {
  assert.equal(kenalJenisLain(new Uint8Array()).jenis, 'kosong');
  assert.equal(kenalJenisLain(new Uint8Array([0x50, 0x4b, 3, 4, 0])).jenis, 'zip');
  assert.equal(kenalJenisLain(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])).jenis, 'jpeg');
  assert.equal(kenalJenisLain(enc('  <!DOCTYPE html><html>')).jenis, 'html');
  assert.equal(kenalJenisLain(enc('xyz')), null);
});

test('semakBait: PDF sihat', async () => {
  const b = await pdfMudah();
  const r = semakBait(b);
  assert.equal(r.adaHeader, true);
  assert.equal(r.offsetHeader, 0);
  assert.equal(r.versi, '1.7');
  assert.equal(r.adaEof, true);
  assert.equal(r.startxrefSah, true);
  assert.equal(r.besar, false);
});

test('semakBait: startxref salah, terpotong, sampah di depan', async () => {
  const b = await pdfMudah();
  const s = new TextDecoder('latin1').decode(b);
  const salah = enc(s.replace(/startxref\s+\d+/, 'startxref\n12'));
  assert.equal(semakBait(salah).startxrefSah, false);
  const potong = b.slice(0, Math.floor(b.length * 0.8));
  assert.equal(semakBait(potong).adaEof, false);
  const sampah = new Uint8Array([...enc('JUNK\n'), ...b]);
  const r = semakBait(sampah);
  assert.equal(r.offsetHeader, 5);
  assert.equal(r.startxrefSah, true, 'offset dikira relatif kepada header');
});

test('semakBait: bukan PDF', () => {
  const r = semakBait(new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3]));
  assert.equal(r.adaHeader, false);
  assert.equal(r.jenisLain.jenis, 'zip');
});

test('offsetXrefSah', () => {
  const b = enc('%PDF-1.4\nxref\n0 1\n5 0 obj\n');
  assert.equal(offsetXrefSah(b, 9), true);
  assert.equal(offsetXrefSah(b, 18), true);
  assert.equal(offsetXrefSah(b, 2), false);
  assert.equal(offsetXrefSah(b, 999), false);
});

test('formatSaiz, namaFailHasil, peratusUbah', () => {
  assert.equal(formatSaiz(500), '500 B');
  assert.equal(formatSaiz(1536), '1.5 KB');
  assert.equal(formatSaiz(5 * 1024 * 1024), '5 MB');
  assert.equal(formatSaiz(25 * 1024 * 1024), '25 MB');
  assert.equal(namaFailHasil('Surat Rasmi.PDF', 'rata'), 'Surat Rasmi-rata.pdf');
  assert.equal(namaFailHasil('a/b.pdf', 'dibaiki'), 'a-b-dibaiki.pdf');
  assert.equal(namaFailHasil('', 'x'), 'dokumen-x.pdf');
  assert.equal(peratusUbah(1000, 250), -75);
  assert.equal(peratusUbah(1000, 1500), 50);
  assert.equal(peratusUbah(0, 5), 0);
});

// ---------- struktur.js ----------
test('namaFonBersih buang awalan subset', () => {
  assert.equal(namaFonBersih('ABCDEF+Arial-BoldMT'), 'Arial-BoldMT');
  assert.equal(namaFonBersih('Helvetica'), 'Helvetica');
});

test('analisisStruktur: fon standard vs fon tak dibenam', async () => {
  const a = await analisisStruktur(await pdfMudah());
  assert.equal(a.dimuat, true);
  assert.equal(a.bilHalaman, 2);
  assert.equal(a.disulitkan, false);
  assert.deepEqual(a.fon.map((f) => [f.nama, f.dibenam, f.standard]), [['Helvetica', false, true]]);

  const b = await analisisStruktur(await pdfFonTakBenam());
  assert.deepEqual(b.fon.map((f) => [f.nama, f.dibenam, f.standard]), [['Arial', false, false]]);
});

test('analisisStruktur: kesan penyulitan (trailer /Encrypt)', async () => {
  const s = new TextDecoder('latin1').decode(await pdfMudah());
  const b = Uint8Array.from(s.replace('trailer\n<<', 'trailer\n<<\n/Encrypt 99 0 R'), (c) => c.charCodeAt(0));
  const a = await analisisStruktur(b);
  assert.equal(a.disulitkan, true);
  await assert.rejects(baikiRingan(b), /disulitkan/);
});

test('baikiRingan: betulkan startxref yang salah & kekalkan halaman', async () => {
  const s = new TextDecoder('latin1').decode(await pdfMudah({ halaman: 3 }));
  const rosak = Uint8Array.from(s.replace(/startxref\s+\d+/, 'startxref\n12'), (c) => c.charCodeAt(0));
  assert.equal(semakBait(rosak).startxrefSah, false);
  const { bytes, bilHalaman } = await baikiRingan(rosak);
  assert.equal(bilHalaman, 3);
  const r = semakBait(bytes);
  assert.equal(r.startxrefSah, true);
  assert.equal(r.adaEof, true);
  assert.equal((await PDFDocument.load(bytes)).getPageCount(), 3);
});

test('baikiRingan: fail terpotong masih diselamatkan jika halaman ada', async () => {
  const b = await pdfMudah({ halaman: 2 });
  const s = new TextDecoder('latin1').decode(b);
  const potong = b.slice(0, s.lastIndexOf('xref'));   // buang jadual xref + trailer
  const { bilHalaman } = await baikiRingan(potong);
  assert.equal(bilHalaman, 2);
});

test('baikiRingan: bukan PDF → ralat BM', async () => {
  await assert.rejects(baikiRingan(enc('bukan pdf langsung')), /terlalu rosak|halaman/);
});

// ---------- diagnosis.js ----------
const baitSihat = { saiz: 1000, besar: false, jenisLain: null, adaHeader: true, offsetHeader: 0, versi: '1.7', adaEof: true, baitSelepasEof: 0, adaStartxref: true, startxrefSah: true, nilaiStartxref: 10 };
const strukturSihat = { dimuat: true, ralat: null, disulitkan: false, bilHalaman: 3, fon: [], adaBorang: false, adaXfa: false, objekRosak: 0 };
const pjOk = { status: 'ok', bilHalaman: 3, halamanGagal: [] };

test('diagnosis: fail sihat → tiada isu, cadang ringan', () => {
  const d = susunDiagnosis({ bait: baitSihat, struktur: strukturSihat, pdfjs: pjOk });
  assert.deepEqual(d.isu, []);
  assert.equal(d.cadangan, MOD.RINGAN);
  assert.deepEqual(d.modDibenar, { ringan: true, ratakan: true });
  assert.equal(d.bilHalaman, 3);
});

test('diagnosis: struktur rosak sahaja → cadang ringan', () => {
  const d = susunDiagnosis({ bait: { ...baitSihat, startxrefSah: false, offsetHeader: 3 }, struktur: strukturSihat, pdfjs: pjOk });
  assert.deepEqual(kod(d), ['header-anjak', 'indeks-rosak']);
  assert.equal(d.cadangan, MOD.RINGAN);
  assert.match(d.sebabCadangan, /struktur/);
});

test('diagnosis: fon tak dibenam → cadang ratakan, mesej bahasa mudah', () => {
  const d = susunDiagnosis({
    bait: baitSihat,
    struktur: { ...strukturSihat, fon: [{ nama: 'Arial', subjenis: 'TrueType', dibenam: false, standard: false }, { nama: 'Helvetica', subjenis: 'Type1', dibenam: false, standard: true }] },
    pdfjs: pjOk
  });
  assert.deepEqual(kod(d), ['fon-tak-benam']);
  assert.equal(d.isu[0].tajuk, 'Fon dalam fail ini tak dibenamkan');
  assert.match(d.isu[0].penerangan, /punca fail tak boleh dibuka/);
  assert.match(d.isu[0].penerangan, /Arial/);
  assert.equal(d.cadangan, MOD.RATAKAN);
});

test('diagnosis: fon standard tak dibenam → info sahaja', () => {
  const d = susunDiagnosis({ bait: baitSihat, struktur: { ...strukturSihat, fon: [{ nama: 'Helvetica', dibenam: false, standard: true }] }, pdfjs: pjOk });
  assert.equal(d.isu[0].tahap, 'info');
  assert.equal(d.cadangan, MOD.RINGAN);
});

test('diagnosis: perlu kata laluan → tiada mod sehingga dibuka', () => {
  const d = susunDiagnosis({ bait: baitSihat, struktur: { ...strukturSihat, disulitkan: true }, pdfjs: { status: 'perlu-kata-laluan' } });
  assert.equal(d.perluKataLaluan, true);
  assert.deepEqual(d.modDibenar, { ringan: false, ratakan: false });
  assert.equal(d.cadangan, null);
  assert.match(d.isu[0].penerangan, /tak dapat membukanya tanpa kata laluan/);
  const salah = susunDiagnosis({ bait: baitSihat, struktur: strukturSihat, pdfjs: { status: 'kata-laluan-salah' } });
  assert.match(salah.isu[0].penerangan, /salah/);
});

test('diagnosis: disulitkan tanpa kata laluan buka → ratakan sahaja', () => {
  const d = susunDiagnosis({ bait: baitSihat, struktur: { ...strukturSihat, disulitkan: true }, pdfjs: pjOk });
  assert.deepEqual(kod(d), ['disulitkan']);
  assert.deepEqual(d.modDibenar, { ringan: false, ratakan: true });
  assert.equal(d.cadangan, MOD.RATAKAN);
});

test('diagnosis: rosak teruk → mesej "cuba fail asal lain"', () => {
  const d = susunDiagnosis({ bait: { ...baitSihat, adaEof: false, adaStartxref: false }, struktur: { ...strukturSihat, dimuat: false }, pdfjs: { status: 'gagal' } });
  assert.equal(d.rosakTeruk, true);
  assert.equal(d.cadangan, null);
  assert.ok(kod(d).includes('rosak-teruk'));
  assert.match(d.isu.find((i) => i.kod === 'rosak-teruk').penerangan, /cuba fail asal lain jika ada/);
});

test('diagnosis: pdf.js OK tapi pdf-lib gagal → ratakan', () => {
  const d = susunDiagnosis({ bait: baitSihat, struktur: { ...strukturSihat, dimuat: false }, pdfjs: pjOk });
  assert.equal(d.cadangan, MOD.RATAKAN);
  assert.equal(d.modDibenar.ringan, false);
});

test('diagnosis: fail besar → amaran & cadang mampat', () => {
  const d = susunDiagnosis({ bait: { ...baitSihat, saiz: HAD_BESAR + 1, besar: true }, struktur: strukturSihat, pdfjs: pjOk });
  assert.deepEqual(kod(d), ['besar']);
  assert.equal(d.cadangMampat, true);
});

test('diagnosis: XFA & halaman gagal → ratakan', () => {
  const d = susunDiagnosis({ bait: baitSihat, struktur: { ...strukturSihat, adaXfa: true, adaBorang: true }, pdfjs: { ...pjOk, halamanGagal: [2] } });
  assert.deepEqual(kod(d).sort(), ['halaman-gagal', 'xfa']);
  assert.equal(d.cadangan, MOD.RATAKAN);
});

test('diagnosis: bukan PDF', () => {
  const d = susunDiagnosis({ bait: semakBait(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1])) });
  assert.equal(d.bukanPdf, true);
  assert.match(d.isu[0].tajuk, /gambar JPEG, bukan PDF/);
  assert.deepEqual(d.modDibenar, { ringan: false, ratakan: false });
});

test('tetapanRatakan, skalaRender (dihadkan), anggaran & halaman contoh', () => {
  assert.equal(tetapanRatakan().dpi, 150);
  assert.ok(tetapanRatakan('maksimum').kualiti < tetapanRatakan('sederhana').kualiti);
  const a4 = skalaRender(595, 842, 150);
  assert.ok(Math.abs(a4 - 150 / 72) < 1e-9);
  const poster = skalaRender(2384, 3370, 150);   // A0
  assert.ok(2384 * poster * 3370 * poster <= MAKS_PIKSEL + 1);
  assert.ok(Math.max(2384, 3370) * poster <= MAKS_SISI + 1);
  assert.equal(anggarSaizRatakan([], 5), 0);
  assert.equal(anggarSaizRatakan([1000, 3000], 10), 2000 * 10 + 600 * 10 + 1500);
  assert.deepEqual(halamanContoh(1), [1]);
  assert.deepEqual(halamanContoh(2), [1, 2]);
  assert.deepEqual(halamanContoh(9), [1, 5, 9]);
  assert.deepEqual(halamanContoh(0), []);
});
