/**
 * KeraniPro — tools/invois/kira.js
 * Logik tulen modul invois (tiada DOM, tiada storan): pengiraan jumlah,
 * jumlah dalam perkataan (BM), format nombor/tarikh, nombor telefon WhatsApp.
 * Diuji oleh tests/kira.test.mjs (node --test tools/invois/tests/kira.test.mjs).
 */

export const STATUS = Object.freeze({
  belum: 'Belum Bayar',
  sudah: 'Sudah Bayar',
  tertunggak: 'Tertunggak'
});

const SA = ['kosong', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'lapan', 'sembilan'];
const SKALA = [
  [1e9, 'bilion'],
  [1e6, 'juta'],
  [1e3, 'ribu']
];

/** 0–999 kepada perkataan (huruf kecil). 0 → ''. */
function bawahSeribu(n) {
  const bahagian = [];
  const ratus = Math.floor(n / 100);
  const baki = n % 100;
  if (ratus === 1) bahagian.push('seratus');
  else if (ratus > 1) bahagian.push(`${SA[ratus]} ratus`);
  if (baki === 10) bahagian.push('sepuluh');
  else if (baki === 11) bahagian.push('sebelas');
  else if (baki > 11 && baki < 20) bahagian.push(`${SA[baki - 10]} belas`);
  else if (baki >= 20) {
    const puluh = Math.floor(baki / 10);
    const sa = baki % 10;
    bahagian.push(`${SA[puluh]} puluh` + (sa ? ` ${SA[sa]}` : ''));
  } else if (baki > 0) bahagian.push(SA[baki]);
  return bahagian.join(' ');
}

/** Integer bukan negatif kepada perkataan Bahasa Melayu (huruf kecil). */
export function nomborKePerkataan(nombor) {
  let n = Math.floor(Math.abs(Number(nombor) || 0));
  if (n === 0) return 'kosong';
  const bahagian = [];
  for (const [nilai, nama] of SKALA) {
    if (n >= nilai) {
      const k = Math.floor(n / nilai);
      n %= nilai;
      // "seribu" (bukan "satu ribu"), tetapi "satu juta" / "satu bilion".
      bahagian.push(k === 1 && nama === 'ribu' ? 'seribu' : `${nomborKePerkataan(k)} ${nama}`);
    }
  }
  if (n > 0) bahagian.push(bawahSeribu(n));
  return bahagian.join(' ');
}

const hurufBesarSetiapPerkataan = (s) => s.replace(/(^|\s)(\S)/g, (_, a, b) => a + b.toUpperCase());

/** Jumlah RM kepada perkataan, cth 300 → "Tiga Ratus Ringgit Sahaja". */
export function ringgitKePerkataan(jumlah) {
  const sen = Math.round(Math.abs(Number(jumlah) || 0) * 100);
  const ringgit = Math.floor(sen / 100);
  const bakiSen = sen % 100;
  let teks;
  if (ringgit === 0 && bakiSen > 0) teks = `${nomborKePerkataan(bakiSen)} sen`;
  else {
    teks = `${nomborKePerkataan(ringgit)} ringgit`;
    if (bakiSen > 0) teks += ` dan ${nomborKePerkataan(bakiSen)} sen`;
  }
  return hurufBesarSetiapPerkataan(`${teks} sahaja`);
}

const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};
const keSen = (rm) => Math.round(rm * 100 + Number.EPSILON * Math.sign(rm));
const dariSen = (sen) => sen / 100;

/**
 * Kira jumlah invois. Semua pengiraan dalam sen (integer) supaya tiada ralat titik terapung.
 * @param {{item:Array<{kuantiti,harga}>, diskaun:{jenis:'peratus'|'tetap', nilai}, cukaiPeratus}} inv
 */
export function kiraInvois(inv) {
  const barisSen = (inv.item || []).map((it) => keSen(num(it.kuantiti) * num(it.harga)));
  const subSen = barisSen.reduce((a, b) => a + b, 0);

  const d = inv.diskaun || {};
  let diskaunSen = d.jenis === 'peratus'
    ? Math.round(subSen * Math.min(Math.max(num(d.nilai), 0), 100) / 100)
    : keSen(Math.max(num(d.nilai), 0));
  diskaunSen = Math.min(diskaunSen, Math.max(subSen, 0));

  const selepasSen = subSen - diskaunSen;
  const cukaiSen = Math.round(selepasSen * Math.max(num(inv.cukaiPeratus), 0) / 100);
  const besarSen = selepasSen + cukaiSen;

  return {
    jumlahBaris: barisSen.map(dariSen),
    subjumlah: dariSen(subSen),
    diskaun: dariSen(diskaunSen),
    selepasDiskaun: dariSen(selepasSen),
    cukai: dariSen(cukaiSen),
    jumlahBesar: dariSen(besarSen)
  };
}

/** INV-2026-0001 */
export function formatNoInvois(tahun, kiraan) {
  return `INV-${tahun}-${String(kiraan).padStart(4, '0')}`;
}

/** 1234.5 → "1,234.50" */
export function formatRM(n) {
  return (Number(n) || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Nombor ringkas tanpa sifar berlebihan untuk kuantiti, cth 2 → "2", 1.5 → "1.5". */
export function formatKuantiti(n) {
  return (Number(n) || 0).toLocaleString('en-MY', { maximumFractionDigits: 3 });
}

/** Tarikh hari ini dalam format YYYY-MM-DD (waktu tempatan). */
export function hariIni(d = new Date()) {
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Tambah hari pada tarikh YYYY-MM-DD (dikira dalam UTC supaya tidak terjejas DST). */
export function tambahHari(tarikh, hari) {
  const [y, m, d] = String(tarikh).split('-').map(Number);
  if (!y || !m || !d) return '';
  const t = new Date(Date.UTC(y, m - 1, d + (Number(hari) || 0)));
  return t.toISOString().slice(0, 10);
}

/** Beza hari antara dua tarikh YYYY-MM-DD (b - a). */
export function bezaHari(a, b) {
  const ms = (s) => { const [y, m, d] = String(s).split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((ms(b) - ms(a)) / 86400000);
}

const BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];

/** "2026-12-05" → "5 Disember 2026" */
export function formatTarikh(tarikh) {
  const [y, m, d] = String(tarikh || '').split('-').map(Number);
  if (!y || !m || !d) return '-';
  return `${d} ${BULAN[m - 1]} ${y}`;
}

/**
 * Normalisasi nombor telefon untuk wa.me (digit sahaja, dengan kod negara).
 * Nombor tempatan Malaysia bermula "0" → "60...". Nombor bermula "+" dikekalkan.
 */
export function normalisasiTelefon(tel) {
  const s = String(tel || '').trim();
  if (!s) return '';
  const digit = s.replace(/\D/g, '');
  if (s.startsWith('+')) return digit;
  if (digit.startsWith('60')) return digit;
  if (digit.startsWith('0')) return `6${digit}`;
  return digit;
}

/**
 * Status untuk paparan. Status disimpan ditukar manual; tetapi jika masih "belum"
 * dan sudah melepasi tarikh akhir, pulangkan 'lewat' supaya UI boleh beri amaran.
 */
export function statusBerkesan(inv, hari = hariIni()) {
  if (inv.status === 'belum' && inv.tarikhAkhir && bezaHari(inv.tarikhAkhir, hari) > 0) return 'lewat';
  return inv.status || 'belum';
}
