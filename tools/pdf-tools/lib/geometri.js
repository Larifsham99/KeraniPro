/**
 * Alat PDF — lib/geometri.js
 * Matematik koordinat tulen (tiada DOM / pdf-lib) — boleh diuji dengan node --test.
 *
 * Koordinat "visual" = seperti dilihat pengguna (halaman selepas /Rotate), pecahan 0..1
 * dari penjuru kiri-atas. Koordinat PDF = ruang halaman asal (titik, asal di kiri-bawah).
 */

/** Saiz kertas dalam titik PDF (1 pt = 1/72 inci). */
export const SAIZ_KERTAS = Object.freeze({
  A4: [595.28, 841.89],
  Letter: [612, 792],
  Legal: [612, 1008],
  A5: [419.53, 595.28]
});

/** Saiz halaman seperti dilihat (tukar lebar/tinggi jika diputar 90/270). */
export function saizVisual(lebar, tinggi, putaran = 0) {
  const r = ((putaran % 360) + 360) % 360;
  return r === 90 || r === 270 ? [tinggi, lebar] : [lebar, tinggi];
}

/**
 * Tukar titik visual (u, v dalam titik, dari kiri-atas halaman yang dilihat) ke koordinat PDF.
 * @param {{x0:number,y0:number,lebar:number,tinggi:number}} kotak  CropBox halaman (belum diputar)
 */
export function visualKePdf(u, v, kotak, putaran = 0) {
  const { x0 = 0, y0 = 0, lebar, tinggi } = kotak;
  switch (((putaran % 360) + 360) % 360) {
    case 90: return { x: x0 + v, y: y0 + u };
    case 180: return { x: x0 + lebar - u, y: y0 + v };
    case 270: return { x: x0 + lebar - v, y: y0 + tinggi - u };
    default: return { x: x0 + u, y: y0 + tinggi - v };
  }
}

/**
 * Segi empat visual (pecahan 0..1: x, y, w, h dari kiri-atas) → parameter drawImage pdf-lib
 * supaya imej kelihatan tegak & di tempat sama seperti dalam pratonton.
 * @returns {{x:number,y:number,width:number,height:number,rotate:number}} rotate dalam darjah (lawan jam)
 */
export function rectVisualKePdf(rect, kotak, putaran = 0) {
  const [vw, vh] = saizVisual(kotak.lebar, kotak.tinggi, putaran);
  const u = rect.x * vw, v = (rect.y + rect.h) * vh; // penjuru kiri-bawah visual
  const { x, y } = visualKePdf(u, v, kotak, putaran);
  return { x, y, width: rect.w * vw, height: rect.h * vh, rotate: ((putaran % 360) + 360) % 360 };
}

/** Putar vektor (dx, dy) sebanyak `darjah` lawan jam. */
export function putarVektor(dx, dy, darjah) {
  const r = (darjah * Math.PI) / 180;
  return { x: dx * Math.cos(r) - dy * Math.sin(r), y: dx * Math.sin(r) + dy * Math.cos(r) };
}

/**
 * Titik mula (kiri-bawah) bagi objek selebar `lebar` × `tinggi` yang diputar `sudutVisual`
 * darjah (lawan jam, seperti dilihat) supaya pusatnya di (cx, cy). Ambil kira /Rotate halaman.
 * @returns {{x:number,y:number,rotate:number}}
 */
export function letakBerpusat(cx, cy, lebar, tinggi, sudutVisual, putaranHalaman = 0) {
  const sudut = sudutVisual + putaranHalaman;
  const d = putarVektor(lebar / 2, tinggi / 2, sudut);
  return { x: cx - d.x, y: cy - d.y, rotate: sudut };
}

/** Muatkan (contain) w×h dalam kotak kw×kh, berpusat. */
export function muatDalam(w, h, kw, kh) {
  const s = Math.min(kw / w, kh / h);
  const lw = w * s, lh = h * s;
  return { lebar: lw, tinggi: lh, dx: (kw - lw) / 2, dy: (kh - lh) / 2, skala: s };
}

/** Bilangan lajur × baris untuk n gambar setiap halaman. */
export function gridUntuk(n, landskap = false) {
  const jadual = { 1: [1, 1], 2: [1, 2], 3: [1, 3], 4: [2, 2], 6: [2, 3], 8: [2, 4], 9: [3, 3] };
  const [c, r] = jadual[n] || [Math.ceil(Math.sqrt(n)), Math.ceil(n / Math.ceil(Math.sqrt(n)))];
  return landskap ? { lajur: r, baris: c } : { lajur: c, baris: r };
}

/**
 * Sel grid (koordinat PDF, asal kiri-bawah) untuk susun atur n gambar setiap halaman.
 * Sel disusun kiri→kanan, atas→bawah.
 */
export function selGrid(n, lebarHal, tinggiHal, margin = 0, jarak = 0) {
  const { lajur, baris } = gridUntuk(n, lebarHal > tinggiHal);
  const lw = (lebarHal - 2 * margin - (lajur - 1) * jarak) / lajur;
  const lh = (tinggiHal - 2 * margin - (baris - 1) * jarak) / baris;
  const sel = [];
  for (let r = 0; r < baris; r++) {
    for (let c = 0; c < lajur; c++) {
      sel.push({ x: margin + c * (lw + jarak), y: tinggiHal - margin - (r + 1) * lh - r * jarak, lebar: lw, tinggi: lh });
    }
  }
  return sel;
}

/**
 * Saiz halaman untuk Gambar ke PDF.
 * @param {'A4'|'Letter'|'ikut'} saiz  'ikut' = ikut saiz gambar (96 dpi → titik)
 * @param {'auto'|'potret'|'landskap'} orientasi
 */
export function saizHalamanGambar(saiz, orientasi, imgW, imgH) {
  if (saiz === 'ikut' || !SAIZ_KERTAS[saiz]) return [imgW * 0.75, imgH * 0.75];
  let [w, h] = SAIZ_KERTAS[saiz];
  const landskap = orientasi === 'landskap' || (orientasi === 'auto' && imgW > imgH);
  if (landskap) [w, h] = [h, w];
  return [w, h];
}

/** Hadkan pecahan rect supaya kekal dalam halaman (0..1). */
export function hadkanRect(rect) {
  const w = Math.min(Math.max(rect.w, 0.01), 1), h = Math.min(Math.max(rect.h, 0.01), 1);
  return { x: Math.min(Math.max(rect.x, 0), 1 - w), y: Math.min(Math.max(rect.y, 0), 1 - h), w, h };
}
