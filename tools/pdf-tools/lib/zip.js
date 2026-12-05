/**
 * Alat PDF — lib/zip.js
 * Penulis ZIP ringkas (kaedah "store", tanpa mampatan — PDF sudah dimampat).
 * Tiada kebergantungan; berfungsi di pelayar dan Node.
 *
 *   const zip = buatZip([{ nama: 'hal-1.pdf', data: Uint8Array }, ...]);  // Uint8Array
 */

let JADUAL_CRC = null;
function jadualCrc() {
  if (JADUAL_CRC) return JADUAL_CRC;
  JADUAL_CRC = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    JADUAL_CRC[n] = c >>> 0;
  }
  return JADUAL_CRC;
}

/** CRC-32 (IEEE) bagi Uint8Array. */
export function crc32(data) {
  const t = jadualCrc();
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = t[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function masaDos(tarikh) {
  const masa = (tarikh.getHours() << 11) | (tarikh.getMinutes() << 5) | Math.floor(tarikh.getSeconds() / 2);
  const hari = ((Math.max(1980, tarikh.getFullYear()) - 1980) << 9) | ((tarikh.getMonth() + 1) << 5) | tarikh.getDate();
  return { masa, hari };
}

/** Pastikan nama unik dalam ZIP (tambah -2, -3 ...). */
function namaUnik(nama, guna) {
  let calon = nama, i = 2;
  const titik = nama.lastIndexOf('.');
  while (guna.has(calon.toLowerCase())) {
    calon = titik > 0 ? `${nama.slice(0, titik)}-${i}${nama.slice(titik)}` : `${nama}-${i}`;
    i++;
  }
  guna.add(calon.toLowerCase());
  return calon;
}

/**
 * @param {{nama: string, data: Uint8Array}[]} fail
 * @param {Date} [tarikh]
 * @returns {Uint8Array}
 */
export function buatZip(fail, tarikh = new Date()) {
  const enc = new TextEncoder();
  const { masa, hari } = masaDos(tarikh);
  const guna = new Set();
  const entri = fail.map((f) => {
    const namaB = enc.encode(namaUnik(f.nama, guna));
    return { namaB, data: f.data, crc: crc32(f.data) };
  });

  let saizTempatan = 0, saizPusat = 0;
  for (const e of entri) { saizTempatan += 30 + e.namaB.length + e.data.length; saizPusat += 46 + e.namaB.length; }
  if (saizTempatan + saizPusat > 0xffffffff || entri.length > 0xffff) throw new Error('Fail ZIP terlalu besar (melebihi 4 GB).');

  const out = new Uint8Array(saizTempatan + saizPusat + 22);
  const dv = new DataView(out.buffer);
  let p = 0;
  const offset = [];
  for (const e of entri) {
    offset.push(p);
    dv.setUint32(p, 0x04034b50, true);
    dv.setUint16(p + 4, 20, true);       // versi diperlukan
    dv.setUint16(p + 6, 0x0800, true);   // bit 11: nama UTF-8
    dv.setUint16(p + 8, 0, true);        // store
    dv.setUint16(p + 10, masa, true);
    dv.setUint16(p + 12, hari, true);
    dv.setUint32(p + 14, e.crc, true);
    dv.setUint32(p + 18, e.data.length, true);
    dv.setUint32(p + 22, e.data.length, true);
    dv.setUint16(p + 26, e.namaB.length, true);
    dv.setUint16(p + 28, 0, true);
    out.set(e.namaB, p + 30);
    out.set(e.data, p + 30 + e.namaB.length);
    p += 30 + e.namaB.length + e.data.length;
  }
  const mulaPusat = p;
  entri.forEach((e, i) => {
    dv.setUint32(p, 0x02014b50, true);
    dv.setUint16(p + 4, 20, true);
    dv.setUint16(p + 6, 20, true);
    dv.setUint16(p + 8, 0x0800, true);
    dv.setUint16(p + 10, 0, true);
    dv.setUint16(p + 12, masa, true);
    dv.setUint16(p + 14, hari, true);
    dv.setUint32(p + 16, e.crc, true);
    dv.setUint32(p + 20, e.data.length, true);
    dv.setUint32(p + 24, e.data.length, true);
    dv.setUint16(p + 28, e.namaB.length, true);
    // 30: extra, 32: komen, 34: cakera, 36: atribut dalaman, 38: atribut luaran = 0
    dv.setUint32(p + 42, offset[i], true);
    out.set(e.namaB, p + 46);
    p += 46 + e.namaB.length;
  });
  dv.setUint32(p, 0x06054b50, true);
  dv.setUint16(p + 8, entri.length, true);
  dv.setUint16(p + 10, entri.length, true);
  dv.setUint32(p + 12, p - mulaPusat, true);
  dv.setUint32(p + 16, mulaPusat, true);
  return out;
}
