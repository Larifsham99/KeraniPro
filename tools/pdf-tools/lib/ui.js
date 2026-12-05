/**
 * Alat PDF — lib/ui.js
 * Komponen UI kongsi semua sub-alat: zon muat naik, amaran fail besar, kemajuan,
 * kad hasil + muat turun, susun seret (pointer — berfungsi di skrin sentuh), imej.
 */
import { save, getAll, remove } from '../../../shared/storage.js';
import { formatSaiz, failBesar, HAD_FAIL_BESAR, peratusJimat } from './halaman.js';
import { buatZip } from './zip.js';

/** Cipta elemen: h('div', { class: 'x', onclick: fn }, 'teks', anak) */
export function h(tag, props = {}, ...anak) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const a of anak.flat()) if (a != null && a !== false) el.append(a instanceof Node ? a : String(a));
  return el;
}

/** Baca File → Uint8Array. */
export async function bacaFail(file) {
  return new Uint8Array(await file.arrayBuffer());
}

export const adakahPdf = (f) => f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
export const adakahImej = (f) => f && (/^image\/(jpeg|png|webp|gif|bmp)$/.test(f.type) || /\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name));

/**
 * Zon muat naik (seret & lepas + butang pilih fail).
 * @param {{accept:string, multiple?:boolean, tajuk:string, keterangan?:string, tapis?:(f:File)=>boolean, onFail:(files:File[])=>void}} o
 */
export function zonMuatNaik(o) {
  const input = h('input', { type: 'file', accept: o.accept, multiple: !!o.multiple, hidden: true });
  const zon = h('div', { class: 'pt-zon', tabindex: '0', role: 'button', 'aria-label': o.tajuk },
    h('div', { class: 'pt-zon__ikon', 'aria-hidden': 'true' }, o.ikon || '📂'),
    h('p', { class: 'pt-zon__tajuk' }, o.tajuk),
    h('p', { class: 'pt-zon__ket' }, o.keterangan || 'Seret & lepas fail di sini, atau'),
    h('span', { class: 'kp-btn' }, o.multiple ? 'Pilih fail' : 'Pilih fail'),
    h('p', { class: 'pt-zon__privasi' }, '🔒 Fail diproses dalam peranti anda sahaja — tidak dimuat naik ke mana-mana.'),
    input);
  const hantar = (senarai) => {
    let files = [...senarai];
    const ditolak = o.tapis ? files.filter((f) => !o.tapis(f)) : [];
    if (o.tapis) files = files.filter(o.tapis);
    if (!o.multiple) files = files.slice(0, 1);
    if (ditolak.length) toast(`${ditolak.length} fail diabaikan (format tidak disokong).`);
    if (files.length) o.onFail(files);
  };
  zon.addEventListener('click', (e) => { if (e.target !== input) input.click(); });
  zon.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  input.addEventListener('change', () => { hantar(input.files); input.value = ''; });
  zon.addEventListener('dragover', (e) => { e.preventDefault(); zon.classList.add('pt-zon--atas'); });
  zon.addEventListener('dragleave', () => zon.classList.remove('pt-zon--atas'));
  zon.addEventListener('drop', (e) => { e.preventDefault(); zon.classList.remove('pt-zon--atas'); hantar(e.dataTransfer.files); });
  zon.pilih = () => input.click();
  return zon;
}

/** Butang kecil "tambah fail" yang membuka pemilih fail. */
export function butangTambahFail({ accept, multiple = true, teks, tapis, onFail }) {
  const input = h('input', { type: 'file', accept, multiple, hidden: true });
  input.addEventListener('change', () => {
    const f = [...input.files].filter(tapis || (() => true));
    input.value = '';
    if (f.length) onFail(f);
  });
  return h('span', {}, h('button', { type: 'button', class: 'kp-btn pt-btn--kedua', onclick: () => input.click() }, teks), input);
}

/** Dialog sah/batal (Promise<boolean>). */
export function sahkan(tajuk, mesej, { ya = 'Teruskan', tidak = 'Batal' } = {}) {
  return new Promise((resolve) => {
    const dlg = h('dialog', { class: 'pt-dialog' },
      h('h3', {}, tajuk), h('p', {}, mesej),
      h('div', { class: 'pt-dialog__butang' },
        h('button', { type: 'button', class: 'kp-btn pt-btn--kedua', onclick: () => tutup(false) }, tidak),
        h('button', { type: 'button', class: 'kp-btn', onclick: () => tutup(true) }, ya)));
    function tutup(v) { dlg.close(); dlg.remove(); resolve(v); }
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); tutup(false); });
    document.body.append(dlg);
    if (dlg.showModal) dlg.showModal(); else resolve(window.confirm(`${tajuk}\n\n${mesej}`));
  });
}

/** Amaran sebelum proses jika jumlah saiz > 20 MB. Pulangkan true jika teruskan. */
export async function semakFailBesar(senaraiSaiz) {
  if (!failBesar(senaraiSaiz)) return true;
  const jumlah = senaraiSaiz.reduce((a, b) => a + b, 0);
  return sahkan('Fail besar',
    `Jumlah saiz fail ${formatSaiz(jumlah)} (melebihi ${formatSaiz(HAD_FAIL_BESAR)}). Pemprosesan mungkin mengambil masa ` +
    'beberapa minit dan menggunakan banyak memori — terutamanya di telefon. Jangan tutup halaman ini sehingga selesai.',
    { ya: 'Proses juga' });
}

/** Paparan mesej ringkas di bawah skrin. */
export function toast(mesej, jenis = 'info') {
  const t = h('div', { class: `pt-toast pt-toast--${jenis}`, role: 'status' }, mesej);
  document.body.append(t);
  setTimeout(() => t.classList.add('pt-toast--hilang'), 3200);
  setTimeout(() => t.remove(), 3800);
}

/** Kotak ralat (dalam halaman). */
export function kotakRalat() {
  const el = h('div', { class: 'pt-ralat', role: 'alert', hidden: true });
  el.tunjuk = (e) => { el.textContent = `⚠ ${e?.message || e}`; el.hidden = false; el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
  el.sorok = () => { el.hidden = true; };
  return el;
}

/** Bar kemajuan. */
export function kotakKemajuan() {
  const bar = h('div', { class: 'pt-kemajuan__isi' });
  const teks = h('span', { class: 'pt-kemajuan__teks' }, 'Memproses…');
  const peratus = h('span', { class: 'pt-kemajuan__peratus' }, '0%');
  const el = h('div', { class: 'pt-kemajuan', hidden: true, role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100' },
    h('div', { class: 'pt-kemajuan__label' }, teks, peratus), h('div', { class: 'pt-kemajuan__trek' }, bar));
  el.set = (f, m) => {
    const p = Math.round(Math.min(Math.max(f || 0, 0), 1) * 100);
    bar.style.width = `${p}%`; peratus.textContent = `${p}%`; el.setAttribute('aria-valuenow', String(p));
    if (m) teks.textContent = m;
  };
  el.mula = (m = 'Memproses…') => { el.hidden = false; el.set(0, m); };
  el.tamat = () => { el.hidden = true; };
  return el;
}

/** Cetuskan muat turun. */
export function muatTurun(bytes, nama, mime = 'application/pdf') {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const a = h('a', { href: url, download: nama });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Kad hasil dengan butang muat turun.
 * @param {{fail:{nama:string,bytes:Uint8Array}[], namaZip?:string, saizAsal?:number, nota?:string}} o
 */
export function kadHasil(o) {
  const jumlah = o.fail.reduce((a, f) => a + f.bytes.length, 0);
  const kad = h('section', { class: 'pt-hasil', 'aria-live': 'polite' },
    h('h3', { class: 'pt-hasil__tajuk' }, '✅ Siap!'));
  if (o.saizAsal) {
    const jimat = peratusJimat(o.saizAsal, jumlah);
    const nisbah = Math.min(1, jumlah / o.saizAsal);
    kad.append(h('div', { class: 'pt-banding' },
      h('div', { class: 'pt-banding__baris' }, h('span', {}, 'Sebelum'), h('div', { class: 'pt-banding__bar pt-banding__bar--asal' }), h('strong', {}, formatSaiz(o.saizAsal))),
      h('div', { class: 'pt-banding__baris' }, h('span', {}, 'Selepas'), h('div', { class: 'pt-banding__bar', style: `width:${Math.max(4, nisbah * 100)}%` }), h('strong', {}, formatSaiz(jumlah))),
      h('p', { class: jimat > 0 ? 'pt-banding__jimat' : 'pt-banding__tiada' },
        jimat > 0 ? `Saiz berkurang ${jimat}%` : 'Fail ini sudah padat — tiada pengurangan ketara.')));
  }
  if (o.nota) kad.append(h('p', { class: 'pt-hasil__nota' }, o.nota));
  const butang = h('div', { class: 'pt-hasil__butang' });
  if (o.fail.length === 1) {
    const f = o.fail[0];
    butang.append(h('button', { type: 'button', class: 'kp-btn pt-btn--besar', onclick: () => muatTurun(f.bytes, f.nama) },
      `⬇ Muat turun ${f.nama} (${formatSaiz(f.bytes.length)})`));
  } else {
    butang.append(h('button', { type: 'button', class: 'kp-btn pt-btn--besar', onclick: () => muatTurun(buatZip(o.fail.map((f) => ({ nama: f.nama, data: f.bytes }))), o.namaZip || 'fail.zip', 'application/zip') },
      `⬇ Muat turun semua (ZIP, ${o.fail.length} fail)`));
    const senarai = h('ul', { class: 'pt-hasil__senarai' }, o.fail.map((f) => h('li', {},
      h('span', {}, f.nama), h('small', {}, formatSaiz(f.bytes.length)),
      h('button', { type: 'button', class: 'pt-pautan', onclick: () => muatTurun(f.bytes, f.nama) }, 'Muat turun'))));
    butang.append(h('details', { class: 'pt-hasil__asing' }, h('summary', {}, 'Atau muat turun fail satu per satu'), senarai));
  }
  kad.append(butang);
  if (navigator.canShare && o.fail.length <= 10) {
    const failKongsi = o.fail.map((f) => new File([f.bytes], f.nama, { type: 'application/pdf' }));
    if (navigator.canShare({ files: failKongsi })) {
      kad.append(h('button', { type: 'button', class: 'kp-btn pt-btn--kedua', onclick: () => navigator.share({ files: failKongsi }).catch(() => {}) }, '📤 Kongsi'));
    }
  }
  return kad;
}

/**
 * Jalankan proses dengan UI: lumpuhkan butang, papar kemajuan, tangkap ralat.
 * `fn(kemajuan)` pulangkan elemen kad hasil (dimasukkan ke `tempatHasil`).
 */
export async function jalankanProses({ butang, kemajuan, ralat, tempatHasil, saizInput = [], fn }) {
  ralat?.sorok();
  if (!(await semakFailBesar(saizInput))) return;
  butang.disabled = true;
  tempatHasil.replaceChildren();
  kemajuan.mula();
  const mula = performance.now();
  try {
    const kad = await fn((f, m) => kemajuan.set(f, m));
    kemajuan.set(1, 'Siap');
    if (kad) {
      const saat = (performance.now() - mula) / 1000;
      kad.querySelector('.pt-hasil__tajuk')?.append(h('small', {}, ` dalam ${saat < 1 ? '<1' : saat.toFixed(1)} saat`));
      tempatHasil.replaceChildren(kad);
      kad.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  } catch (e) {
    console.error(e);
    const m = String(e?.message || e);
    ralat?.tunjuk(/memory|allocation|Array buffer/i.test(m) ? 'Memori peranti tidak mencukupi untuk fail sebesar ini. Cuba fail lebih kecil atau gunakan komputer.' : m);
  } finally {
    kemajuan.tamat();
    butang.disabled = false;
  }
}

/**
 * Jadikan anak-anak `bekas` boleh disusun dengan seret (tetikus & sentuh).
 * Seret bermula pada elemen `.pt-pegang` (atau keseluruhan item jika `seluruh: true` dengan tetikus).
 * `onSusun(dari, ke)` dipanggil selepas lepas.
 */
export function bolehSusun(bekas, { pemilihItem = '[data-susun]', onSusun }) {
  let seret = null;
  function mula(e) {
    const pegang = e.target.closest('.pt-pegang');
    if (!pegang || !bekas.contains(pegang) || e.button > 0) return;
    const item = pegang.closest(pemilihItem);
    if (!item) return;
    e.preventDefault();
    const items = [...bekas.querySelectorAll(pemilihItem)];
    const kotak = item.getBoundingClientRect();
    const hantu = item.cloneNode(true);
    hantu.classList.add('pt-hantu');
    Object.assign(hantu.style, { width: `${kotak.width}px`, height: `${kotak.height}px`, left: `${kotak.left}px`, top: `${kotak.top}px` });
    // salin kandungan kanvas ke klon
    item.querySelectorAll('canvas').forEach((c, i) => {
      const k = hantu.querySelectorAll('canvas')[i];
      if (k) { k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); }
    });
    document.body.append(hantu);
    item.classList.add('pt-sedang-seret');
    seret = { item, hantu, dari: items.indexOf(item), dx: e.clientX - kotak.left, dy: e.clientY - kotak.top, id: e.pointerId };
    pegang.setPointerCapture?.(e.pointerId);
  }
  function gerak(e) {
    if (!seret || e.pointerId !== seret.id) return;
    e.preventDefault();
    seret.hantu.style.left = `${e.clientX - seret.dx}px`;
    seret.hantu.style.top = `${e.clientY - seret.dy}px`;
    // auto skrol
    const tepi = 60;
    if (e.clientY < tepi) window.scrollBy(0, -12); else if (e.clientY > innerHeight - tepi) window.scrollBy(0, 12);
    seret.hantu.style.visibility = 'hidden';
    const bawah = document.elementFromPoint(e.clientX, e.clientY)?.closest(pemilihItem);
    seret.hantu.style.visibility = '';
    if (!bawah || bawah === seret.item || !bekas.contains(bawah)) return;
    const r = bawah.getBoundingClientRect();
    const mendatar = getComputedStyle(bekas).display.includes('grid') || getComputedStyle(bekas).flexDirection === 'row';
    const selepas = mendatar ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2;
    bawah.parentNode.insertBefore(seret.item, selepas ? bawah.nextSibling : bawah);
  }
  function tamat(e) {
    if (!seret || e.pointerId !== seret.id) return;
    const { item, hantu, dari } = seret;
    seret = null;
    hantu.remove();
    item.classList.remove('pt-sedang-seret');
    const ke = [...bekas.querySelectorAll(pemilihItem)].indexOf(item);
    if (ke !== dari) onSusun(dari, ke);
  }
  bekas.addEventListener('pointerdown', mula);
  bekas.addEventListener('pointermove', gerak);
  bekas.addEventListener('pointerup', tamat);
  bekas.addEventListener('pointercancel', tamat);
}

/** Data URL → { data: Uint8Array, jenis: 'png'|'jpg'|..., mime } */
export function dataUrlKeBytes(dataUrl) {
  const m = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(dataUrl || '');
  if (!m) throw new Error('Imej tidak sah.');
  const bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
  const data = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
  const jenis = /png/.test(m[1]) ? 'png' : /jpe?g/.test(m[1]) ? 'jpg' : m[1].split('/')[1];
  return { data, jenis, mime: m[1] };
}

/** Muat imej (File/Blob/URL) → ImageBitmap atau HTMLImageElement (orientasi EXIF dipatuhi). */
export async function muatImej(sumber) {
  if (sumber instanceof Blob && 'createImageBitmap' in globalThis) {
    try { return await createImageBitmap(sumber, { imageOrientation: 'from-image' }); } catch { /* jatuh ke <img> */ }
  }
  const url = typeof sumber === 'string' ? sumber : URL.createObjectURL(sumber);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new Error('Imej tidak dapat dibaca.');
  } finally {
    if (typeof sumber !== 'string') setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/**
 * Sedia imej untuk PDF: kecilkan jika melebihi `maksPiksel` (sisi terpanjang) dan kod semula.
 * PNG lut sinar kekal PNG (untuk tandatangan/cop); lain-lain → JPEG.
 * @returns {Promise<{data:Uint8Array, jenis:'jpg'|'png', lebar:number, tinggi:number}>}
 */
export async function sediaImej(sumber, { maksPiksel = 2400, kualiti = 0.85, kekalLutSinar = false } = {}) {
  const img = await muatImej(sumber);
  const w0 = img.width || img.naturalWidth, h0 = img.height || img.naturalHeight;
  const s = Math.min(1, maksPiksel / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * s)), hh = Math.max(1, Math.round(h0 * s));
  const kanvas = document.createElement('canvas');
  kanvas.width = w; kanvas.height = hh;
  const ctx = kanvas.getContext('2d');
  if (!kekalLutSinar) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, hh); }
  ctx.drawImage(img, 0, 0, w, hh);
  img.close?.();
  const jenis = kekalLutSinar ? 'png' : 'jpg';
  const blob = await new Promise((r) => kanvas.toBlob(r, jenis === 'png' ? 'image/png' : 'image/jpeg', kualiti));
  kanvas.width = kanvas.height = 0;
  if (!blob) throw new Error('Imej tidak dapat diproses.');
  return { data: new Uint8Array(await blob.arrayBuffer()), jenis, lebar: w, tinggi: hh };
}

// ---------- Sejarah (rekod metadata sahaja — fail TIDAK disimpan) ----------
const STORE = 'pdf-tools';
const MAKS_SEJARAH = 30;

export async function rekodSejarah({ alat, namaFail, saizAsal, saizHasil, bilFail = 1, bilHalaman }) {
  try {
    await save(STORE, { jenis: 'sejarah', alat, namaFail, saizAsal, saizHasil, bilFail, bilHalaman, masa: new Date().toISOString() });
    const semua = await senaraiSejarah();
    for (const r of semua.slice(MAKS_SEJARAH)) await remove(STORE, r.id);
  } catch (e) { console.warn('[pdf-tools] sejarah tidak disimpan', e); }
}

export async function senaraiSejarah() {
  try {
    return (await getAll(STORE)).filter((r) => r.jenis === 'sejarah').sort((a, b) => String(b.masa).localeCompare(String(a.masa)));
  } catch { return []; }
}

export async function padamSejarah() {
  for (const r of await senaraiSejarah()) await remove(STORE, r.id);
}
