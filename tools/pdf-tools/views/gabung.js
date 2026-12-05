/** Alat PDF — Gabung PDF */
import { h, zonMuatNaik, butangTambahFail, bacaFail, adakahPdf, bolehSusun, kadHasil, jalankanProses, rekodSejarah, toast } from '../lib/ui.js';
import { bukaDokumen, renderHalaman } from '../lib/render.js';
import { formatSaiz, pindah, namaFailHasil } from '../lib/halaman.js';
import { gabungPdf } from '../lib/ops.js';
import { kerangka } from './_asas.js';

export function mount(bekas) {
  const k = kerangka({ tajuk: 'Gabung PDF', ikon: '🧩', keterangan: 'Gabungkan beberapa fail PDF menjadi satu. Seret ⠿ untuk susun urutan.', teksButang: 'Gabung PDF' });
  let fail = []; // { id, file, bytes, bil, thumb }
  let id = 0;

  const senarai = h('ol', { class: 'pt-senarai' });
  const info = h('p', { class: 'pt-info' });
  const tambah = butangTambahFail({ accept: 'application/pdf,.pdf', teks: '＋ Tambah PDF', tapis: adakahPdf, onFail: tambahFail });
  k.kerja.append(h('div', { class: 'pt-bar-alat' }, info, tambah), senarai);
  bolehSusun(senarai, { pemilihItem: '[data-susun]', onSusun: (dari, ke) => { fail = pindah(fail, dari, ke); lukis(); } });

  const zon = zonMuatNaik({ accept: 'application/pdf,.pdf', multiple: true, tajuk: 'Pilih fail-fail PDF untuk digabung', ikon: '🧩', tapis: adakahPdf, onFail: tambahFail });
  k.langkahFail.append(zon);

  async function tambahFail(files) {
    k.ralat.sorok();
    for (const file of files) {
      const item = { id: ++id, file, bytes: null, bil: null, thumb: h('div', { class: 'pt-senarai__thumb' }, h('span', { class: 'pt-spinner' })) };
      fail.push(item);
      lukis();
      try {
        item.bytes = await bacaFail(file);
        const doc = await bukaDokumen(item.bytes);
        item.bil = doc.numPages;
        const { kanvas } = await renderHalaman(doc, 1, { lebar: 56 });
        item.thumb.replaceChildren(kanvas);
        setTimeout(() => doc.destroy().catch(() => {}), 1500);
      } catch (e) {
        fail = fail.filter((f) => f !== item);
        toast(`${file.name}: ${e.message}`, 'ralat');
      }
      lukis();
    }
  }

  function lukis() {
    const ada = fail.length > 0;
    k.langkahFail.hidden = ada;
    k.sedia(ada);
    k.pilihan.hidden = true;
    const jumlahHal = fail.reduce((a, f) => a + (f.bil || 0), 0);
    const jumlahSaiz = fail.reduce((a, f) => a + f.file.size, 0);
    info.textContent = `${fail.length} fail · ${jumlahHal} halaman · ${formatSaiz(jumlahSaiz)}`;
    k.butang.disabled = fail.length < 2 || fail.some((f) => !f.bytes);
    k.butang.title = fail.length < 2 ? 'Pilih sekurang-kurangnya 2 fail' : '';
    senarai.replaceChildren(...fail.map((f, i) => h('li', { class: 'pt-senarai__item', dataset: { susun: '' } },
      h('span', { class: 'pt-pegang', title: 'Seret untuk susun', 'aria-hidden': 'true' }, '⠿'),
      h('span', { class: 'pt-senarai__no' }, i + 1),
      f.thumb,
      h('div', { class: 'pt-senarai__info' }, h('strong', {}, f.file.name),
        h('small', {}, f.bil ? `${f.bil} halaman · ${formatSaiz(f.file.size)}` : 'Membaca…')),
      h('div', { class: 'pt-senarai__aksi' },
        h('button', { type: 'button', class: 'pt-ikon-btn', title: 'Naik', 'aria-label': `Naikkan ${f.file.name}`, disabled: i === 0, onclick: () => { fail = pindah(fail, i, i - 1); lukis(); } }, '↑'),
        h('button', { type: 'button', class: 'pt-ikon-btn', title: 'Turun', 'aria-label': `Turunkan ${f.file.name}`, disabled: i === fail.length - 1, onclick: () => { fail = pindah(fail, i, i + 1); lukis(); } }, '↓'),
        h('button', { type: 'button', class: 'pt-ikon-btn pt-ikon-btn--padam', title: 'Buang', 'aria-label': `Buang ${f.file.name}`, onclick: () => { fail = fail.filter((x) => x !== f); lukis(); } }, '✕')))));
  }

  k.butang.addEventListener('click', () => jalankanProses({
    ...k, tempatHasil: k.hasil, saizInput: fail.map((f) => f.file.size),
    fn: async (kemajuan) => {
      const bytes = await gabungPdf(fail.map((f) => f.bytes), kemajuan);
      const nama = namaFailHasil(fail[0].file.name, 'gabung');
      const bilHal = fail.reduce((a, f) => a + f.bil, 0);
      rekodSejarah({ alat: 'Gabung PDF', namaFail: `${fail.length} fail → ${nama}`, saizAsal: fail.reduce((a, f) => a + f.file.size, 0), saizHasil: bytes.length, bilHalaman: bilHal });
      return kadHasil({ fail: [{ nama, bytes }], nota: `${fail.length} fail digabung — ${bilHal} halaman.` });
    }
  }));

  bekas.replaceChildren(k.root);
  return () => k.bersih.forEach((f) => f());
}
