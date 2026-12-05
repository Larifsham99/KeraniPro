/**
 * Surat Rasmi — lib/render-pdf.js
 * Tukar model blok (lib/compose.js) kepada dokumen pdfmake dan jana PDF.
 *
 * Fon Arimo (metrik serasi Arial, lesen OFL) dibenamkan ke dalam PDF dari vendor/fonts/,
 * jadi surat kelihatan sama di semua peranti — tidak bergantung pada fon sistem.
 * pdfmake dimuat secara malas (lazy) dari vendor/pdfmake.min.js — berfungsi offline.
 */
import { parseInline, lines } from './format.js';

const BASE = new URL('../vendor/', import.meta.url).href;
const PAGE_W = 595.28;               // A4 (pt)
const MARGIN = [57, 40, 57, 50];     // ~2 cm kiri/kanan
const CONTENT_W = PAGE_W - MARGIN[0] - MARGIN[2];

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

function imgNode(norm, fit, extra = {}) {
  if (!norm) return null;
  return norm.svg ? { svg: norm.svg, fit, ...extra } : { image: norm.image, fit, ...extra };
}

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

function letterhead(lh, logo) {
  const alamat = lines(lh.alamat).join(', ');
  const hubungi = [lh.telefon && `Tel: ${lh.telefon}`, lh.emel && `E-mel: ${lh.emel}`, lh.laman].filter(Boolean).join('  |  ');
  if (!lh.namaSyarikat && !logo && !alamat) return [];
  const text = [];
  if (lh.namaSyarikat) {
    text.push({ text: [{ text: lh.namaSyarikat, bold: true, fontSize: 14 },
      lh.noPendaftaran ? { text: `  (${lh.noPendaftaran})`, fontSize: 8 } : ''] });
  }
  if (alamat) text.push({ text: alamat, fontSize: 8.5 });
  if (hubungi) text.push({ text: hubungi, fontSize: 8.5 });
  const cols = [];
  if (logo) cols.push({ width: 62, ...imgNode(logo, [62, 62]) });
  cols.push({ width: '*', stack: text, margin: [logo ? 10 : 0, logo ? 6 : 0, 0, 0], lineHeight: 1.15 });
  return [
    { columns: cols, columnGap: 0 },
    { canvas: [{ type: 'line', x1: 0, y1: 0, x2: CONTENT_W, y2: 0, lineWidth: 1.2 }], margin: [0, 6, 0, 12] }
  ];
}

function signNode(b, imgs) {
  const stack = [];
  for (const c of b.closing) stack.push({ text: inl(c), margin: [0, 0, 0, 8] });
  if (b.label) stack.push({ text: inl(b.label) });
  const sig = imgs.get(b.image); const cop = imgs.get(b.cop);
  const visual = [];
  if (sig) visual.push({ width: 'auto', ...imgNode(sig, [140, 52]) });
  if (cop) visual.push({ width: 'auto', ...imgNode(cop, [80, 80]), margin: [sig ? 8 : 0, -14, 0, 0] });
  if (visual.length) stack.push({ columns: visual, columnGap: 0, margin: [0, 4, 0, 2] });
  else stack.push({ text: '', margin: [0, 40, 0, 0] });
  stack.push(b.nama ? { text: `(${b.nama.toLocaleUpperCase('ms-MY')})`, bold: true } : { text: '...................................' });
  for (const j of lines(b.jawatan)) stack.push({ text: j });
  if (b.organisasi) stack.push({ text: b.organisasi });
  return { stack, unbreakable: true, margin: [0, 0, 0, 10] };
}

function blockNode(b, imgs) {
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
      return signNode(b, imgs);
    case 'signRow':
      return { columns: b.items.map((it) => ({ width: '*', ...signNode(it, imgs) })), columnGap: 20, unbreakable: true };
    case 'cut':
      return { stack: [
        { canvas: [{ type: 'line', x1: 0, y1: 0, x2: CONTENT_W, y2: 0, lineWidth: 0.7, dash: { length: 4, space: 3 } }] },
        { text: b.text || '', fontSize: 7.5, italics: true, alignment: 'center', color: '#666', margin: [0, 2, 0, 0] }
      ], margin: [0, 18, 0, 10] };
    case 'group':
      return { stack: b.blocks.filter(Boolean).map((x) => blockNode(x, imgs)).filter(Boolean), unbreakable: true };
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
  const urls = new Set([lh.logo]);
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
  const imgs = await prepareImages(blocks, lh);
  return {
    pageSize: 'A4',
    pageMargins: MARGIN,
    info: { title, creator: 'KeraniPro', producer: 'KeraniPro (pdfmake)' },
    defaultStyle: { font: 'Arimo', fontSize: 11, lineHeight: 1.2 },
    content: [
      ...letterhead(lh, imgs.get(lh.logo)),
      ...blocks.filter(Boolean).map((b) => blockNode(b, imgs)).filter(Boolean)
    ],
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
