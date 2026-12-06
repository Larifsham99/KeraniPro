/**
 * Surat Rasmi — lib/susun-atur.js
 * Tetapan kedudukan/saiz/papar imej (gambar kepala surat, logo, tandatangan, cop) dan
 * pengiraan geometri yang DIKONGSI oleh render-html.js dan render-pdf.js — supaya pratonton
 * dan PDF meletakkan imej di tempat yang sama.
 *
 * Tetapan disimpan dalam rekod kepala surat (shared/letterhead.js) sebagai `susunAtur`.
 * Semua ukuran dalam pt (1 pt = 1/72 inci). x/y = anjakan relatif (tidak menolak kandungan lain).
 */

export const PAGE_W = 595.28;               // A4
export const PAGE_H = 841.89;
const PT_PER_MM = 72 / 25.4;

/**
 * kepala.mod:
 *   'banner'  — gambar kepala di bahagian atas surat (lebar/jajaran/anjakan boleh laras)
 *   'halaman' — gambar letterhead SATU HALAMAN A4 penuh; teks surat ditindih di atasnya.
 *               Guna margin surat supaya teks tidak bertindih dengan reka bentuk kepala/kaki.
 * margin: margin kandungan surat dalam mm. `margin.atas` untuk halaman 1; halaman 2+ guna `halaman2.atas`.
 * halaman2: letterhead & margin atas muka surat 2 dan seterusnya (lihat halaman2()).
 */
export const SUSUN_LALAI = Object.freeze({
  kepala: { papar: true, mod: 'banner', semuaHalaman: true, lebar: 100, jajar: 'tengah', penuh: false, gantiTeks: true, x: 0, y: 0 },
  logo: { papar: true, saiz: 62, jajar: 'kiri', x: 0, y: 0 },
  tandatangan: { papar: true, saiz: 140, x: 0, y: 0 },
  cop: { papar: false, saiz: 80, x: 0, y: -14 },
  margin: { atas: 14, bawah: 18, kiri: 20, kanan: 20 },
  // Muka surat 2 dan seterusnya. null = ikut tetapan lama / lalai (lihat halaman2()).
  halaman2: { letterhead: null, atas: null }
});

/**
 * Pilihan letterhead muka surat 2+:
 *   'sama'  — ulang gambar kepala surat halaman 1 (letterhead A4 / banner penuh) sebagai latar
 *   'lain'  — guna gambar letterhead sambungan (gambarSambungan) — reka bentuk ringkas untuk halaman seterusnya
 *   'tiada' — halaman kosong (teks sahaja)
 */
export const PILIHAN_HALAMAN2 = [
  ['sama', 'Sama seperti halaman 1'],
  ['lain', 'Letterhead lain (gambar sambungan)'],
  ['tiada', 'Tiada letterhead (kertas kosong)']
];

/** Had kawalan (untuk UI & pengesahan). */
export const HAD = {
  lebar: [20, 100], saizLogo: [24, 160], saizTtd: [50, 260], saizCop: [30, 180], x: [-200, 200], y: [-120, 120],
  marginAtasBawah: [5, 100], marginSisi: [5, 60]   // mm
};

const nombor = (v, d) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);

/**
 * Tetapan berkesan muka surat 2+: { letterhead: 'sama'|'lain'|'tiada', atas: mm }.
 * Rekod lama tanpa halaman2: ikut `kepala.semuaHalaman` (letterhead A4 diulang → 'sama').
 * pdfmake hanya ada satu margin halaman: PDF guna margin atas halaman 2 sebagai margin halaman, dan
 * halaman 1 dianjak dengan ruang (positif/negatif) di awal kandungan — lihat render-pdf.js.
 */
export function halaman2(lh) {
  const { kepala: k, margin: m, halaman2: h } = getSusunAtur(lh);
  let letterhead = PILIHAN_HALAMAN2.some(([v]) => v === h.letterhead) ? h.letterhead : null;
  if (!letterhead) letterhead = k.mod === 'halaman' && k.semuaHalaman !== false ? 'sama' : 'tiada';
  const atas1 = nombor(m.atas, SUSUN_LALAI.margin.atas);
  const lalai = letterhead === 'tiada' ? Math.min(20, atas1) : atas1;
  const [lo, hi] = HAD.marginAtasBawah;
  const atas = Math.min(hi, Math.max(lo, nombor(h.atas, lalai)));
  return { letterhead, atas, atas1 };
}

/** Margin atas halaman 2+ (pt). */
export const atasHalaman2Pt = (lh) => halaman2(lh).atas * PT_PER_MM;

/** Margin halaman dalam pt: [kiri, atas, kanan, bawah] (susunan pdfmake). */
export function marginPt(lh) {
  const m = (lh?.susunAtur || getSusunAtur(lh)).margin || SUSUN_LALAI.margin;
  const pt = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d) * PT_PER_MM;
  const L = SUSUN_LALAI.margin;
  return [pt(m.kiri, L.kiri), pt(m.atas, L.atas), pt(m.kanan, L.kanan), pt(m.bawah, L.bawah)];
}

/** Lebar kandungan (pt) selepas margin kiri & kanan. */
export function contentW(lh) {
  const [l, , r] = marginPt(lh);
  return PAGE_W - l - r;
}

/** Gabung tetapan tersimpan dengan lalai. */
export function getSusunAtur(lh) {
  const s = lh?.susunAtur || {};
  const out = {};
  for (const k of Object.keys(SUSUN_LALAI)) out[k] = { ...SUSUN_LALAI[k], ...(s[k] || {}) };
  return out;
}

/**
 * Kepala surat berkesan untuk satu surat: imej yang pengguna pilih untuk tidak dipapar ditukar ke null.
 * `data` = data surat (sertaGambarKepala, sertaLogo, sertaTandatangan, sertaCop). Tiada nilai → ikut lalai `papar`.
 */
export function lhUntukSurat(lh, data = {}) {
  const s = getSusunAtur(lh);
  const pilih = (flag, def) => (flag === undefined || flag === '' ? def : Boolean(flag));
  const out = {
    ...lh,
    susunAtur: s,
    gambarKepala: pilih(data.sertaGambarKepala, s.kepala.papar) ? lh.gambarKepala || null : null,
    logo: pilih(data.sertaLogo, s.logo.papar) ? lh.logo || null : null,
    tandatangan: pilih(data.sertaTandatangan, s.tandatangan.papar) ? lh.tandatangan || null : null,
    cop: pilih(data.sertaCop, s.cop.papar) ? lh.cop || null : null,
    gambarSambungan: lh.gambarSambungan || null
  };
  // Pilihan letterhead halaman 2+ untuk surat ini sahaja (kosong = ikut tetapan Kepala Surat).
  if (PILIHAN_HALAMAN2.some(([v]) => v === data.letterheadHalaman2)) {
    out.susunAtur = { ...s, halaman2: { ...s.halaman2, letterhead: data.letterheadHalaman2 } };
  }
  return out;
}

/* ------------------------------------------------------------ ukuran imej */

const ukuran = new Map();

/** Muat ukuran asal imej (sekali, dicache). */
export async function muatUkuran(urls) {
  await Promise.all([...new Set(urls)].filter((u) => u && !ukuran.has(u)).map((u) => new Promise((res) => {
    const i = new Image();
    i.onload = () => { ukuran.set(u, { w: i.naturalWidth || 300, h: i.naturalHeight || 150 }); res(); };
    i.onerror = () => { ukuran.set(u, { w: 300, h: 150 }); res(); };
    i.src = u;
  })));
}

/** Sediakan ukuran semua imej kepala surat. */
export const sediakanImej = (lh) => muatUkuran([lh.gambarKepala, lh.logo, lh.tandatangan, lh.cop, lh.gambarSambungan]);

/** Saiz imej bila dimuatkan dalam kotak maxW×maxH (kekal nisbah, boleh besar/kecil). */
export function saizMuat(url, maxW, maxH) {
  const d = ukuran.get(url) || { w: maxW, h: maxH };
  const k = Math.min(maxW / d.w, maxH / d.h);
  return { w: d.w * k, h: d.h * k };
}

/* ------------------------------------------------------------ geometri */

const jajarKiri = (jajar, ruang, w) => (jajar === 'kanan' ? ruang - w : jajar === 'tengah' ? (ruang - w) / 2 : 0);

/**
 * Geometri kepala surat.
 * Pulangkan { latar?: {url, w, h}, banner?: {url, w, h, penuh, left, x, y, ruang}, teks: bool,
 *            logo?: {url, w, h, jajar, x, y}, cw: lebar kandungan }
 *  - banner.penuh: kedudukan mutlak dari bucu halaman (left/top), `ruang` = ruang yang dikhaskan dalam aliran.
 *  - banner biasa: dalam aliran, `left` = anjakan penjajaran dalam lebar kandungan.
 */
export function geometriKepala(lh) {
  const s = lh.susunAtur || getSusunAtur(lh);
  const g = { teks: false };
  const [, mAtas] = marginPt(lh);
  const CW = contentW(lh);
  if (lh.gambarKepala && s.kepala.mod === 'halaman') {
    // Letterhead satu halaman A4: dilukis sebagai latar penuh halaman (diregang ke saiz A4).
    g.latar = { url: lh.gambarKepala, w: PAGE_W, h: PAGE_H };
  } else if (lh.gambarKepala) {
    const k = s.kepala;
    const ruangLebar = k.penuh ? PAGE_W : CW;
    const d = ukuran.get(lh.gambarKepala) || { w: 4, h: 1 };
    const w = ruangLebar * (Number(k.lebar) || 100) / 100;
    const h = w * d.h / d.w;
    g.banner = {
      url: lh.gambarKepala, w, h, penuh: !!k.penuh, x: Number(k.x) || 0, y: Number(k.y) || 0,
      left: jajarKiri(k.jajar, ruangLebar, w),
      ruang: k.penuh ? Math.max(0, h + 8 - mAtas) : 0
    };
  }
  const adaTeks = Boolean(lh.namaSyarikat || lh.alamat || lh.logo);
  g.teks = adaTeks && !((g.banner || g.latar) && s.kepala.gantiTeks);
  if (g.teks && lh.logo) {
    const l = s.logo;
    const { w, h } = saizMuat(lh.logo, Number(l.saiz) || 62, Number(l.saiz) || 62);
    g.logo = { url: lh.logo, w, h, jajar: l.jajar || 'kiri', x: Number(l.x) || 0, y: Number(l.y) || 0 };
  }
  g.cw = CW;
  return g;
}

/**
 * Latar muka surat 2+ (imej penuh/mutlak di lapisan bawah), atau null.
 * Pulangkan { url, w, h, left, top, jenis: 'sama'|'lain' }.
 */
export function latarHalaman2(lh) {
  const h = halaman2(lh);
  if (h.letterhead === 'lain') {
    return lh.gambarSambungan ? { url: lh.gambarSambungan, w: PAGE_W, h: PAGE_H, left: 0, top: 0, jenis: 'lain' } : null;
  }
  if (h.letterhead !== 'sama') return null;
  const g = geometriKepala(lh);
  if (g.latar) return { url: g.latar.url, w: g.latar.w, h: g.latar.h, left: 0, top: 0, jenis: 'sama' };
  if (g.banner?.penuh) return { url: g.banner.url, w: g.banner.w, h: g.banner.h, left: g.banner.left + g.banner.x, top: g.banner.y, jenis: 'sama' };
  return null; // banner biasa berada dalam aliran teks halaman 1 sahaja
}

/** Geometri imej tandatangan & cop dalam blok tandatangan. */
export function geometriTtd(lh, sigUrl, copUrl) {
  const s = lh.susunAtur || getSusunAtur(lh);
  const out = {};
  if (sigUrl) {
    const t = s.tandatangan; const W = Number(t.saiz) || 140;
    out.sig = { url: sigUrl, ...saizMuat(sigUrl, W, W * 0.45), x: Number(t.x) || 0, y: Number(t.y) || 0 };
  }
  if (copUrl) {
    const c = s.cop; const W = Number(c.saiz) || 80;
    out.cop = { url: copUrl, ...saizMuat(copUrl, W, W), x: Number(c.x) || 0, y: Number(c.y) || 0, gap: sigUrl ? 8 : 0 };
  }
  return out;
}
