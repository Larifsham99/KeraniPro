/**
 * Ubat PDF — lib/periksa.js
 * Semakan bait mentah (tiada DOM, tiada library): kenal pasti jenis fail sebenar,
 * header %PDF, penanda %%EOF, dan sama ada `startxref` menunjuk ke tempat yang betul.
 * Logik tulen — diuji dengan `node --test tools/ubat-pdf/tests/`.
 */

/** Had saiz fail "terlalu besar" (bait). */
export const HAD_BESAR = 20 * 1024 * 1024;

/** Tukar sebahagian bait kepada rentetan latin1 (1 aksara = 1 bait). */
export function keLatin1(bytes, mula = 0, akhir = bytes.length) {
  let s = '';
  const PUKAL = 0x8000;
  for (let i = Math.max(0, mula); i < Math.min(akhir, bytes.length); i += PUKAL) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + PUKAL, akhir, bytes.length)));
  }
  return s;
}

const mulaDengan = (b, ...sig) => sig.every((v, i) => b[i] === v);

/**
 * Teka jenis fail sebenar jika ia bukan PDF (cth fail Word/gambar yang dinamakan .pdf).
 * @returns {null | {jenis:string, label:string}}
 */
export function kenalJenisLain(bytes) {
  if (!bytes || bytes.length === 0) return { jenis: 'kosong', label: 'fail kosong (0 bait)' };
  if (mulaDengan(bytes, 0x50, 0x4b, 0x03, 0x04)) return { jenis: 'zip', label: 'fail Word/Excel/ZIP' };
  if (mulaDengan(bytes, 0xd0, 0xcf, 0x11, 0xe0)) return { jenis: 'office-lama', label: 'fail Word/Excel versi lama (.doc/.xls)' };
  if (mulaDengan(bytes, 0xff, 0xd8, 0xff)) return { jenis: 'jpeg', label: 'gambar JPEG' };
  if (mulaDengan(bytes, 0x89, 0x50, 0x4e, 0x47)) return { jenis: 'png', label: 'gambar PNG' };
  if (mulaDengan(bytes, 0x47, 0x49, 0x46, 0x38)) return { jenis: 'gif', label: 'gambar GIF' };
  const awal = keLatin1(bytes, 0, 512).trimStart().toLowerCase();
  if (awal.startsWith('<!doctype html') || awal.startsWith('<html') || awal.startsWith('<?xml') || awal.startsWith('<head')) {
    return { jenis: 'html', label: 'halaman web (HTML)' };
  }
  return null;
}

/**
 * Semak struktur asas fail PDF dari bait.
 * @param {Uint8Array} bytes
 * @returns {{
 *   saiz:number, besar:boolean, jenisLain:null|{jenis:string,label:string},
 *   adaHeader:boolean, offsetHeader:number, versi:string|null,
 *   adaEof:boolean, baitSelepasEof:number,
 *   adaStartxref:boolean, startxrefSah:boolean|null, nilaiStartxref:number|null
 * }}
 */
export function semakBait(bytes) {
  const saiz = bytes.length;
  const hasil = {
    saiz, besar: saiz > HAD_BESAR, jenisLain: null,
    adaHeader: false, offsetHeader: -1, versi: null,
    adaEof: false, baitSelepasEof: 0,
    adaStartxref: false, startxrefSah: null, nilaiStartxref: null
  };

  // Header: spesifikasi membenarkan sampah dalam 1024 bait pertama (pembaca toleran), tapi
  // sesetengah apl telefon hanya terima %PDF di bait 0.
  const kepala = keLatin1(bytes, 0, 1024);
  const pos = kepala.indexOf('%PDF-');
  if (pos >= 0) {
    hasil.adaHeader = true;
    hasil.offsetHeader = pos;
    const m = /^%PDF-(\d\.\d)/.exec(kepala.slice(pos));
    hasil.versi = m ? m[1] : null;
  } else {
    hasil.jenisLain = kenalJenisLain(bytes);
    return hasil;
  }

  // Ekor fail: %%EOF & startxref (biasanya dalam beberapa KB terakhir).
  const EKOR = Math.min(saiz, 8192);
  const ekor = keLatin1(bytes, saiz - EKOR, saiz);
  const posEof = ekor.lastIndexOf('%%EOF');
  if (posEof >= 0) {
    hasil.adaEof = true;
    hasil.baitSelepasEof = ekor.slice(posEof + 5).replace(/[\s\0]+/g, '').length;
  }
  const posSx = ekor.lastIndexOf('startxref');
  if (posSx >= 0) {
    hasil.adaStartxref = true;
    const m = /^startxref\s+(\d+)/.exec(ekor.slice(posSx));
    if (m) {
      const n = Number(m[1]);
      hasil.nilaiStartxref = n;
      hasil.startxrefSah = offsetXrefSah(bytes, n) || offsetXrefSah(bytes, n + hasil.offsetHeader);
    } else {
      hasil.startxrefSah = false;
    }
  }
  return hasil;
}

/** Adakah pada `offset` terdapat jadual `xref` atau objek aliran xref (`N G obj`)? */
export function offsetXrefSah(bytes, offset) {
  if (!Number.isFinite(offset) || offset < 0 || offset >= bytes.length) return false;
  const s = keLatin1(bytes, offset, offset + 64).replace(/^[\s\0]+/, '');
  return s.startsWith('xref') || /^\d+\s+\d+\s+obj\b/.test(s);
}

/** Format saiz untuk paparan. */
export function formatSaiz(bait) {
  if (!Number.isFinite(bait) || bait < 0) return '—';
  if (bait < 1024) return `${bait} B`;
  const kb = bait / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(1).replace(/\.0$/, '') : Math.round(mb)} MB`;
}

/** Nama fail hasil: "Surat.pdf" + "dibaiki" → "Surat-dibaiki.pdf". */
export function namaFailHasil(asal, akhiran) {
  const asas = String(asal || '').replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'dokumen';
  return `${asas}-${akhiran}.pdf`;
}

/** Peratus perubahan saiz (negatif = lebih kecil). */
export function peratusUbah(asal, baharu) {
  if (!asal) return 0;
  return Math.round(((baharu - asal) / asal) * 100);
}
