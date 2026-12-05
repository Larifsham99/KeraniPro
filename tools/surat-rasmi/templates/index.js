/**
 * Surat Rasmi — templates/index.js
 * Daftar templat. Untuk tambah templat baharu:
 *   1. Cipta fail templates/<id>.js yang eksport objek { id, kod, nama, ikon, keterangan,
 *      bahasa: ['ms'|'en'], fields: [...], tajukRingkas(d), build(ctx) → blok[] }
 *   2. Import dan tambah dalam TEMPLATES di bawah.
 * Rujuk lib/compose.js untuk jenis blok dan pembantu (suratStandard, blokTandatangan, ...).
 */
import permohonan from './permohonan.js';
import kebenaran from './kebenaran.js';
import jemputan from './jemputan.js';
import pengesahan from './pengesahan.js';
import tawaran from './tawaran.js';
import notis from './notis.js';
import kosong from './kosong.js';
import minit from './minit.js';

export const TEMPLATES = [permohonan, kebenaran, jemputan, pengesahan, tawaran, notis, kosong, minit];

export function getTemplate(id) {
  return TEMPLATES.find((t) => t.id === id);
}
