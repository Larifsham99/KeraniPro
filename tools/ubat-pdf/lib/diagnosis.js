/**
 * Ubat PDF — lib/diagnosis.js
 * Gabungkan fakta teknikal (semakan bait, pdf-lib, pdf.js) menjadi senarai isu dalam
 * bahasa mudah + cadangan mod. Logik tulen — tiada DOM, tiada library.
 *
 * Input:
 *   bait     — hasil semakBait()              (lib/periksa.js)
 *   struktur — hasil analisisStruktur() | null (lib/struktur.js)
 *   pdfjs    — { status:'ok'|'perlu-kata-laluan'|'kata-laluan-salah'|'gagal'|'tidak-diuji',
 *                bilHalaman?:number, halamanGagal?:number[] }
 */
import { formatSaiz, HAD_BESAR } from './periksa.js';

/** @typedef {{kod:string, tahap:'teruk'|'amaran'|'info', tajuk:string, penerangan:string}} Isu */

export const MOD = { RINGAN: 'ringan', RATAKAN: 'ratakan' };

const senaraiNama = (arr, maks = 4) =>
  arr.length <= maks ? arr.join(', ') : `${arr.slice(0, maks).join(', ')} dan ${arr.length - maks} lagi`;

/**
 * @returns {{
 *   isu: Isu[], bukanPdf:boolean, rosakTeruk:boolean, perluKataLaluan:boolean,
 *   modDibenar:{ringan:boolean, ratakan:boolean}, cadangan:null|'ringan'|'ratakan',
 *   sebabCadangan:string, cadangMampat:boolean, bilHalaman:number|null
 * }}
 */
export function susunDiagnosis({ bait, struktur = null, pdfjs = { status: 'tidak-diuji' } }) {
  /** @type {Isu[]} */
  const isu = [];
  const tambah = (kod, tahap, tajuk, penerangan) => isu.push({ kod, tahap, tajuk, penerangan });

  // ---------- Bukan PDF langsung ----------
  if (!bait.adaHeader) {
    const lain = bait.jenisLain;
    if (lain?.jenis === 'kosong') {
      tambah('kosong', 'teruk', 'Fail ini kosong',
        'Fail tidak mengandungi apa-apa data (0 bait). Selalunya muat turun atau salinan tidak lengkap. Minta fail sekali lagi daripada pengirim.');
    } else if (lain) {
      tambah('bukan-pdf', 'teruk', `Fail ini sebenarnya ${lain.label}, bukan PDF`,
        `Nama fail berakhir ".pdf" tetapi isinya ialah ${lain.label}. Sebab itu ia tak boleh dibuka sebagai PDF. ` +
        'Cuba buka dengan apl yang sesuai, atau minta pengirim "Simpan sebagai PDF" (Save as PDF) yang betul.');
    } else {
      tambah('bukan-pdf', 'teruk', 'Fail ini tidak dikenali sebagai PDF',
        'Permulaan fail tiada tanda PDF yang sah. Fail mungkin rosak teruk atau bukan PDF. Cuba fail asal lain jika ada.');
    }
    return {
      isu, bukanPdf: true, rosakTeruk: true, perluKataLaluan: false,
      modDibenar: { ringan: false, ratakan: false }, cadangan: null,
      sebabCadangan: 'Fail ini tidak dapat diproses sebagai PDF.', cadangMampat: false, bilHalaman: null
    };
  }

  const pjOk = pdfjs.status === 'ok';
  const plOk = !!struktur?.dimuat;
  const perluKataLaluan = pdfjs.status === 'perlu-kata-laluan' || pdfjs.status === 'kata-laluan-salah';
  const disulitkan = !!struktur?.disulitkan || perluKataLaluan;
  const rosakTeruk = pdfjs.status === 'gagal' && !plOk;

  // ---------- Kata laluan / penyulitan ----------
  if (perluKataLaluan) {
    tambah('kata-laluan', 'teruk', 'Fail dilindungi kata laluan',
      pdfjs.status === 'kata-laluan-salah'
        ? 'Kata laluan yang dimasukkan salah. Cuba sekali lagi — huruf besar/kecil dikira berbeza.'
        : 'Fail ini dikunci dengan kata laluan. App ini tak dapat membukanya tanpa kata laluan — masukkan kata laluan di bawah jika anda tahu. ' +
          'Jika tiada, minta pengirim hantar versi tanpa kata laluan.');
  } else if (disulitkan) {
    tambah('disulitkan', 'amaran', 'Fail disulitkan (dilindungi)',
      'Fail boleh dibuka, tetapi ada perlindungan (cth larangan cetak/salin). Sesetengah apl telefon dan sistem kerajaan menolak fail jenis ini. ' +
      'Mod Ratakan menghasilkan salinan tanpa perlindungan.');
  }

  // ---------- Rosak teruk ----------
  if (rosakTeruk) {
    tambah('rosak-teruk', 'teruk', 'Fail ini mungkin rosak teruk',
      'Struktur fail tidak dapat dibaca langsung. Fail ini mungkin tak dapat diselamatkan — cuba fail asal lain jika ada ' +
      '(cth muat turun semula, atau minta pengirim hantar sekali lagi).');
  }

  // ---------- Struktur ----------
  let isuStruktur = false;
  if (bait.offsetHeader > 0) {
    isuStruktur = true;
    tambah('header-anjak', 'amaran', 'Ada data asing di awal fail',
      'Terdapat data lain sebelum permulaan PDF. Komputer biasanya OK, tetapi sesetengah apl telefon terus menganggap fail rosak.');
  }
  if (!bait.adaEof) {
    isuStruktur = true;
    tambah('tiada-eof', 'amaran', 'Penghujung fail hilang (fail terpotong?)',
      'Fail ini nampaknya tidak lengkap — mungkin muat turun terputus atau lampiran emel terpotong. ' +
      'Kami cuba selamatkan bahagian yang ada, tapi muat turun semula fail asal adalah lebih baik.');
  } else if (bait.baitSelepasEof > 1024) {
    tambah('data-ekor', 'info', 'Ada data tambahan selepas penghujung fail',
      'Biasanya tidak berbahaya, tetapi boleh mengelirukan apl yang ketat.');
  }
  if (bait.adaEof && !bait.adaStartxref) {
    isuStruktur = true;
    tambah('tiada-indeks', 'amaran', 'Indeks dalaman fail hilang',
      'Fail PDF ada "indeks" yang memberitahu di mana setiap bahagian disimpan. Indeks ini tiada, jadi apl yang ketat (terutama di telefon) gagal membukanya.');
  } else if (bait.startxrefSah === false) {
    isuStruktur = true;
    tambah('indeks-rosak', 'amaran', 'Indeks dalaman fail tidak tepat',
      'Fail PDF ada "indeks" yang memberitahu di mana setiap bahagian disimpan. Indeks fail ini menunjuk ke tempat yang salah — ' +
      'ini selalunya berlaku bila fail diubah suai oleh apl lain. Komputer boleh membetulkannya sendiri, tapi banyak apl telefon tidak.');
  }
  if (struktur?.objekRosak > 0) {
    isuStruktur = true;
    tambah('objek-rosak', 'amaran', `${struktur.objekRosak} bahagian dalam fail rosak`,
      'Sebahagian kandungan dalaman tidak dapat dibaca. Mungkin ada gambar atau teks yang hilang selepas dibaiki.');
  }
  if (pjOk && !plOk) {
    isuStruktur = true;
    tambah('struktur-pelik', 'amaran', 'Struktur fail tidak standard',
      'Fail boleh dipaparkan oleh sesetengah apl sahaja. Mod Ratakan disyorkan untuk menghasilkan salinan yang bersih.');
  }

  // ---------- Halaman ----------
  const bilHalaman = pdfjs.bilHalaman ?? struktur?.bilHalaman ?? null;
  const gagal = pdfjs.halamanGagal || [];
  if (gagal.length) {
    tambah('halaman-gagal', 'amaran', `${gagal.length} halaman gagal dibaca`,
      `Halaman ${senaraiNama(gagal.map(String), 8)} tidak dapat dipaparkan dengan betul. Halaman ini mungkin kosong dalam hasil.`);
  }
  if (plOk && struktur.bilHalaman === 0) {
    tambah('tiada-halaman', 'amaran', 'Senarai halaman fail rosak',
      'Fail tidak menyatakan halamannya dengan betul. Apl telefon selalunya papar skrin kosong untuk fail begini.');
  }

  // ---------- Fon ----------
  const fon = struktur?.fon || [];
  const fonTakBenam = fon.filter((f) => !f.dibenam && !f.standard).map((f) => f.nama);
  const fonStdTakBenam = fon.filter((f) => !f.dibenam && f.standard).map((f) => f.nama);
  if (fonTakBenam.length) {
    tambah('fon-tak-benam', 'amaran', 'Fon dalam fail ini tak dibenamkan',
      `Fail ini bergantung pada fon yang mesti ada dalam peranti pembaca (${senaraiNama(fonTakBenam)}). ` +
      'Ini selalunya punca fail tak boleh dibuka, atau tulisan jadi pelik/kotak-kotak, di telefon atau komputer lain.');
  } else if (fonStdTakBenam.length) {
    tambah('fon-standard', 'info', 'Guna fon asas yang tidak dibenamkan',
      `Fon ${senaraiNama(fonStdTakBenam)} tidak dibenamkan, tetapi ia fon asas yang disediakan oleh hampir semua apl PDF. Biasanya bukan punca masalah.`);
  }

  // ---------- Borang ----------
  if (struktur?.adaXfa) {
    tambah('xfa', 'amaran', 'Borang jenis XFA (Adobe LiveCycle)',
      'Borang jenis ini hanya dapat dibuka dengan betul oleh Adobe Acrobat/Reader di komputer. Telefon selalunya papar mesej ' +
      '"Please wait…" sahaja. Mod Ratakan boleh membantu jika borang ada paparan biasa — jika hasil masih "Please wait", minta pengirim ' +
      'hantar versi PDF biasa (cetak ke PDF).');
  } else if (struktur?.adaBorang) {
    tambah('borang', 'info', 'Fail ini ada ruangan borang boleh isi',
      'Mod Ratakan akan "membekukan" isian semasa — ruangan tidak boleh diisi lagi selepas itu.');
  }

  // ---------- Saiz ----------
  if (bait.besar) {
    tambah('besar', 'amaran', `Fail terlalu besar (${formatSaiz(bait.saiz)})`,
      `Fail melebihi ${formatSaiz(HAD_BESAR)}. WhatsApp, emel dan telefon rendah spesifikasi selalunya gagal menghantar atau membukanya. ` +
      'Pilih mod Ratakan dengan pilihan "Mampat" untuk kecilkan saiz.');
  }

  // ---------- Mod dibenarkan & cadangan ----------
  const modDibenar = {
    ringan: plOk && !disulitkan,
    ratakan: pjOk
  };
  const perluRatakan = disulitkan || fonTakBenam.length > 0 || !!struktur?.adaXfa || gagal.length > 0 ||
    (pjOk && !plOk) || (plOk && struktur.bilHalaman === 0);
  let cadangan = null;
  let sebabCadangan = '';
  if (perluKataLaluan) {
    sebabCadangan = 'Masukkan kata laluan dahulu. Selepas fail dibuka, mod Ratakan akan menghasilkan salinan tanpa kata laluan.';
  } else if (rosakTeruk) {
    sebabCadangan = 'Fail ini mungkin rosak teruk dan tidak dapat diselamatkan. Cuba fail asal lain jika ada.';
  } else if (perluRatakan && modDibenar.ratakan) {
    cadangan = MOD.RATAKAN;
    sebabCadangan = 'Masalah yang dikesan berkaitan kandungan fail (bukan sekadar struktur), jadi mod Ratakan paling berkesan.';
  } else if (modDibenar.ringan) {
    cadangan = MOD.RINGAN;
    sebabCadangan = isuStruktur
      ? 'Masalah yang dikesan hanya pada struktur fail — mod Baiki Ringan boleh membetulkannya dan teks kekal boleh disalin.'
      : bait.besar
        ? 'Tiada kerosakan dikesan. Jika saiz menjadi masalah, pilih mod Ratakan dengan "Mampat".'
        : 'Tiada masalah ketara dikesan. Baiki Ringan tetap boleh menulis semula fail dalam format yang lebih serasi; jika masih tak boleh dibuka, cuba mod Ratakan.';
  } else if (modDibenar.ratakan) {
    cadangan = MOD.RATAKAN;
    sebabCadangan = 'Mod Baiki Ringan tidak dapat digunakan untuk fail ini, jadi mod Ratakan disyorkan.';
  } else {
    sebabCadangan = 'Fail ini tidak dapat diproses buat masa ini. Cuba fail asal lain jika ada.';
  }

  return {
    isu, bukanPdf: false, rosakTeruk, perluKataLaluan, modDibenar, cadangan, sebabCadangan,
    cadangMampat: bait.besar, bilHalaman
  };
}

/**
 * Tetapan pemaparan untuk mod Ratakan.
 * @param {'tiada'|'sederhana'|'maksimum'} mampat
 */
export function tetapanRatakan(mampat = 'tiada') {
  switch (mampat) {
    case 'maksimum': return { dpi: 96, kualiti: 0.55, label: 'Mampat maksimum' };
    case 'sederhana': return { dpi: 120, kualiti: 0.7, label: 'Mampat sederhana' };
    default: return { dpi: 150, kualiti: 0.85, label: 'Kualiti biasa' };
  }
}

/** Had piksel satu halaman (elak kanvas gagal di iPhone/telefon rendah spesifikasi). */
export const MAKS_PIKSEL = 12_000_000;
export const MAKS_SISI = 8000;

/**
 * Skala pemaparan untuk halaman bersaiz (lebar×tinggi titik) pada dpi tertentu, dihadkan.
 */
export function skalaRender(lebarPt, tinggiPt, dpi) {
  let s = dpi / 72;
  const w = lebarPt * s, hgt = tinggiPt * s;
  const hadPiksel = Math.sqrt(MAKS_PIKSEL / Math.max(1, w * hgt));
  const hadSisi = MAKS_SISI / Math.max(w, hgt, 1);
  return s * Math.min(1, hadPiksel, hadSisi);
}

/**
 * Anggar saiz hasil ratakan daripada saiz imej halaman contoh.
 * @param {number[]} saizContoh  saiz JPEG (bait) halaman yang diuji
 * @param {number} bilHalaman
 */
export function anggarSaizRatakan(saizContoh, bilHalaman) {
  if (!saizContoh.length || !bilHalaman) return 0;
  const purata = saizContoh.reduce((a, b) => a + b, 0) / saizContoh.length;
  const OVERHEAD_HALAMAN = 600, OVERHEAD_FAIL = 1500;
  return Math.round(purata * bilHalaman + OVERHEAD_HALAMAN * bilHalaman + OVERHEAD_FAIL);
}

/** Halaman contoh untuk anggaran: pertama, tengah, akhir (unik). */
export function halamanContoh(bilHalaman) {
  if (!bilHalaman) return [];
  return [...new Set([1, Math.ceil(bilHalaman / 2), bilHalaman])].slice(0, bilHalaman);
}
