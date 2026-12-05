/** Alat PDF — Pisah PDF */
import { h, kadHasil, jalankanProses, rekodSejarah } from '../lib/ui.js';
import { tafsirKumpulan, tafsirHalaman, teksJulat, pecahSetiap, namaAsas } from '../lib/halaman.js';
import { pisahPdf } from '../lib/ops.js';
import { kerangka, langkahSatuPdf, thumbnailUntuk, kadThumb, radio, medan } from './_asas.js';

export function mount(bekas) {
  const k = kerangka({ tajuk: 'Pisah PDF', ikon: '✂️', keterangan: 'Ekstrak halaman tertentu atau pecahkan PDF kepada beberapa fail.', teksButang: 'Pisah PDF' });
  const thumbs = thumbnailUntuk(k, { lebar: 130 });
  let s = null; // { file, bytes, doc, bil }
  let mod = 'semua', hasilMod = 'asing';
  const dipilih = new Set();

  const inputJulat = h('input', { type: 'text', inputmode: 'numeric', placeholder: 'cth: 1-3, 5, 8-10', class: 'pt-input', oninput: segar });
  const inputN = h('input', { type: 'number', min: '1', value: '2', class: 'pt-input pt-input--pendek', oninput: segar });
  const grid = h('div', { class: 'pt-grid' });
  const ringkasan = h('p', { class: 'pt-info' });

  const radioMod = radio('pt-pisah-mod', [
    ['semua', 'Semua halaman'],
    ['julat', 'Julat halaman', 'Taip nombor halaman, cth 1-3, 5'],
    ['pilih', 'Pilih pada thumbnail', 'Ketik halaman untuk pilih']
  ], mod, (v) => { mod = v; segar(); });
  const radioHasil = radio('pt-pisah-hasil', [
    ['asing', 'Setiap halaman jadi fail berasingan', 'Dimuat turun sebagai ZIP'],
    ['satu', 'Gabung halaman dipilih jadi satu PDF'],
    ['kumpulan', 'Setiap julat jadi satu fail', 'cth "1-3, 4-6" → 2 fail'],
    ['setiapN', 'Pecah setiap N halaman']
  ], hasilMod, (v) => { hasilMod = v; segar(); });

  k.pilihan.append(
    h('fieldset', { class: 'pt-kumpulan' }, h('legend', {}, '1. Halaman'), radioMod, medan('Julat halaman', inputJulat)),
    h('fieldset', { class: 'pt-kumpulan' }, h('legend', {}, '2. Hasil'), radioHasil, medan('Bilangan halaman setiap fail', inputN)),
    ringkasan);
  k.kerja.append(h('div', { class: 'pt-bar-alat' },
    h('span', { class: 'pt-info' }, 'Ketik halaman untuk pilih'),
    h('div', { class: 'pt-bar-alat__butang' },
      h('button', { type: 'button', class: 'pt-pautan', onclick: () => { for (let i = 0; i < s.bil; i++) dipilih.add(i); mod = 'pilih'; segarRadio(); segar(); } }, 'Pilih semua'),
      h('button', { type: 'button', class: 'pt-pautan', onclick: () => { dipilih.clear(); segar(); } }, 'Kosongkan'))), grid);

  function segarRadio() { radioMod.querySelector(`input[value="${mod}"]`).checked = true; }

  /** Kira kumpulan output. @returns {number[][]} */
  function kiraKumpulan() {
    if (!s) return [];
    let halaman;
    if (mod === 'semua') halaman = Array.from({ length: s.bil }, (_, i) => i);
    else if (mod === 'julat') {
      if (hasilMod === 'kumpulan') return tafsirKumpulan(inputJulat.value, s.bil);
      halaman = tafsirHalaman(inputJulat.value, s.bil);
    } else halaman = [...dipilih].sort((a, b) => a - b);
    if (!halaman.length) throw new Error('Pilih sekurang-kurangnya satu halaman (ketik thumbnail).');
    if (hasilMod === 'satu') return [halaman];
    if (hasilMod === 'setiapN') return pecahSetiap(inputN.value, halaman.length).map((g) => g.map((i) => halaman[i]));
    if (hasilMod === 'kumpulan') return [halaman]; // bukan mod julat: satu kumpulan
    return halaman.map((i) => [i]);
  }

  function segar() {
    if (!s) return;
    inputJulat.closest('.pt-medan').hidden = mod !== 'julat';
    inputN.closest('.pt-medan').hidden = hasilMod !== 'setiapN';
    radioHasil.querySelector('input[value="kumpulan"]').closest('label').hidden = mod !== 'julat';
    if (mod !== 'julat' && hasilMod === 'kumpulan') { hasilMod = 'asing'; radioHasil.querySelector('input[value="asing"]').checked = true; }
    // serlah thumbnail
    let set = new Set();
    try {
      if (mod === 'semua') set = new Set(Array.from({ length: s.bil }, (_, i) => i));
      else if (mod === 'julat') set = new Set(inputJulat.value.trim() ? tafsirHalaman(inputJulat.value, s.bil) : []);
      else set = dipilih;
    } catch { /* julat belum lengkap */ }
    grid.querySelectorAll('.pt-thumb').forEach((t, i) => {
      t.classList.toggle('pt-thumb--dipilih', set.has(i));
      t.setAttribute('aria-pressed', String(set.has(i)));
    });
    try {
      const kum = kiraKumpulan();
      ringkasan.textContent = `Hasil: ${kum.length} fail PDF (${kum.reduce((a, g) => a + g.length, 0)} halaman)${kum.length > 1 ? ' — dimuat turun sebagai ZIP' : ''}.`;
      ringkasan.classList.remove('pt-info--ralat');
      k.butang.disabled = false;
    } catch (e) {
      ringkasan.textContent = e.message;
      ringkasan.classList.add('pt-info--ralat');
      k.butang.disabled = true;
    }
  }

  langkahSatuPdf(k, (st) => {
    s = st;
    dipilih.clear();
    grid.replaceChildren(...Array.from({ length: s.bil }, (_, i) => {
      const t = kadThumb(thumbs, s.doc, i + 1, { kelas: 'pt-thumb--boleh-pilih' });
      t.tabIndex = 0;
      t.setAttribute('role', 'button');
      const togol = () => {
        if (mod !== 'pilih') {
          // mula pilihan dari keadaan semasa
          if (mod === 'julat') { try { tafsirHalaman(inputJulat.value, s.bil).forEach((x) => dipilih.add(x)); } catch { /* abai */ } }
          mod = 'pilih'; segarRadio();
        }
        dipilih.has(i) ? dipilih.delete(i) : dipilih.add(i);
        inputJulat.value = teksJulat([...dipilih]);
        segar();
      };
      t.addEventListener('click', togol);
      t.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); togol(); } });
      return t;
    }));
    segar();
  });

  k.butang.addEventListener('click', () => jalankanProses({
    ...k, tempatHasil: k.hasil, saizInput: [s.file.size],
    fn: async (kemajuan) => {
      const kumpulan = kiraKumpulan();
      const hasil = await pisahPdf(s.bytes, kumpulan, kemajuan);
      const asas = namaAsas(s.file.name);
      const fail = hasil.map((bytes, i) => ({ nama: `${asas}-hal-${teksJulat(kumpulan[i]).replace(/, /g, '_')}.pdf`, bytes }));
      rekodSejarah({ alat: 'Pisah PDF', namaFail: s.file.name, saizAsal: s.file.size, saizHasil: fail.reduce((a, f) => a + f.bytes.length, 0), bilFail: fail.length, bilHalaman: s.bil });
      return kadHasil({ fail, namaZip: `${asas}-pisah.zip` });
    }
  }));

  bekas.replaceChildren(k.root);
  return () => k.bersih.forEach((f) => f());
}
