// Ujian: tetapan letterhead muka surat 2+ dan pemisah muka surat `---`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { halaman2, lhUntukSurat, latarHalaman2, atasHalaman2Pt, getSusunAtur } from '../lib/susun-atur.js';
import { dariTeks } from '../lib/compose.js';
import { pecahHalaman } from '../lib/render-html.js';

const IMG = 'data:image/png;base64,AAAA';
const IMG2 = 'data:image/png;base64,BBBB';
const lh = (susunAtur, extra = {}) => ({ gambarKepala: IMG, gambarSambungan: null, susunAtur, ...extra });

test('rekod lama: letterhead A4 diulang → sama; banner → tiada', () => {
  assert.equal(halaman2(lh({ kepala: { mod: 'halaman' } })).letterhead, 'sama');
  assert.equal(halaman2(lh({ kepala: { mod: 'halaman', semuaHalaman: false } })).letterhead, 'tiada');
  assert.equal(halaman2(lh({ kepala: { mod: 'banner' } })).letterhead, 'tiada');
  assert.equal(halaman2({}).letterhead, 'tiada');
});

test('margin atas halaman 2: lalai ikut halaman 1 jika ada letterhead, boleh diubah', () => {
  const s = { kepala: { mod: 'halaman' }, margin: { atas: 45 } };
  assert.equal(halaman2(lh(s)).atas, 45);
  assert.equal(halaman2(lh({ ...s, halaman2: { letterhead: 'tiada' } })).atas, 20);
  assert.equal(halaman2(lh({ ...s, halaman2: { atas: 60 } })).atas, 60);
  assert.equal(halaman2(lh({ ...s, halaman2: { atas: 1 } })).atas, 5); // had bawah
  assert.ok(Math.abs(atasHalaman2Pt(lh({ ...s, halaman2: { atas: 25.4 } })) - 72) < 1e-9);
});

test('latar halaman 2: sama / lain / tiada', () => {
  const sama = latarHalaman2(lh({ kepala: { mod: 'halaman' }, halaman2: { letterhead: 'sama' } }));
  assert.equal(sama.url, IMG);
  const lain = latarHalaman2(lh({ kepala: { mod: 'halaman' }, halaman2: { letterhead: 'lain' } }, { gambarSambungan: IMG2 }));
  assert.equal(lain.url, IMG2);
  assert.equal(latarHalaman2(lh({ kepala: { mod: 'halaman' }, halaman2: { letterhead: 'lain' } })), null);
  assert.equal(latarHalaman2(lh({ kepala: { mod: 'halaman' }, halaman2: { letterhead: 'tiada' } })), null);
  // Banner biasa (dalam aliran teks) tidak diulang.
  assert.equal(latarHalaman2(lh({ kepala: { mod: 'banner' }, halaman2: { letterhead: 'sama' } })), null);
});

test('pilihan setiap surat mengatasi tetapan Kepala Surat', () => {
  const base = lh({ kepala: { mod: 'halaman' } });
  assert.equal(halaman2(lhUntukSurat(base, {})).letterhead, 'sama');
  assert.equal(halaman2(lhUntukSurat(base, { letterheadHalaman2: 'tiada' })).letterhead, 'tiada');
  assert.equal(halaman2(lhUntukSurat(base, { letterheadHalaman2: '' })).letterhead, 'sama');
  // Gambar kepala disorok untuk surat ini → tiada apa untuk diulang.
  assert.equal(latarHalaman2(lhUntukSurat(base, { sertaGambarKepala: false })), null);
});

test('getSusunAtur ada lalai halaman2', () => {
  assert.deepEqual(getSusunAtur({}).halaman2, { letterhead: null, atas: null });
});

test('dariTeks: baris --- jadi pemisah muka surat', () => {
  assert.deepEqual(dariTeks('a\n\nb'), ['a', 'b']);
  assert.deepEqual(dariTeks('a\n---\nb'), ['a', { t: 'pagebreak' }, 'b']);
  assert.deepEqual(dariTeks('a\n\n  -----  \n\nb\n\nc'), ['a', { t: 'pagebreak' }, 'b', 'c']);
  assert.deepEqual(dariTeks('---\na'), ['a']); // pemisah di awal diabaikan
  assert.deepEqual(dariTeks('a -- b'), ['a -- b']);
});

test('pecahHalaman', () => {
  const p = pecahHalaman([{ t: 'para', text: '1' }, { t: 'pagebreak' }, null, { t: 'para', text: '2' }]);
  assert.equal(p.length, 2);
  assert.equal(p[1][0].text, '2');
});
