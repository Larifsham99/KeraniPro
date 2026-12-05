/**
 * Ubat PDF — lib/render.js (pelayar sahaja)
 * pdf.js untuk buka/diagnosis/render; mod Ratakan: setiap halaman → kanvas → JPEG → PDF baharu (pdf-lib).
 * Halaman diproses SATU DEMI SATU, kanvas diguna semula dan pelayar diberi rehat antara halaman
 * supaya telefon rendah spesifikasi tidak hang.
 *
 * pdf.js & pdf-lib dikongsi dengan modul Alat PDF (salinan tempatan dalam tools/pdf-tools/vendor/).
 */
import { PDFDocument } from '../../pdf-tools/vendor/pdf-lib.esm.min.js';
import { skalaRender } from './diagnosis.js';

let pdfjsPromise = null;

export function muatPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('../../pdf-tools/vendor/pdf.min.mjs').then((m) => {
      m.GlobalWorkerOptions.workerSrc = new URL('../../pdf-tools/vendor/pdf.worker.min.mjs', import.meta.url).href;
      return m;
    });
  }
  return pdfjsPromise;
}

const rehat = () => new Promise((r) => setTimeout(r, 0));

/**
 * Cuba buka dengan pdf.js.
 * @returns {Promise<{status:'ok'|'perlu-kata-laluan'|'kata-laluan-salah'|'gagal', doc?:any, ralat?:string}>}
 */
export async function bukaPdfjs(bytes, kataLaluan) {
  const pdfjs = await muatPdfjs();
  const tugas = pdfjs.getDocument({
    data: bytes.slice(), password: kataLaluan || undefined,
    isEvalSupported: false, disableAutoFetch: true, stopAtErrors: false
  });
  try {
    const doc = await tugas.promise;
    return { status: 'ok', doc };
  } catch (e) {
    try { await tugas.destroy(); } catch { /* abaikan */ }
    if (e?.name === 'PasswordException') {
      return { status: e.code === pdfjs.PasswordResponses.INCORRECT_PASSWORD ? 'kata-laluan-salah' : 'perlu-kata-laluan' };
    }
    return { status: 'gagal', ralat: String(e?.message || e) };
  }
}

/** Semak setiap halaman boleh dibaca. Pulangkan nombor halaman yang gagal. */
export async function semakHalaman(doc, onKemajuan) {
  const gagal = [];
  for (let i = 1; i <= doc.numPages; i++) {
    if (i % 20 === 0) { onKemajuan?.(i, doc.numPages); await rehat(); }
    try { const p = await doc.getPage(i); p.cleanup(); } catch { gagal.push(i); }
  }
  return gagal;
}

/**
 * Render satu halaman ke kanvas pada dpi tertentu.
 * @returns {Promise<{lebarPt:number, tinggiPt:number}>}
 */
export async function renderHalaman(doc, no, { dpi = 150, kanvas, lebarMaks } = {}) {
  const hal = await doc.getPage(no);
  const asas = hal.getViewport({ scale: 1 });
  const skala = lebarMaks ? lebarMaks / asas.width : skalaRender(asas.width, asas.height, dpi);
  const vp = hal.getViewport({ scale: skala });
  kanvas.width = Math.max(1, Math.floor(vp.width));
  kanvas.height = Math.max(1, Math.floor(vp.height));
  const ctx = kanvas.getContext('2d', { alpha: false });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, kanvas.width, kanvas.height);
  await hal.render({ canvasContext: ctx, viewport: vp }).promise;
  hal.cleanup();
  return { lebarPt: asas.width, tinggiPt: asas.height };
}

/** Kanvas → Uint8Array JPEG. */
export function kanvasKeJpeg(kanvas, kualiti = 0.85) {
  return new Promise((resolve, reject) => {
    kanvas.toBlob(async (b) => {
      if (!b) return reject(new Error('Gagal menukar halaman kepada imej (memori peranti mungkin tidak cukup).'));
      resolve(new Uint8Array(await b.arrayBuffer()));
    }, 'image/jpeg', kualiti);
  });
}

/** Saiz JPEG halaman tertentu pada tetapan tertentu (untuk anggaran). */
export async function saizJpegHalaman(doc, no, tetapan) {
  const kanvas = document.createElement('canvas');
  try {
    await renderHalaman(doc, no, { dpi: tetapan.dpi, kanvas });
    return (await kanvasKeJpeg(kanvas, tetapan.kualiti)).length;
  } finally {
    kanvas.width = kanvas.height = 0;
  }
}

export class DibatalkanError extends Error {
  constructor() { super('Proses dibatalkan.'); this.name = 'DibatalkanError'; }
}

/**
 * Mod Ratakan: render setiap halaman jadi imej, bina PDF baharu daripada imej-imej itu.
 * @param {any} doc  dokumen pdf.js (sudah dibuka, termasuk kata laluan jika ada)
 * @param {{dpi:number, kualiti:number}} tetapan
 * @param {{onKemajuan?:(no:number, jumlah:number)=>void, isBatal?:()=>boolean, tajuk?:string}} o
 * @returns {Promise<{bytes:Uint8Array, halamanGagal:number[]}>}
 */
export async function ratakan(doc, tetapan, o = {}) {
  const keluar = await PDFDocument.create();
  keluar.setProducer('KeraniPro Ubat PDF');
  keluar.setCreator('KeraniPro');
  if (o.tajuk) keluar.setTitle(o.tajuk);
  const kanvas = document.createElement('canvas');
  const halamanGagal = [];
  const n = doc.numPages;
  try {
    for (let i = 1; i <= n; i++) {
      if (o.isBatal?.()) throw new DibatalkanError();
      o.onKemajuan?.(i, n);
      await rehat();
      let lebarPt = 595.28, tinggiPt = 841.89, jpeg = null;
      try {
        ({ lebarPt, tinggiPt } = await renderHalaman(doc, i, { dpi: tetapan.dpi, kanvas }));
        jpeg = await kanvasKeJpeg(kanvas, tetapan.kualiti);
      } catch (e) {
        if (e instanceof DibatalkanError) throw e;
        halamanGagal.push(i);
      }
      const hal = keluar.addPage([lebarPt, tinggiPt]);
      if (jpeg) {
        const img = await keluar.embedJpg(jpeg);
        hal.drawImage(img, { x: 0, y: 0, width: lebarPt, height: tinggiPt });
      }
      // Lepaskan memori kanvas antara halaman (penting di iOS).
      kanvas.width = kanvas.height = 1;
    }
    if (o.isBatal?.()) throw new DibatalkanError();
    o.onKemajuan?.(n, n, 'simpan');
    await rehat();
    const bytes = await keluar.save({ useObjectStreams: false });
    return { bytes, halamanGagal };
  } finally {
    kanvas.width = kanvas.height = 0;
  }
}
