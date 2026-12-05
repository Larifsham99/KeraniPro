/**
 * Surat Rasmi — lib/rujukan.js
 * Nombor rujukan auto-increment: [KOD]/[TAHUN]/[NOMBOR], cth "PMH/2026/007".
 * Pembilang disimpan dalam store `tetapan` (melalui shared/storage.js), satu rekod per KOD+TAHUN.
 */
import { get, save } from '../../../shared/storage.js';

const STORE = 'tetapan';
const kunci = (kod, tahun) => `surat-rasmi:rujukan:${kod}:${tahun}`;

/** Bersihkan kod: huruf besar, buang ruang/aksara pelik (benarkan / - . _). */
export function bersihKod(kod) {
  return String(kod || '').toUpperCase().replace(/\s+/g, '').replace(/[^A-Z0-9/._-]/g, '').replace(/^\/+|\/+$/g, '') || 'SR';
}

export function formatRujukan(kod, tahun, nombor) {
  return `${bersihKod(kod)}/${tahun}/${String(nombor).padStart(3, '0')}`;
}

/** Lihat nombor seterusnya TANPA menambah pembilang (untuk pratonton). */
export async function intipRujukan(kod, tahun) {
  const rec = await get(STORE, kunci(bersihKod(kod), tahun));
  return formatRujukan(kod, tahun, (rec?.nombor || 0) + 1);
}

/** Ambil nombor seterusnya DAN simpan pembilang baharu. */
export async function ambilRujukan(kod, tahun) {
  const k = kunci(bersihKod(kod), tahun);
  const rec = await get(STORE, k);
  const nombor = (rec?.nombor || 0) + 1;
  await save(STORE, { id: k, nombor });
  return formatRujukan(kod, tahun, nombor);
}
