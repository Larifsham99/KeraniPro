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
export const MARGIN = [57, 40, 57, 50];     // kiri, atas, kanan, bawah
export const CONTENT_W = PAGE_W - MARGIN[0] - MARGIN[2];

export const SUSUN_LALAI = Object.freeze({
  kepala: { papar: true, lebar: 100, jajar: 'tengah', penuh: false, gantiTeks: true, x: 0, y: 0 },
  logo: { papar: true, saiz: 62, jajar: 'kiri', x: 0, y: 0 },
  tandatangan: { papar: true, saiz: 140, x: 0, y: 0 },
  cop: { papar: false, saiz: 80, x: 0, y: -14 }
});

/** Had kawalan (untuk UI & pengesahan). */
export const HAD = {
  lebar: [20, 100], saizLogo: [24, 160], saizTtd: [50, 260], saizCop: [30, 180], x: [-200, 200], y: [-120, 120]
};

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
  return {
    ...lh,
    susunAtur: s,
    gambarKepala: pilih(data.sertaGambarKepala, s.kepala.papar) ? lh.gambarKepala || null : null,
    logo: pilih(data.sertaLogo, s.logo.papar) ? lh.logo || null : null,
    tandatangan: pilih(data.sertaTandatangan, s.tandatangan.papar) ? lh.tandatangan || null : null,
    cop: pilih(data.sertaCop, s.cop.papar) ? lh.cop || null : null
  };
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
export const sediakanImej = (lh) => muatUkuran([lh.gambarKepala, lh.logo, lh.tandatangan, lh.cop]);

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
 * Pulangkan { banner?: {url, w, h, penuh, left, top, x, y, ruang}, teks: bool, logo?: {url, w, h, jajar, x, y} }
 *  - banner.penuh: kedudukan mutlak dari bucu halaman (left/top), `ruang` = ruang yang dikhaskan dalam aliran.
 *  - banner biasa: dalam aliran, `left` = anjakan penjajaran dalam lebar kandungan.
 */
export function geometriKepala(lh) {
  const s = lh.susunAtur || getSusunAtur(lh);
  const g = { teks: false };
  if (lh.gambarKepala) {
    const k = s.kepala;
    const ruangLebar = k.penuh ? PAGE_W : CONTENT_W;
    const d = ukuran.get(lh.gambarKepala) || { w: 4, h: 1 };
    const w = ruangLebar * (Number(k.lebar) || 100) / 100;
    const h = w * d.h / d.w;
    g.banner = {
      url: lh.gambarKepala, w, h, penuh: !!k.penuh, x: Number(k.x) || 0, y: Number(k.y) || 0,
      left: jajarKiri(k.jajar, ruangLebar, w),
      ruang: k.penuh ? Math.max(0, h + 8 - MARGIN[1]) : 0
    };
  }
  const adaTeks = Boolean(lh.namaSyarikat || lh.alamat || lh.logo);
  g.teks = adaTeks && !(g.banner && s.kepala.gantiTeks);
  if (g.teks && lh.logo) {
    const l = s.logo;
    const { w, h } = saizMuat(lh.logo, Number(l.saiz) || 62, Number(l.saiz) || 62);
    g.logo = { url: lh.logo, w, h, jajar: l.jajar || 'kiri', x: Number(l.x) || 0, y: Number(l.y) || 0 };
  }
  return g;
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
