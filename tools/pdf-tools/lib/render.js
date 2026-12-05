/**
 * Alat PDF — lib/render.js
 * Render halaman/thumbnail dengan pdf.js (salinan tempatan, dimuat secara malas).
 * Thumbnail dirender satu demi satu (baris gilir) dan hanya bila kelihatan di skrin
 * (IntersectionObserver) — selamat untuk PDF beratus halaman di telefon.
 */
let pdfjsPromise = null;

/** Muat pdf.js (sekali sahaja). */
export function muatPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('../vendor/pdf.min.mjs').then((m) => {
      m.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.min.mjs', import.meta.url).href;
      return m;
    });
  }
  return pdfjsPromise;
}

/**
 * Buka dokumen pdf.js. `bytes` disalin (pdf.js memindahkan buffer ke worker).
 * @returns {Promise<import('pdfjs-dist').PDFDocumentProxy>}
 */
export async function bukaDokumen(bytes) {
  const pdfjs = await muatPdfjs();
  const tugas = pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, disableAutoFetch: true });
  try {
    return await tugas.promise;
  } catch (e) {
    if (e?.name === 'PasswordException') throw new Error('PDF ini dilindungi kata laluan. Buka kunci dahulu sebelum diubah suai.');
    throw new Error('Fail ini tidak dapat dibaca sebagai PDF. Jika fail rosak, cuba modul "Ubat PDF".');
  }
}

/**
 * Render halaman ke kanvas.
 * @param {number} noHalaman  bermula dari 1
 * @param {{lebar?:number, skala?:number, putaranTambahan?:number, kanvas?:HTMLCanvasElement}} o
 */
export async function renderHalaman(doc, noHalaman, o = {}) {
  const hal = await doc.getPage(noHalaman);
  const putaran = (hal.rotate + (o.putaranTambahan || 0)) % 360;
  const asas = hal.getViewport({ scale: 1, rotation: putaran });
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  const skala = (o.skala ?? (o.lebar ? o.lebar / asas.width : 1)) * dpr;
  const vp = hal.getViewport({ scale: skala, rotation: putaran });
  const kanvas = o.kanvas || document.createElement('canvas');
  kanvas.width = Math.max(1, Math.floor(vp.width));
  kanvas.height = Math.max(1, Math.floor(vp.height));
  const ctx = kanvas.getContext('2d', { alpha: false });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, kanvas.width, kanvas.height);
  await hal.render({ canvasContext: ctx, viewport: vp }).promise;
  hal.cleanup();
  return { kanvas, lebarVisual: asas.width, tinggiVisual: asas.height, putaran: hal.rotate };
}

/** Maklumat saiz halaman (titik, seperti dilihat) tanpa render. */
export async function infoHalaman(doc, noHalaman) {
  const hal = await doc.getPage(noHalaman);
  const vp = hal.getViewport({ scale: 1 });
  return { lebar: vp.width, tinggi: vp.height, putaran: hal.rotate };
}

/**
 * Pengurus thumbnail malas. Panggil `daftar(el, doc, noHalaman)` — kanvas dimasukkan ke `el`
 * apabila ia hampir kelihatan. `henti()` untuk bersihkan.
 */
export function pengurusThumbnail({ lebar = 150 } = {}) {
  const giliran = [];
  let sibuk = false, dihentikan = false;
  const pemerhati = 'IntersectionObserver' in globalThis
    ? new IntersectionObserver((entri) => {
      for (const e of entri) {
        if (!e.isIntersecting) continue;
        pemerhati.unobserve(e.target);
        const tugas = e.target._ptTugas;
        if (tugas) { giliran.push(tugas); jalan(); }
      }
    }, { rootMargin: '300px' })
    : null;

  async function jalan() {
    if (sibuk || dihentikan) return;
    sibuk = true;
    while (giliran.length && !dihentikan) {
      const t = giliran.shift();
      try {
        const { kanvas } = await renderHalaman(t.doc, t.no, { lebar });
        kanvas.className = 'pt-thumb__kanvas';
        t.el.replaceChildren(kanvas);
      } catch {
        t.el.textContent = '⚠';
      }
    }
    sibuk = false;
  }

  return {
    daftar(el, doc, no) {
      const tugas = { el, doc, no };
      if (pemerhati) { el._ptTugas = tugas; pemerhati.observe(el); } else { giliran.push(tugas); jalan(); }
    },
    henti() { dihentikan = true; giliran.length = 0; pemerhati?.disconnect(); }
  };
}

/** Kanvas → Uint8Array JPEG. */
export function kanvasKeJpeg(kanvas, kualiti = 0.8) {
  return new Promise((resolve, reject) => {
    kanvas.toBlob(async (b) => {
      if (!b) return reject(new Error('Gagal menukar imej.'));
      resolve(new Uint8Array(await b.arrayBuffer()));
    }, 'image/jpeg', kualiti);
  });
}

/** Kanvas → Uint8Array PNG. */
export function kanvasKePng(kanvas) {
  return new Promise((resolve, reject) => {
    kanvas.toBlob(async (b) => (b ? resolve(new Uint8Array(await b.arrayBuffer())) : reject(new Error('Gagal menukar imej.'))), 'image/png');
  });
}
