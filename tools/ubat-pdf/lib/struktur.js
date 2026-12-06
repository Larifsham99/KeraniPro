/**
 * Ubat PDF — lib/struktur.js
 * Analisis struktur dalaman PDF dengan pdf-lib (tiada DOM — boleh diuji dalam Node):
 * penyulitan, bilangan halaman, fon yang tidak dibenamkan, borang XFA.
 * Juga mod "Baiki Ringan": tulis semula keseluruhan fail dengan jadual xref baharu.
 *
 * pdf-lib dikongsi dengan modul Alat PDF (salinan tempatan, offline) — tidak disalin dua kali.
 */
import { PDFDocument, PDFDict, PDFName, PDFArray, PDFRef } from '../../pdf-tools/vendor/pdf-lib.esm.min.js';

/** 14 fon standard PDF — semua pembaca wajib menyediakannya, jadi tak dibenam pun biasanya OK. */
export const FON_STANDARD = new Set([
  'Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic',
  'Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique',
  'Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique',
  'Symbol', 'ZapfDingbats'
]);

/** Buang awalan subset "ABCDEF+" daripada nama fon. */
export const namaFonBersih = (n) => String(n || '').replace(/^\/?/, '').replace(/^[A-Z]{6}\+/, '');

const ambil = (ctx, obj) => (obj instanceof PDFRef ? ctx.lookup(obj) : obj);
const nama = (dict, k) => {
  const v = dict.get(PDFName.of(k));
  return v instanceof PDFName ? v.decodeText() : null;
};

/** Adakah FontDescriptor mengandungi fail fon terbenam? */
function adaFailFon(ctx, desc) {
  const d = ambil(ctx, desc);
  if (!(d instanceof PDFDict)) return false;
  return ['FontFile', 'FontFile2', 'FontFile3'].some((k) => d.has(PDFName.of(k)));
}

/**
 * Senarai fon dalam dokumen pdf-lib.
 * @returns {{nama:string, subjenis:string, dibenam:boolean, standard:boolean}[]}
 */
export function senaraiFon(doc) {
  const ctx = doc.context;
  const peta = new Map();
  for (const [, obj] of ctx.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFDict)) continue;
    if (nama(obj, 'Type') !== 'Font') continue;
    const subjenis = nama(obj, 'Subtype') || '?';
    // CIDFont dikira melalui induk Type0; Type3 sentiasa "dibenam" (glif dalam fail).
    if (subjenis === 'CIDFontType0' || subjenis === 'CIDFontType2') continue;
    const n = namaFonBersih(nama(obj, 'BaseFont') || (subjenis === 'Type3' ? 'Type3' : 'Tanpa nama'));
    let dibenam;
    if (subjenis === 'Type3') {
      dibenam = true;
    } else if (subjenis === 'Type0') {
      const desc = ambil(ctx, obj.get(PDFName.of('DescendantFonts')));
      const anak = desc instanceof PDFArray && desc.size() ? ambil(ctx, desc.get(0)) : null;
      dibenam = anak instanceof PDFDict && adaFailFon(ctx, anak.get(PDFName.of('FontDescriptor')));
    } else {
      dibenam = adaFailFon(ctx, obj.get(PDFName.of('FontDescriptor')));
    }
    const kunci = `${n}|${subjenis}`;
    const sedia = peta.get(kunci);
    if (sedia) sedia.dibenam = sedia.dibenam && dibenam;
    else peta.set(kunci, { nama: n, subjenis, dibenam, standard: FON_STANDARD.has(n) });
  }
  return [...peta.values()];
}

/** Buka dengan pdf-lib secara toleran (tidak gagal pada objek rosak/penyulitan). */
export function bukaPdfLib(bytes) {
  return PDFDocument.load(bytes, {
    ignoreEncryption: true, throwOnInvalidObject: false, updateMetadata: false
  });
}

/**
 * Analisis struktur.
 * @returns {Promise<{dimuat:boolean, ralat:string|null, disulitkan:boolean, bilHalaman:number|null,
 *   fon:Array, adaBorang:boolean, adaXfa:boolean, objekRosak:number}>}
 */
export async function analisisStruktur(bytes) {
  const hasil = { dimuat: false, ralat: null, disulitkan: false, bilHalaman: null, fon: [], adaBorang: false, adaXfa: false, objekRosak: 0 };
  let doc;
  try {
    doc = await bukaPdfLib(bytes);
  } catch (e) {
    hasil.ralat = String(e?.message || e);
    return hasil;
  }
  hasil.dimuat = true;
  hasil.disulitkan = !!doc.isEncrypted || !!doc.context.trailerInfo?.Encrypt;
  try { hasil.bilHalaman = doc.getPageCount(); } catch { hasil.bilHalaman = null; }
  try { hasil.fon = senaraiFon(doc); } catch { hasil.fon = []; }
  try {
    const acro = ambil(doc.context, doc.catalog.get(PDFName.of('AcroForm')));
    if (acro instanceof PDFDict) {
      const medan = ambil(doc.context, acro.get(PDFName.of('Fields')));
      hasil.adaBorang = medan instanceof PDFArray ? medan.size() > 0 : false;
      hasil.adaXfa = acro.has(PDFName.of('XFA'));
    }
  } catch { /* abaikan */ }
  try {
    for (const [, obj] of doc.context.enumerateIndirectObjects()) {
      if (obj?.constructor?.name === 'PDFInvalidObject') hasil.objekRosak++;
    }
  } catch { /* abaikan */ }
  return hasil;
}

/**
 * Mod Baiki Ringan: baca semula fail dan tulis semula keseluruhan struktur
 * (jadual xref klasik baharu, tiada object stream — paling serasi dengan pembaca lama).
 * Teks kekal boleh dipilih kerana kandungan halaman tidak diubah.
 * @param {Uint8Array} bytes
 * @param {{onKemajuan?:(teks:string)=>void}} [o]
 * @returns {Promise<{bytes:Uint8Array, bilHalaman:number}>}
 */
export async function baikiRingan(bytes, o = {}) {
  o.onKemajuan?.('Membaca struktur fail…');
  let doc;
  try {
    doc = await bukaPdfLib(bytes);
  } catch {
    throw new Error('Struktur fail ini terlalu rosak untuk dibaiki secara ringan. Cuba mod Ratakan, atau gunakan fail asal lain jika ada.');
  }
  if (doc.isEncrypted || doc.context.trailerInfo?.Encrypt) {
    throw new Error('Fail ini disulitkan — mod Baiki Ringan tidak dapat membuka kuncinya. Gunakan mod Ratakan (dengan kata laluan jika diminta).');
  }
  let bilHalaman = 0;
  try { bilHalaman = doc.getPageCount(); } catch { bilHalaman = 0; }
  if (!bilHalaman) {
    throw new Error('Senarai halaman dalam fail ini rosak — tiada halaman dapat ditemui. Cuba mod Ratakan.');
  }
  o.onKemajuan?.('Menulis semula fail…');
  // Rujukan "/Info" yang rosak boleh menggagalkan simpanan — tetapkan producer yang sah.
  try { doc.setProducer('KeraniPro Ubat PDF'); } catch { /* abaikan */ }
  const keluar = await doc.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false });
  return { bytes: keluar, bilHalaman };
}
