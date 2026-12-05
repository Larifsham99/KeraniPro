/**
 * Surat Rasmi — lib/render-pdf.js
 * Tukar model blok (lib/compose.js) kepada dokumen pdfmake dan jana PDF.
 *
 * Fon Arimo (metrik serasi Arial, lesen OFL) dibenamkan ke dalam PDF dari vendor/fonts/,
 * jadi surat kelihatan sama di semua peranti — tidak bergantung pada fon sistem.
 * pdfmake dimuat secara malas (lazy) dari vendor/pdfmake.min.js — berfungsi offline.
 */
import { parseInline, lines } from './format.js';
import { marginPt, contentW, geometriKepala, geometriTtd, sediakanImej, latarHalaman2, atasHalaman2Pt } from './susun-atur.js';

const BASE = new URL('../vendor/', import.meta.url).href;

export const FONTS = {
  Arimo: {
    normal: BASE + 'fonts/Arimo-Regular.ttf',
    bold: BASE + 'fonts/Arimo-Bold.ttf',
    italics: BASE + 'fonts/Arimo-Italic.ttf',
    bolditalics: BASE + 'fonts/Arimo-BoldItalic.ttf'
  }
};

let pdfMakePromise = null;

/** Muat pdfmake (sekali sahaja). */
export function loadPdfMake() {
  if (globalThis.pdfMake?.createPdf) return Promise.resolve(globalThis.pdfMake);
  if (pdfMakePromise) return pdfMakePromise;
  pdfMakePromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = BASE + 'pdfmake.min.js';
    s.onload = () => (globalThis.pdfMake ? resolve(globalThis.pdfMake) : reject(new Error('pdfmake gagal dimuat.')));
    s.onerror = () => { pdfMakePromise = null; reject(new Error('Gagal memuat pdfmake. Semak sambungan atau muat semula halaman.')); };
    document.head.appendChild(s);
  });
  return pdfMakePromise;
}

/* --------------------------------------------------------------- imej */

/**
 * pdfmake hanya terima PNG/JPEG (atau SVG melalui kunci `svg`).
 * Imej lain (webp, gif, ...) ditukar kepada PNG melalui canvas.
 */
async function normaliseImage(dataUrl) {
  if (!dataUrl) return null;
  if (/^data:image\/(png|jpe?g);base64,/i.test(dataUrl)) return { image: dataUrl };
  if (/^data:image\/svg\+xml;base64,/i.test(dataUrl)) {
    try { return { svg: decodeURIComponent(escape(atob(dataUrl.split(',')[1]))) }; } catch { /* jatuh ke canvas */ }
  }
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = dataUrl; });
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || 400; c.height = img.naturalHeight || 400;
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return { image: c.toDataURL('image/png') };
  } catch {
    return null;
  }
}

/** Nod imej dengan saiz tepat (dikira dalam susun-atur.js). */
function imgNode(norm, w, h, extra = {}) {
  if (!norm) return null;
  return norm.svg ? { svg: norm.svg, width: w, height: h, ...extra } : { image: norm.image, width: w, height: h, ...extra };
}
const rel = (x, y) => (x || y ? { relativePosition: { x, y } } : {});
/** Ruang menegak tepat `h` pt (boleh negatif). Nod `text: ''` tidak sesuai kerana ia mengambil satu baris. */
const ruangTepat = (h) => ({ canvas: [], margin: [0, h, 0, 0] });

/* --------------------------------------------------------------- teks */

function inl(text) {
  const segs = parseInline(text);
  if (segs.length === 1 && !segs[0].bold) return segs[0].text;
  return segs.map((s) => (s.bold ? { text: s.text, bold: true } : s.text));
}

const KV_LAYOUT = {
  hLineWidth: () => 0, vLineWidth: () => 0,
  paddingLeft: (i) => (i === 0 ? 0 : 3), paddingRight: () => 3,
  paddingTop: () => 1, paddingBottom: () => 1
};
const TABLE_LAYOUT = {
  hLineWidth: () => 0.6, vLineWidth: () => 0.6,
  hLineColor: () => '#888', vLineColor: () => '#888',
  paddingLeft: () => 5, paddingRight: () => 5, paddingTop: () => 3, paddingBottom: () => 3,
  fillColor: (row) => (row === 0 ? '#eeeeee' : null)
};

/* --------------------------------------------------------------- blok */

/** Kepala surat halaman 1: gambar kepala (banner) + teks/logo. Pulangkan { content, background }. */
function letterhead(lh, imgs) {
  const g = geometriKepala(lh);
  const content = [];
  let background = null;
  if (g.latar) {
    const n = imgs.get(g.latar.url);
    if (n) background = imgNode(n, g.latar.w, g.latar.h, { absolutePosition: { x: 0, y: 0 } });
  }
  if (g.banner) {
    const b = g.banner; const n = imgs.get(b.url);
    if (n && b.penuh) {
      background = imgNode(n, b.w, b.h, { absolutePosition: { x: b.left + b.x, y: b.y } });
      if (b.ruang) content.push(ruangTepat(b.ruang));
    } else if (n) {
      content.push(imgNode(n, b.w, b.h, { margin: [b.left, 0, 0, 8], ...rel(b.x, b.y) }));
    }
  }
  if (!g.teks) return { content, background };

  const alamat = lines(lh.alamat).join(', ');
  const hubungi = [lh.telefon && `Tel: ${lh.telefon}`, lh.emel && `E-mel: ${lh.emel}`, lh.laman].filter(Boolean).join('  |  ');
  const text = [];
  if (lh.namaSyarikat) {
    text.push({ text: [{ text: lh.namaSyarikat, bold: true, fontSize: 14 },
      lh.noPendaftaran ? { text: `  (${lh.noPendaftaran})`, fontSize: 8 } : ''] });
  }
  if (alamat) text.push({ text: alamat, fontSize: 8.5 });
  if (hubungi) text.push({ text: hubungi, fontSize: 8.5 });
  const L = g.logo; const logoNode = L && imgNode(imgs.get(L.url), L.w, L.h, rel(L.x, L.y));
  if (logoNode && L.jajar === 'tengah') {
    content.push({ ...logoNode, margin: [(g.cw - L.w) / 2, 0, 0, 4] });
    content.push({ stack: text, alignment: 'center', lineHeight: 1.15 });
  } else if (logoNode && L.jajar === 'kanan') {
    content.push({ columns: [
      { width: '*', stack: text, alignment: 'right', margin: [0, 6, 10, 0], lineHeight: 1.15 },
      { width: L.w, ...logoNode }
    ], columnGap: 0 });
  } else if (logoNode) {
    content.push({ columns: [
      { width: L.w, ...logoNode },
      { width: '*', stack: text, margin: [10, 6, 0, 0], lineHeight: 1.15 }
    ], columnGap: 0 });
  } else {
    content.push({ stack: text, lineHeight: 1.15 });
  }
  content.push({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: g.cw, y2: 0, lineWidth: 1.2 }], margin: [0, 6, 0, 12] });
  return { content, background };
}

function signNode(b, imgs, lh) {
  const stack = [];
  for (const c of b.closing) stack.push({ text: inl(c), margin: [0, 0, 0, 8] });
  if (b.label) stack.push({ text: inl(b.label) });
  const g = geometriTtd(lh, imgs.get(b.image) && b.image, imgs.get(b.cop) && b.cop);
  const visual = [];
  if (g.sig) visual.push({ width: g.sig.w, ...imgNode(imgs.get(g.sig.url), g.sig.w, g.sig.h, rel(g.sig.x, g.sig.y)) });
  if (g.cop) visual.push({ width: g.cop.w + g.cop.gap, stack: [imgNode(imgs.get(g.cop.url), g.cop.w, g.cop.h, rel(g.cop.x, g.cop.y))], margin: [g.cop.gap, 0, 0, 0] });
  if (visual.length) stack.push({ columns: visual, columnGap: 0, margin: [0, 4, 0, 2] });
  else stack.push({ text: '', margin: [0, 40, 0, 0] });
  stack.push(b.nama ? { text: `(${b.nama.toLocaleUpperCase('ms-MY')})`, bold: true } : { text: '...................................' });
  for (const j of lines(b.jawatan)) stack.push({ text: j });
  if (b.organisasi) stack.push({ text: b.organisasi });
  return { stack, unbreakable: true, margin: [0, 0, 0, 10] };
}

function blockNode(b, imgs, lh) {
  switch (b.t) {
    case 'meta':
      return { columns: [{ width: '*', text: '' }, { width: 'auto', table: { body: b.rows.map(([k, v]) => [k, ':', inl(v)]) }, layout: KV_LAYOUT }], margin: [0, 0, 0, 6] };
    case 'lines':
      return { stack: b.lines.map((l) => (typeof l === 'string' ? { text: inl(l) } : { text: l.text, bold: !!l.bold })), margin: [0, 0, 0, 4] };
    case 'title':
      return { text: inl(b.text), bold: true, margin: [0, 4, 0, 10] };
    case 'heading':
      return { text: inl(b.text), bold: true, margin: [0, 8, 0, 4] };
    case 'para': {
      const style = { alignment: b.align || 'justify', bold: !!b.bold, italics: !!b.italic };
      if (b.size) style.fontSize = b.size;
      const m = [b.indent || 0, 0, 0, 8];
      if (b.no) return { columns: [{ width: 28, text: b.no }, { width: '*', text: inl(b.text), ...style }], margin: m };
      return { text: inl(b.text), ...style, margin: m };
    }
    case 'kv':
      return { table: { widths: ['auto', 'auto', '*'], body: b.rows.map(([k, v]) => [{ text: inl(k) }, ':', { text: inl(v) }]) },
        layout: KV_LAYOUT, margin: [b.indent || 0, 0, 0, 8] };
    case 'list':
      if (b.plain) return { stack: b.items.map((i) => ({ text: inl(i) })), margin: [b.indent || 0, 0, 0, 8] };
      return { [b.ordered ? 'ol' : 'ul']: b.items.map((i) => ({ text: inl(i), margin: [0, 0, 0, 2] })), margin: [(b.indent || 0) + 4, 0, 0, 8] };
    case 'table': {
      const n = b.head.length;
      return {
        table: { headerRows: 1, widths: b.widths || Array(n).fill('*'),
          body: [b.head.map((h) => ({ text: h, bold: true })), ...b.rows.map((r) => r.map((c) => ({ text: inl(c) })))] },
        layout: TABLE_LAYOUT, margin: [0, 0, 0, 10]
      };
    }
    case 'sign':
      return signNode(b, imgs, lh);
    case 'signRow':
      return { columns: b.items.map((it) => ({ width: '*', ...signNode(it, imgs, lh) })), columnGap: 20, unbreakable: true };
    case 'cut':
      return { stack: [
        { canvas: [{ type: 'line', x1: 0, y1: 0, x2: contentW(lh), y2: 0, lineWidth: 0.7, dash: { length: 4, space: 3 } }] },
        { text: b.text || '', fontSize: 7.5, italics: true, alignment: 'center', color: '#666', margin: [0, 2, 0, 0] }
      ], margin: [0, 18, 0, 10] };
    case 'group':
      return { stack: b.blocks.filter(Boolean).map((x) => blockNode(x, imgs, lh)).filter(Boolean), unbreakable: true };
    case 'spacer':
      return { text: '', margin: [0, b.h || 6, 0, 0] };
    case 'pagebreak':
      return { text: '', pageBreak: 'after' };
    default:
      return null;
  }
}

/** Kumpul semua imej yang digunakan dan normalkan (async). */
async function prepareImages(blocks, lh) {
  const urls = new Set([lh.logo, lh.gambarKepala, lh.gambarSambungan]);
  const visit = (b) => {
    if (b?.t === 'sign') { urls.add(b.image); urls.add(b.cop); }
    if (b?.t === 'signRow') b.items.forEach(visit);
    if (b?.t === 'group') b.blocks.forEach(visit);
  };
  blocks.forEach(visit);
  const map = new Map();
  await Promise.all([...urls].filter(Boolean).map(async (u) => map.set(u, await normaliseImage(u))));
  return map;
}

/** Bina definisi dokumen pdfmake. */
export async function buildDocDefinition(blocks, lh, { title = 'Surat' } = {}) {
  const [imgs] = await Promise.all([prepareImages(blocks, lh), sediakanImej(lh)]);
  const kepala = letterhead(lh, imgs);
  // Latar halaman 2+ (sama / letterhead lain / tiada).
  const l2 = latarHalaman2(lh);
  const n2 = l2 && imgs.get(l2.url);
  const latar2 = n2 ? imgNode(n2, l2.w, l2.h, { absolutePosition: { x: l2.left, y: l2.top } }) : null;
  // pdfmake hanya ada satu margin halaman → guna margin atas halaman 2, dan anjak kandungan halaman 1
  // dengan beza margin (positif = turun, negatif = naik).
  const [mKiri, atas1, mKanan, mBawah] = marginPt(lh);
  const atas2 = atasHalaman2Pt(lh);
  const anjak = atas1 - atas2;
  return {
    pageSize: 'A4',
    pageMargins: [mKiri, atas2, mKanan, mBawah],
    info: { title, creator: 'KeraniPro', producer: 'KeraniPro (pdfmake)' },
    defaultStyle: { font: 'Arimo', fontSize: 11, lineHeight: 1.2 },
    content: [
      ...(Math.abs(anjak) > 0.01 ? [ruangTepat(anjak)] : []),
      ...kepala.content,
      ...blocks.filter(Boolean).map((b) => blockNode(b, imgs, lh)).filter(Boolean)
    ],
    background: kepala.background || latar2
      ? (page) => (page === 1 ? kepala.background : latar2) || null
      : undefined,
    footer: (page, count) => (count > 1 ? { text: `${page} / ${count}`, alignment: 'center', fontSize: 8, color: '#666', margin: [0, 20, 0, 0] } : null)
  };
}

/** Jana PDF sebagai Blob. */
export async function janaPdfBlob(blocks, lh, opts) {
  const pdfMake = await loadPdfMake();
  const dd = await buildDocDefinition(blocks, lh, opts);
  return new Promise((resolve, reject) => {
    try { pdfMake.createPdf(dd, null, FONTS).getBlob(resolve); } catch (e) { reject(e); }
  });
}

/** Jana dan muat turun PDF. */
export async function janaPdfSurat(blocks, lh, { filename = 'surat.pdf', title } = {}) {
  const blob = await janaPdfBlob(blocks, lh, { title });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return blob;
}
