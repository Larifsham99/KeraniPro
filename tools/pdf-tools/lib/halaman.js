/**
 * Alat PDF — lib/halaman.js
 * Logik tulen (tiada DOM / tiada pdf-lib): pilihan halaman, saiz fail, nama fail hasil.
 * Semua indeks halaman yang dipulangkan bermula dari 0; teks pengguna bermula dari 1.
 */

/**
 * Tafsir teks julat halaman, cth "1-3, 5, 8-" (8- = 8 hingga akhir, -3 = 1 hingga 3).
 * Setiap kumpulan dipisah koma dipulangkan berasingan (untuk "setiap julat satu fail").
 * @returns {number[][]} senarai kumpulan indeks (0-based), susunan seperti ditulis
 */
export function tafsirKumpulan(teks, jumlah) {
  const str = String(teks ?? '').trim();
  if (!str) throw new Error('Sila masukkan nombor halaman, cth: 1-3, 5');
  if (!(jumlah > 0)) throw new Error('Dokumen tiada halaman.');
  const kumpulan = [];
  for (const bahagianMentah of str.split(/[,;]+/)) {
    const bahagian = bahagianMentah.replace(/\s+/g, '').replace(/[–—]/g, '-');
    if (!bahagian) continue;
    const m = /^(\d*)-(\d*)$/.exec(bahagian) || /^(\d+)()$/.exec(bahagian);
    if (!m || (m[1] === '' && m[2] === '' )) throw new Error(`"${bahagianMentah.trim()}" bukan julat halaman yang sah.`);
    let mula, akhir;
    if (!bahagian.includes('-')) { mula = akhir = Number(m[1]); }
    else {
      mula = m[1] === '' ? 1 : Number(m[1]);
      akhir = m[2] === '' ? jumlah : Number(m[2]);
    }
    if (mula < 1 || akhir < 1) throw new Error('Nombor halaman bermula dari 1.');
    if (mula > jumlah || akhir > jumlah) throw new Error(`Dokumen ini hanya ada ${jumlah} halaman.`);
    const lang = mula <= akhir ? 1 : -1;
    const satu = [];
    for (let i = mula; lang > 0 ? i <= akhir : i >= akhir; i += lang) satu.push(i - 1);
    kumpulan.push(satu);
  }
  if (!kumpulan.length) throw new Error('Sila masukkan nombor halaman, cth: 1-3, 5');
  return kumpulan;
}

/** Tafsir teks julat menjadi senarai indeks unik, tersusun menaik. */
export function tafsirHalaman(teks, jumlah) {
  return [...new Set(tafsirKumpulan(teks, jumlah).flat())].sort((a, b) => a - b);
}

/** Tukar senarai indeks (0-based) kepada teks ringkas, cth [0,1,2,4] → "1-3, 5". */
export function teksJulat(indeks) {
  const s = [...new Set(indeks)].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(j > i ? `${s[i] + 1}-${s[j] + 1}` : `${s[i] + 1}`);
    i = j;
  }
  return out.join(', ');
}

/** Pecah halaman 0..jumlah-1 kepada kumpulan setiap `n` halaman. */
export function pecahSetiap(n, jumlah) {
  const k = Math.floor(Number(n));
  if (!(k >= 1)) throw new Error('Bilangan halaman setiap fail mesti sekurang-kurangnya 1.');
  const out = [];
  for (let i = 0; i < jumlah; i += k) out.push(Array.from({ length: Math.min(k, jumlah - i) }, (_, j) => i + j));
  return out;
}

/** Format saiz fail, cth 1536 → "1.5 KB". */
export function formatSaiz(bait) {
  const n = Number(bait) || 0;
  if (n < 1024) return `${n} B`;
  const unit = ['KB', 'MB', 'GB'];
  let v = n / 1024, u = 0;
  while (v >= 1024 && u < unit.length - 1) { v /= 1024; u++; }
  return `${v >= 100 ? Math.round(v) : v.toFixed(1).replace(/\.0$/, '')} ${unit[u]}`;
}

/** Peratus penjimatan saiz (positif = lebih kecil). */
export function peratusJimat(asal, baharu) {
  if (!(asal > 0)) return 0;
  return Math.round((1 - baharu / asal) * 100);
}

/** Buang sambungan & aksara tidak selamat daripada nama fail. */
export function namaAsas(nama) {
  const asas = String(nama ?? '').replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[\\/:*?"<>|]+/g, '-').trim();
  return asas || 'dokumen';
}

/** Nama fail hasil, cth ("Surat.pdf", "gabung") → "Surat-gabung.pdf". */
export function namaFailHasil(nama, akhiran, sambungan = 'pdf') {
  return `${namaAsas(nama)}${akhiran ? `-${akhiran}` : ''}.${sambungan}`;
}

/** Had saiz yang dianggap "besar" (amaran sebelum proses). */
export const HAD_FAIL_BESAR = 20 * 1024 * 1024;

/** Adakah jumlah saiz fail melebihi had? */
export function failBesar(senaraiSaiz, had = HAD_FAIL_BESAR) {
  const jumlah = senaraiSaiz.reduce((a, b) => a + (Number(b) || 0), 0);
  return jumlah > had;
}

/** Pindah item dalam tatasusunan (salinan baharu). */
export function pindah(arr, dari, ke) {
  const out = arr.slice();
  if (dari === ke || dari < 0 || dari >= out.length) return out;
  const [item] = out.splice(dari, 1);
  out.splice(Math.max(0, Math.min(ke, out.length)), 0, item);
  return out;
}

/** Normalkan sudut ke 0/90/180/270. */
export function normalSudut(d) {
  return ((Math.round(Number(d) / 90) * 90) % 360 + 360) % 360;
}
