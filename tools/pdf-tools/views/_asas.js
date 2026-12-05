/**
 * Alat PDF — views/_asas.js
 * Kerangka kongsi untuk setiap sub-alat (aliran: muat naik → pratonton → tindakan → proses → muat turun).
 */
import { h, zonMuatNaik, kotakKemajuan, kotakRalat, bacaFail, adakahPdf, toast } from '../lib/ui.js';
import { bukaDokumen, pengurusThumbnail } from '../lib/render.js';
import { formatSaiz, HAD_FAIL_BESAR } from '../lib/halaman.js';

/**
 * @returns {{root, langkahFail, kerja, pilihan, tindakan, butang, kemajuan, ralat, hasil, bersih:Function[]}}
 */
export function kerangka({ tajuk, ikon, keterangan, teksButang = 'Proses' }) {
  const butang = h('button', { type: 'button', class: 'kp-btn pt-btn--besar pt-proses', disabled: true }, `⚙ ${teksButang}`);
  const k = {
    langkahFail: h('div', { class: 'pt-langkah pt-langkah--fail' }),
    kerja: h('div', { class: 'pt-langkah pt-langkah--kerja', hidden: true }),
    pilihan: h('div', { class: 'pt-pilihan', hidden: true }),
    butang,
    kemajuan: kotakKemajuan(),
    ralat: kotakRalat(),
    hasil: h('div', { class: 'pt-tempat-hasil' }),
    bersih: []
  };
  k.tindakan = h('div', { class: 'pt-tindakan', hidden: true }, k.ralat, k.kemajuan, butang);
  k.root = h('section', { class: 'pt-alat' },
    h('div', { class: 'pt-alat__kepala' },
      h('a', { class: 'pt-balik', href: '#' }, '← Semua alat PDF'),
      h('h2', { class: 'pt-alat__tajuk' }, h('span', { 'aria-hidden': 'true' }, ikon), ' ', tajuk),
      h('p', { class: 'pt-alat__ket' }, keterangan)),
    k.langkahFail, k.kerja, k.pilihan, k.tindakan, k.hasil);
  /** Tunjuk/sorok bahagian kerja selepas fail dimuat. */
  k.sedia = (ada) => {
    k.kerja.hidden = !ada; k.pilihan.hidden = !ada; k.tindakan.hidden = !ada;
    if (!ada) k.hasil.replaceChildren();
  };
  return k;
}

/** Jalur maklumat fail dimuat + butang tukar fail. */
export function jalurFail(file, bilHalaman, onTukar) {
  return h('div', { class: 'pt-jalur' },
    h('span', { class: 'pt-jalur__ikon', 'aria-hidden': 'true' }, '📄'),
    h('div', { class: 'pt-jalur__info' },
      h('strong', {}, file.name),
      h('small', {}, `${bilHalaman} halaman · ${formatSaiz(file.size)}${file.size > HAD_FAIL_BESAR ? ' · fail besar' : ''}`)),
    h('button', { type: 'button', class: 'kp-btn pt-btn--kedua pt-btn--kecil', onclick: onTukar }, 'Tukar fail'));
}

/**
 * Langkah muat naik satu PDF. Selepas dibaca, `onSedia({file, bytes, doc, bil})` dipanggil.
 * Dokumen pdf.js dimusnahkan secara automatik bila fail ditukar / alat ditutup.
 */
export function langkahSatuPdf(k, onSedia, { tajukZon = 'Pilih fail PDF' } = {}) {
  let docSemasa = null;
  const tutupDoc = () => { docSemasa?.destroy?.(); docSemasa = null; };
  k.bersih.push(tutupDoc);

  function tunjukZon() {
    tutupDoc();
    k.sedia(false);
    k.langkahFail.replaceChildren(zonMuatNaik({
      accept: 'application/pdf,.pdf', tajuk: tajukZon, ikon: '📄', tapis: adakahPdf,
      onFail: ([file]) => muat(file)
    }));
  }

  async function muat(file) {
    k.ralat.sorok();
    k.langkahFail.replaceChildren(h('p', { class: 'pt-memuat' }, h('span', { class: 'pt-spinner' }), ` Membaca ${file.name}…`));
    try {
      const bytes = await bacaFail(file);
      const doc = await bukaDokumen(bytes);
      docSemasa = doc;
      k.langkahFail.replaceChildren(jalurFail(file, doc.numPages, tunjukZon));
      k.sedia(true);
      await onSedia({ file, bytes, doc, bil: doc.numPages });
    } catch (e) {
      console.error(e);
      tunjukZon();
      toast(e.message || String(e), 'ralat');
      k.langkahFail.prepend(h('div', { class: 'pt-ralat', role: 'alert' }, `⚠ ${e.message || e}`));
    }
  }
  tunjukZon();
  return { tunjukZon };
}

/** Pengurus thumbnail yang dihentikan automatik bila alat ditutup. */
export function thumbnailUntuk(k, o) {
  const p = pengurusThumbnail(o);
  k.bersih.push(() => p.henti());
  return p;
}

/** Elemen thumbnail (kanvas dimuat secara malas). */
export function kadThumb(pengurus, doc, no, { label = `${no}`, kelas = '' } = {}) {
  const gambar = h('div', { class: 'pt-thumb__gambar' }, h('span', { class: 'pt-spinner' }));
  const kad = h('div', { class: `pt-thumb ${kelas}` }, gambar, h('span', { class: 'pt-thumb__no' }, label));
  pengurus.daftar(gambar, doc, no);
  kad.gambar = gambar;
  return kad;
}

/** Kumpulan butang radio. */
export function radio(nama, pilihan, nilai, onUbah) {
  const kum = h('div', { class: 'pt-radio', role: 'radiogroup' }, pilihan.map(([v, label, ket]) =>
    h('label', { class: 'pt-radio__item' },
      h('input', { type: 'radio', name: nama, value: v, checked: v === nilai, onchange: () => onUbah(v) }),
      h('span', {}, label, ket ? h('small', {}, ket) : null))));
  kum.nilai = () => kum.querySelector('input:checked')?.value;
  return kum;
}

/** Medan berlabel. */
export function medan(label, kawalan, ket) {
  return h('label', { class: 'pt-medan' }, h('span', { class: 'pt-medan__label' }, label), kawalan, ket ? h('small', {}, ket) : null);
}

/** <select> dengan nilai awal. */
export function pilih(senarai, nilai, onUbah) {
  const s = h('select', { onchange: () => onUbah?.(s.value) }, senarai.map(([v, l]) => h('option', { value: v }, l)));
  s.value = nilai;
  return s;
}
