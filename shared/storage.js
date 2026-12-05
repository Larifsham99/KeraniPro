/**
 * KeraniPro — shared/storage.js
 * Wrapper IndexedDB generik. SEMUA modul guna fungsi ini; jangan tulis logik IndexedDB sendiri.
 *
 * Penggunaan (ES module):
 *   import { save, get, getAll, remove } from '../../shared/storage.js';
 *   await save('invois', { id: 'INV-001', jumlah: 120 });
 *   const inv = await get('invois', 'INV-001');
 *
 * Setiap rekod mesti ada medan `id` (string/nombor). Jika tiada, `save` akan jana satu.
 * Untuk tambah store baharu: tambah nama dalam STORES dan naikkan DB_VERSION.
 */

export const DB_NAME = 'keranipro';
export const DB_VERSION = 1;

/** Senarai object store. Satu store setiap modul + `letterhead` untuk aset kongsi. */
export const STORES = [
  'letterhead',
  'surat-rasmi',
  'invois',
  'pdf-tools',
  'ubat-pdf',
  'sijil',
  'tetapan'
];

let dbPromise = null;

/** Buka (atau cipta) pangkalan data. Dipanggil secara automatik oleh fungsi lain. */
export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) {
      reject(new Error('IndexedDB tidak disokong pelayar ini.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: 'id' });
        }
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    req.onerror = () => { dbPromise = null; reject(req.error); };
    req.onblocked = () => console.warn('[storage] Naik taraf DB disekat oleh tab lain yang terbuka.');
  });
  return dbPromise;
}

function assertStore(store) {
  if (!STORES.includes(store)) {
    throw new Error(`Store "${store}" tidak wujud. Tambah dalam STORES (shared/storage.js) dan naikkan DB_VERSION.`);
  }
}

async function run(store, mode, fn) {
  assertStore(store);
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    let result;
    if (req) req.onsuccess = () => { result = req.result; };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaksi dibatalkan.'));
  });
}

/** Jana id unik ringkas. */
export function newId() {
  return (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
}

/**
 * Simpan (cipta atau ganti) rekod. Tambah `id` jika tiada, dan `updatedAt` (ISO).
 * @returns {Promise<object>} rekod yang disimpan
 */
export async function save(store, record) {
  if (!record || typeof record !== 'object') throw new Error('save(): rekod mesti objek.');
  const data = { ...record, id: record.id ?? newId(), updatedAt: new Date().toISOString() };
  if (!data.createdAt) data.createdAt = data.updatedAt;
  await run(store, 'readwrite', (os) => os.put(data));
  return data;
}

/** Ambil satu rekod ikut id. Pulangkan `undefined` jika tiada. */
export function get(store, id) {
  return run(store, 'readonly', (os) => os.get(id));
}

/** Ambil semua rekod dalam store. */
export async function getAll(store) {
  return (await run(store, 'readonly', (os) => os.getAll())) ?? [];
}

/** Padam satu rekod ikut id. (`delete` ialah kata kunci JS, jadi nama fungsi ialah `remove`; alias `del` juga dieksport.) */
export async function remove(store, id) {
  await run(store, 'readwrite', (os) => os.delete(id));
}
export { remove as del };

/** Kosongkan keseluruhan store. */
export async function clear(store) {
  await run(store, 'readwrite', (os) => os.clear());
}
