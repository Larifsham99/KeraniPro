/**
 * KeraniPro — shared/letterhead.js
 * Aset kepala surat yang digunakan semula oleh semua modul (surat, invois, sijil, dll).
 * Disimpan dalam store `letterhead` (IndexedDB) melalui shared/storage.js.
 *
 * Imej (gambarKepala, gambarSambungan, logo, cop, tandatangan) disimpan sebagai data URL base64, cth "data:image/png;base64,...".
 *
 * Penggunaan:
 *   import { getLetterhead, saveLetterhead, setImage, fileToBase64 } from '../../shared/letterhead.js';
 *   await saveLetterhead({ namaSyarikat: 'Syarikat ABC Sdn Bhd' });
 *   await setImage('logo', await fileToBase64(inputFail.files[0]));
 *   const lh = await getLetterhead();  // { namaSyarikat, logo, cop, tandatangan, ... }
 */
import { get, save } from './storage.js';

const STORE = 'letterhead';
const DEFAULT_ID = 'default';

/** Jenis imej yang dibenarkan. */
export const IMAGE_FIELDS = ['gambarKepala', 'gambarSambungan', 'logo', 'cop', 'tandatangan'];

/** Struktur lalai kepala surat. */
export const EMPTY_LETTERHEAD = Object.freeze({
  id: DEFAULT_ID,
  namaSyarikat: '',
  noPendaftaran: '',
  alamat: '',
  telefon: '',
  emel: '',
  laman: '',
  namaPenandatangan: '',
  jawatanPenandatangan: '',
  gambarKepala: null, // data URL base64 — gambar kepala surat penuh (banner), pilihan
  gambarSambungan: null, // data URL base64 — letterhead muka surat 2 dan seterusnya (A4 penuh), pilihan
  logo: null,        // data URL base64
  cop: null,         // data URL base64
  tandatangan: null, // data URL base64
  susunAtur: null    // kedudukan/saiz/papar imej — rujuk tools/surat-rasmi/lib/susun-atur.js (null = lalai)
});

/** Ambil kepala surat (sentiasa pulangkan objek lengkap, walaupun belum disimpan). */
export async function getLetterhead(id = DEFAULT_ID) {
  const rec = await get(STORE, id);
  return { ...EMPTY_LETTERHEAD, id, ...(rec || {}) };
}

/** Simpan/kemas kini sebahagian medan kepala surat (gabung dengan yang sedia ada). */
export async function saveLetterhead(fields = {}, id = DEFAULT_ID) {
  const current = await getLetterhead(id);
  return save(STORE, { ...current, ...fields, id });
}

/** Ambil nama syarikat sahaja. */
export async function getCompanyName(id = DEFAULT_ID) {
  return (await getLetterhead(id)).namaSyarikat;
}

/** Simpan nama syarikat. */
export function setCompanyName(nama, id = DEFAULT_ID) {
  return saveLetterhead({ namaSyarikat: String(nama ?? '').trim() }, id);
}

function assertImageField(field) {
  if (!IMAGE_FIELDS.includes(field)) {
    throw new Error(`Medan imej tidak sah: "${field}". Guna salah satu: ${IMAGE_FIELDS.join(', ')}.`);
  }
}

/** Ambil imej (data URL base64) — 'gambarKepala' | 'gambarSambungan' | 'logo' | 'cop' | 'tandatangan'. */
export async function getImage(field, id = DEFAULT_ID) {
  assertImageField(field);
  return (await getLetterhead(id))[field];
}

/** Simpan imej (data URL base64). Hantar null untuk buang. */
export function setImage(field, dataUrl, id = DEFAULT_ID) {
  assertImageField(field);
  if (dataUrl !== null && !/^data:image\/[a-z0-9.+-]+;base64,/i.test(String(dataUrl))) {
    throw new Error('setImage(): nilai mesti data URL base64 imej (data:image/...;base64,...).');
  }
  return saveLetterhead({ [field]: dataUrl }, id);
}

/** Buang imej. */
export function removeImage(field, id = DEFAULT_ID) {
  return setImage(field, null, id);
}

/** Pintasan */
export const getLogo = (id) => getImage('logo', id);
export const setLogo = (d, id) => setImage('logo', d, id);
export const getCop = (id) => getImage('cop', id);
export const setCop = (d, id) => setImage('cop', d, id);
export const getTandatangan = (id) => getImage('tandatangan', id);
export const setTandatangan = (d, id) => setImage('tandatangan', d, id);
export const getGambarKepala = (id) => getImage('gambarKepala', id);
export const setGambarKepala = (d, id) => setImage('gambarKepala', d, id);

/** Tukar File/Blob (cth dari <input type="file">) kepada data URL base64. */
export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    if (!file) { reject(new Error('Tiada fail.')); return; }
    if (file.type && !file.type.startsWith('image/')) { reject(new Error('Fail mesti imej.')); return; }
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
