/**
 * Ubat PDF — app.js
 * Aliran: muat naik → diagnosis automatik → pilih mod (disyorkan) → proses (kemajuan halaman demi halaman)
 *         → muat turun + perbandingan saiz. Semua dalam pelayar; fail tidak dihantar ke mana-mana.
 * Storan: store `ubat-pdf` menyimpan sejarah (metadata sahaja, maks 30) melalui shared/storage.js.
 */
import { save, getAll, remove } from '../../shared/storage.js';
import { semakBait, formatSaiz, namaFailHasil, peratusUbah } from './lib/periksa.js';
import { susunDiagnosis, tetapanRatakan, anggarSaizRatakan, halamanContoh, MOD } from './lib/diagnosis.js';

const STORE = 'ubat-pdf';
const MAKS_SEJARAH = 30;

// ---------- Utiliti DOM ----------
function h(tag, props = {}, ...anak) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const a of anak.flat()) if (a != null && a !== false) el.append(a instanceof Node ? a : String(a));
  return el;
}
const rehat = () => new Promise((r) => setTimeout(r, 0));

// Library dimuat secara malas (pdf.js ~1.8 MB) — menu muncul serta-merta.
let libPromise = null;
const muatLib = () => (libPromise ||= Promise.all([import('./lib/struktur.js'), import('./lib/render.js')])
  .then(([struktur, render]) => ({ ...struktur, ...render })));

// ---------- Keadaan ----------
const S = {
  fail: null, bytes: null, bait: null, struktur: null, pj: null, docPj: null,
  diag: null, mod: null, mampat: 'tiada', anggaran: new Map(), sedangProses: false, batal: false,
  urlHasil: null, sesi: 0
};

const app = document.getElementById('up-app');
const el = {
  zon: null, diag: null, mod: null, proses: null, hasil: null, sejarah: null
};

function bina() {
  app.replaceChildren(
    el.zon = binaZon(),
    el.diag = h('section', { class: 'up-kad', hidden: true, 'aria-live': 'polite' }),
    el.mod = h('section', { class: 'up-kad', hidden: true }),
    el.proses = h('section', { class: 'up-kad', hidden: true, 'aria-live': 'polite' }),
    el.hasil = h('section', { class: 'up-kad up-kad--hasil', hidden: true, 'aria-live': 'polite' }),
    el.sejarah = h('section', { class: 'up-sejarah' })
  );
  paparSejarah();
}

// ---------- 1. Muat naik ----------
function binaZon() {
  const input = h('input', { type: 'file', accept: 'application/pdf,.pdf,*/*', hidden: true });
  const zon = h('div', { class: 'up-zon', tabindex: '0', role: 'button', 'aria-label': 'Pilih fail PDF bermasalah' },
    h('div', { class: 'up-zon__ikon', 'aria-hidden': 'true' }, '🩹'),
    h('p', { class: 'up-zon__tajuk' }, 'Muat naik PDF yang bermasalah'),
    h('p', { class: 'up-zon__ket' }, 'Fail yang tak boleh dibuka di telefon/komputer lain, papar kosong, tulisan pelik, atau terlalu besar. Seret & lepas di sini, atau'),
    h('span', { class: 'kp-btn' }, 'Pilih fail'),
    h('p', { class: 'up-zon__privasi' }, '🔒 Fail diperiksa & dibaiki dalam peranti anda sahaja — tidak dimuat naik ke mana-mana.'),
    input);
  const hantar = (files) => { const f = files?.[0]; if (f) mulaDiagnosis(f); };
  zon.addEventListener('click', (e) => { if (e.target !== input && !S.sedangProses) input.click(); });
  zon.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !S.sedangProses) { e.preventDefault(); input.click(); } });
  input.addEventListener('change', () => { hantar(input.files); input.value = ''; });
  zon.addEventListener('dragover', (e) => { e.preventDefault(); zon.classList.add('up-zon--atas'); });
  zon.addEventListener('dragleave', () => zon.classList.remove('up-zon--atas'));
  zon.addEventListener('drop', (e) => { e.preventDefault(); zon.classList.remove('up-zon--atas'); if (!S.sedangProses) hantar(e.dataTransfer.files); });
  zon.pilih = () => input.click();
  return zon;
}

async function tutupDocPj() {
  const d = S.docPj; S.docPj = null;
  if (d) { try { await d.destroy(); } catch { /* abaikan */ } }
}

function setSemula() {
  if (S.urlHasil) { URL.revokeObjectURL(S.urlHasil); S.urlHasil = null; }
  Object.assign(S, { fail: null, bytes: null, bait: null, struktur: null, pj: null, diag: null, mod: null, mampat: 'tiada', batal: false });
  S.anggaran = new Map();
  for (const k of ['diag', 'mod', 'proses', 'hasil']) { el[k].hidden = true; el[k].replaceChildren(); }
}

// ---------- 2. Diagnosis ----------
async function mulaDiagnosis(fail, kataLaluan) {
  const sesi = ++S.sesi;
  if (!kataLaluan) { await tutupDocPj(); setSemula(); }
  S.fail = fail;
  el.diag.hidden = false;
  el.zon.classList.add('up-zon--kecil');
  const status = h('p', { class: 'up-memuat' }, h('span', { class: 'up-pusing', 'aria-hidden': 'true' }), 'Membaca fail…');
  el.diag.replaceChildren(jalurFail(), status);
  el.mod.hidden = true; el.hasil.hidden = true; el.proses.hidden = true;

  try {
    if (!S.bytes) S.bytes = new Uint8Array(await fail.arrayBuffer());
    S.bait = semakBait(S.bytes);
    if (!S.bait.adaHeader) {
      S.diag = susunDiagnosis({ bait: S.bait });
      return paparDiagnosis();
    }
    status.lastChild.textContent = 'Memuatkan alat pemeriksa…';
    const lib = await muatLib();
    if (sesi !== S.sesi) return;

    if (!S.struktur) {
      status.lastChild.textContent = 'Memeriksa struktur & fon…';
      await rehat();
      S.struktur = await lib.analisisStruktur(S.bytes);
      if (sesi !== S.sesi) return;
    }

    status.lastChild.textContent = kataLaluan ? 'Membuka dengan kata laluan…' : 'Cuba buka fail seperti apl PDF biasa…';
    await tutupDocPj();
    const pj = await lib.bukaPdfjs(S.bytes, kataLaluan);
    if (sesi !== S.sesi) { pj.doc?.destroy(); return; }
    S.pj = { status: pj.status };
    if (pj.doc) {
      S.docPj = pj.doc;
      S.pj.bilHalaman = pj.doc.numPages;
      status.lastChild.textContent = 'Memeriksa setiap halaman…';
      S.pj.halamanGagal = await lib.semakHalaman(pj.doc, (i, n) => { status.lastChild.textContent = `Memeriksa halaman ${i} dari ${n}…`; });
      if (sesi !== S.sesi) return;
    }
    S.diag = susunDiagnosis({ bait: S.bait, struktur: S.struktur, pdfjs: S.pj });
    paparDiagnosis(kataLaluan);
  } catch (e) {
    if (sesi !== S.sesi) return;
    el.diag.replaceChildren(jalurFail(), h('p', { class: 'up-ralat' },
      `Pemeriksaan gagal: ${e?.message || e}. Fail ini mungkin rosak teruk — cuba fail asal lain jika ada. ` +
      'Jika fail sangat besar, cuba tutup tab/apl lain dan cuba semula.'));
  }
}

function jalurFail() {
  const f = S.fail;
  const bil = S.diag?.bilHalaman;
  return h('div', { class: 'up-jalur' },
    h('span', { class: 'up-jalur__ikon', 'aria-hidden': 'true' }, '📄'),
    h('div', { class: 'up-jalur__info' },
      h('strong', { title: f.name }, f.name),
      h('small', {}, [formatSaiz(f.size), bil ? `${bil} halaman` : null].filter(Boolean).join(' · '))),
    h('button', { type: 'button', class: 'kp-btn up-btn--kedua up-btn--kecil', disabled: S.sedangProses, onclick: () => el.zon.pilih() }, 'Tukar fail'));
}

const IKON_TAHAP = { teruk: '🔴', amaran: '🟠', info: 'ℹ️' };

function paparDiagnosis(kataLaluanDicuba) {
  const d = S.diag;
  const isu = d.isu;
  const ringkasan = d.bukanPdf || d.rosakTeruk
    ? h('p', { class: 'up-ringkas up-ringkas--teruk' }, '❌ Fail ini tidak dapat dibaiki di sini.')
    : d.perluKataLaluan
      ? h('p', { class: 'up-ringkas up-ringkas--teruk' }, '🔒 Fail ini memerlukan kata laluan.')
      : isu.some((i) => i.tahap !== 'info')
        ? h('p', { class: 'up-ringkas up-ringkas--amaran' }, `🩺 ${isu.filter((i) => i.tahap !== 'info').length} masalah dikesan`)
        : h('p', { class: 'up-ringkas up-ringkas--ok' }, '✅ Tiada kerosakan jelas dikesan');

  const senarai = isu.length
    ? h('ul', { class: 'up-isu' }, isu.map((i) => h('li', { class: `up-isu__item up-isu__item--${i.tahap}` },
      h('span', { class: 'up-isu__ikon', 'aria-hidden': 'true' }, IKON_TAHAP[i.tahap]),
      h('div', {}, h('strong', {}, i.tajuk), h('p', {}, i.penerangan)))))
    : h('p', { class: 'up-info' },
      'Fail ini nampak sihat dari segi struktur dan fon. Jika ia masih tak boleh dibuka pada peranti tertentu, ' +
      'mod Ratakan biasanya menyelesaikannya.');

  const anak = [h('h2', { class: 'up-tajuk' }, '1. Hasil pemeriksaan'), jalurFail(), ringkasan, senarai];

  if (d.perluKataLaluan) anak.push(borangKataLaluan(kataLaluanDicuba));

  if (S.docPj && !d.perluKataLaluan) {
    const bekas = h('div', { class: 'up-pratonton' }, h('span', { class: 'up-info' }, 'Memaparkan halaman 1…'));
    anak.push(h('details', { class: 'up-pratonton-wrap' }, h('summary', {}, 'Lihat pratonton halaman 1'), bekas));
    renderPratonton(bekas);
  }
  el.diag.replaceChildren(...anak);
  paparPilihanMod();
}

async function renderPratonton(bekas) {
  try {
    const lib = await muatLib();
    const kanvas = h('canvas', { class: 'up-pratonton__kanvas' });
    await lib.renderHalaman(S.docPj, 1, { kanvas, lebarMaks: 360 * Math.min(globalThis.devicePixelRatio || 1, 2) });
    bekas.replaceChildren(kanvas);
  } catch {
    bekas.replaceChildren(h('span', { class: 'up-info' }, 'Halaman 1 tidak dapat dipaparkan.'));
  }
}

function borangKataLaluan(dicuba) {
  const input = h('input', { type: 'password', class: 'up-input', autocomplete: 'off', placeholder: 'Kata laluan fail', 'aria-label': 'Kata laluan fail' });
  const borang = h('form', { class: 'up-kata-laluan', onsubmit: (e) => {
    e.preventDefault();
    if (!input.value) { input.focus(); return; }
    mulaDiagnosis(S.fail, input.value);
  } },
  h('label', {}, h('strong', {}, 'Masukkan kata laluan untuk buka fail ini')),
  h('div', { class: 'up-baris' }, input, h('button', { type: 'submit', class: 'kp-btn' }, 'Buka')),
  h('small', { class: 'up-info' }, dicuba
    ? 'Kata laluan tidak disimpan dan hanya digunakan dalam peranti ini.'
    : 'Tiada kata laluan? App ini tidak dapat memproses fail jenis ini buat masa ini — minta pengirim hantar versi tanpa kata laluan. ' +
      'Kata laluan tidak disimpan dan hanya digunakan dalam peranti ini.'));
  setTimeout(() => input.focus(), 50);
  return borang;
}

// ---------- 3. Pilihan mod ----------
function paparPilihanMod() {
  const d = S.diag;
  if (!d.modDibenar.ringan && !d.modDibenar.ratakan) {
    el.mod.hidden = !d.sebabCadangan;
    el.mod.replaceChildren(h('h2', { class: 'up-tajuk' }, '2. Cadangan'), h('p', { class: 'up-ralat' }, d.sebabCadangan));
    return;
  }
  S.mod = d.cadangan || (d.modDibenar.ratakan ? MOD.RATAKAN : MOD.RINGAN);
  if (d.cadangMampat && S.mampat === 'tiada') S.mampat = 'sederhana';

  const pilihan = (mod, tajuk, ket, dibenar, sebabTak) => {
    const radio = h('input', { type: 'radio', name: 'up-mod', value: mod, checked: S.mod === mod, disabled: !dibenar,
      onchange: () => { S.mod = mod; kemasMod(); } });
    return h('label', { class: `up-mod${dibenar ? '' : ' up-mod--mati'}`, 'data-mod': mod },
      radio,
      h('span', { class: 'up-mod__isi' },
        h('span', { class: 'up-mod__tajuk' }, tajuk, d.cadangan === mod ? h('span', { class: 'up-lencana' }, 'Disyorkan') : null),
        h('span', { class: 'up-mod__ket' }, dibenar ? ket : sebabTak)));
  };

  const tetapanRata = h('div', { class: 'up-tetapan', 'data-untuk': MOD.RATAKAN },
    h('div', { class: 'up-amaran', role: 'note' },
      h('strong', {}, '⚠️ Sebelum anda teruskan: '),
      'Mod ini jadikan PDF serasi di hampir semua peranti, tapi teks tak boleh disalin/cari lagi, dan saiz fail jadi lebih besar. ',
      'Simpan fail asal anda.'),
    h('label', { class: 'up-semak' },
      h('input', { type: 'checkbox', checked: S.mampat !== 'tiada', onchange: (e) => {
        S.mampat = e.target.checked ? (pilihMampat.value || 'sederhana') : 'tiada';
        pilihMampat.disabled = !e.target.checked; kemasAnggaran();
      } }),
      h('span', {}, h('strong', {}, 'Mampat hasil'), ' — kecilkan saiz untuk WhatsApp/emel (gambar sedikit kurang tajam)')),
    h('div', { class: 'up-baris up-baris--inden' },
      h('label', { for: 'up-tahap' }, 'Tahap:'),
      pilihMampat),
    h('p', { class: 'up-anggaran', id: 'up-anggaran' }));

  const tetapanRingan = h('div', { class: 'up-tetapan', 'data-untuk': MOD.RINGAN },
    h('p', { class: 'up-info' }, 'Fail ditulis semula dengan struktur yang bersih dan standard. Teks kekal boleh dipilih, disalin dan dicari. ' +
      'Saiz fail biasanya hampir sama.'));

  el.mod.replaceChildren(
    h('h2', { class: 'up-tajuk' }, '2. Pilih cara baiki'),
    h('p', { class: 'up-sebab' }, '💡 ', d.sebabCadangan),
    h('div', { class: 'up-mod-senarai', role: 'radiogroup', 'aria-label': 'Mod baiki' },
      pilihan(MOD.RINGAN, 'Baiki Ringan', 'Betulkan struktur fail. Teks kekal boleh disalin & dicari. Sesuai untuk fail yang rosak sedikit.',
        d.modDibenar.ringan, d.perluKataLaluan || S.struktur?.disulitkan
          ? 'Tidak tersedia — fail disulitkan; mod ini tak dapat membuka kuncinya.'
          : 'Tidak tersedia — struktur fail tidak dapat dibaca.'),
      pilihan(MOD.RATAKAN, 'Ratakan (paling serasi)', 'Tukar setiap halaman jadi gambar dalam PDF baharu. Paling kuat — boleh dibuka di hampir semua peranti.',
        d.modDibenar.ratakan, 'Tidak tersedia — halaman fail tidak dapat dipaparkan.')),
    tetapanRingan, tetapanRata,
    h('div', { class: 'up-tindakan' },
      h('button', { type: 'button', class: 'kp-btn up-btn--besar', id: 'up-mula', onclick: mulaProses }, 'Mula baiki')));
  el.mod.hidden = false;
  kemasMod();
}

const pilihMampat = h('select', { id: 'up-tahap', class: 'up-input up-input--kecil', onchange: () => { S.mampat = pilihMampat.value; kemasAnggaran(); } },
  h('option', { value: 'sederhana' }, 'Sederhana (disyorkan)'),
  h('option', { value: 'maksimum' }, 'Maksimum (paling kecil)'));

function kemasMod() {
  for (const t of el.mod.querySelectorAll('.up-tetapan')) t.hidden = t.dataset.untuk !== S.mod;
  for (const m of el.mod.querySelectorAll('.up-mod')) m.classList.toggle('up-mod--pilih', m.dataset.mod === S.mod);
  pilihMampat.value = S.mampat === 'tiada' ? 'sederhana' : S.mampat;
  pilihMampat.disabled = S.mampat === 'tiada';
  const btn = el.mod.querySelector('#up-mula');
  if (btn) btn.textContent = S.mod === MOD.RATAKAN ? 'Mula ratakan' : 'Mula baiki';
  if (S.mod === MOD.RATAKAN) kemasAnggaran();
}

let tokenAnggaran = 0;
async function kemasAnggaran() {
  const p = el.mod.querySelector('#up-anggaran');
  if (!p || !S.docPj) return;
  const kunci = S.mampat;
  const t = ++tokenAnggaran;
  const tulis = (bait) => {
    const ubah = peratusUbah(S.fail.size, bait);
    p.replaceChildren(...[
      '📦 Anggaran saiz hasil: ', h('strong', {}, `± ${formatSaiz(bait)}`),
      ` (asal ${formatSaiz(S.fail.size)}, ${ubah >= 0 ? '+' : ''}${ubah}%)`,
      bait > 16 * 1024 * 1024 && kunci !== 'maksimum' ? h('small', { class: 'up-info' }, ' — mungkin terlalu besar untuk WhatsApp; cuba mampat maksimum.') : null
    ].filter(Boolean));
  };
  if (S.anggaran.has(kunci)) return tulis(S.anggaran.get(kunci));
  p.textContent = 'Mengira anggaran saiz…';
  try {
    const lib = await muatLib();
    const tet = tetapanRatakan(kunci);
    const saiz = [];
    for (const no of halamanContoh(S.docPj.numPages)) {
      try { saiz.push(await lib.saizJpegHalaman(S.docPj, no, tet)); } catch { /* abaikan */ }
      if (t !== tokenAnggaran) return;
    }
    if (!saiz.length) { p.textContent = 'Anggaran saiz tidak tersedia.'; return; }
    const anggar = anggarSaizRatakan(saiz, S.docPj.numPages);
    S.anggaran.set(kunci, anggar);
    if (t === tokenAnggaran) tulis(anggar);
  } catch {
    if (t === tokenAnggaran) p.textContent = 'Anggaran saiz tidak tersedia.';
  }
}

// ---------- 4. Proses ----------
async function mulaProses() {
  if (S.sedangProses) return;
  const mod = S.mod;
  S.sedangProses = true; S.batal = false;
  tokenAnggaran++;
  for (const b of el.mod.querySelectorAll('button, input, select')) b.disabled = true;
  el.hasil.hidden = true;
  const bar = h('progress', { class: 'up-kemajuan', max: 100, value: 0 });
  const teks = h('p', { class: 'up-kemajuan__teks' }, 'Bermula…');
  const btnBatal = h('button', { type: 'button', class: 'kp-btn up-btn--kedua up-btn--kecil', onclick: () => {
    S.batal = true; btnBatal.disabled = true; teks.textContent = 'Membatalkan…';
  } }, 'Batal');
  const n = S.docPj?.numPages || S.diag.bilHalaman || 0;
  el.proses.replaceChildren(h('h2', { class: 'up-tajuk' }, '3. Sedang dibaiki'), bar, teks,
    mod === MOD.RATAKAN && n > 40 ? h('p', { class: 'up-info' }, `Fail ${n} halaman mungkin mengambil masa beberapa minit di telefon. Biarkan skrin terbuka.`) : null,
    mod === MOD.RATAKAN ? h('div', {}, btnBatal) : null);
  el.proses.hidden = false;
  el.proses.scrollIntoView({ behavior: 'smooth', block: 'center' });

  const mula = performance.now();
  try {
    const lib = await muatLib();
    let hasil, tetapan = null, halamanGagal = [];
    if (mod === MOD.RINGAN) {
      bar.removeAttribute('value');
      hasil = (await lib.baikiRingan(S.bytes, { onKemajuan: (t) => { teks.textContent = t; } })).bytes;
    } else {
      tetapan = tetapanRatakan(S.mampat);
      const r = await lib.ratakan(S.docPj, tetapan, {
        tajuk: S.fail.name.replace(/\.pdf$/i, ''),
        isBatal: () => S.batal,
        onKemajuan: (i, jumlah, fasa) => {
          bar.value = Math.round(((fasa === 'simpan' ? jumlah : i - 1) / jumlah) * 100);
          teks.textContent = fasa === 'simpan' ? 'Menyimpan fail baharu…' : `Memproses halaman ${i} dari ${jumlah}…`;
        }
      });
      hasil = r.bytes; halamanGagal = r.halamanGagal;
    }
    bar.value = 100;
    teks.textContent = 'Menyemak hasil…';
    const semak = await lib.bukaPdfjs(hasil);
    const bilHasil = semak.doc?.numPages ?? 0;
    semak.doc?.destroy();
    paparHasil({ bytes: hasil, mod, tetapan, halamanGagal, sahHasil: semak.status === 'ok', bilHasil, masa: performance.now() - mula });
    el.proses.hidden = true;
  } catch (e) {
    const dibatal = e?.name === 'DibatalkanError';
    el.proses.replaceChildren(h('h2', { class: 'up-tajuk' }, dibatal ? 'Dibatalkan' : 'Tidak berjaya'),
      h('p', { class: dibatal ? 'up-info' : 'up-ralat' }, dibatal ? 'Proses dibatalkan. Tiada fail dihasilkan.' : (e?.message || String(e))),
      !dibatal ? h('p', { class: 'up-info' }, mod === MOD.RINGAN && S.diag.modDibenar.ratakan
        ? 'Cadangan: pilih mod Ratakan dan cuba sekali lagi.'
        : 'Jika peranti kehabisan memori, tutup apl/tab lain atau pilih "Mampat maksimum". Jika masih gagal, fail ini mungkin rosak teruk — cuba fail asal lain jika ada.') : null);
  } finally {
    S.sedangProses = false;
    for (const b of el.mod.querySelectorAll('button, input, select')) b.disabled = false;
    // Pulihkan keadaan dibenarkan/tidak.
    for (const r of el.mod.querySelectorAll('input[name="up-mod"]')) r.disabled = !S.diag.modDibenar[r.value];
    kemasMod();
  }
}

// ---------- 5. Hasil ----------
async function paparHasil({ bytes, mod, tetapan, halamanGagal, sahHasil, bilHasil, masa }) {
  if (S.urlHasil) URL.revokeObjectURL(S.urlHasil);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  S.urlHasil = URL.createObjectURL(blob);
  const nama = namaFailHasil(S.fail.name, mod === MOD.RATAKAN ? 'rata' : 'dibaiki');
  const asal = S.fail.size, baharu = bytes.length;
  const ubah = peratusUbah(asal, baharu);
  const maks = Math.max(asal, baharu, 1);

  const kongsi = typeof navigator.canShare === 'function' && (() => {
    try { return navigator.canShare({ files: [new File([blob], nama, { type: 'application/pdf' })] }); } catch { return false; }
  })();

  const nota = [];
  if (!sahHasil) nota.push(h('p', { class: 'up-ralat' }, 'Amaran: fail hasil sendiri tidak dapat dibuka semasa semakan. ' +
    (mod === MOD.RINGAN ? 'Cuba mod Ratakan.' : 'Fail asal mungkin rosak teruk — cuba fail asal lain jika ada.')));
  if (halamanGagal.length) nota.push(h('p', { class: 'up-ralat' }, `${halamanGagal.length} halaman (${halamanGagal.slice(0, 10).join(', ')}${halamanGagal.length > 10 ? '…' : ''}) tidak dapat dipaparkan dan dibiarkan kosong.`));
  if (mod === MOD.RATAKAN && baharu > 16 * 1024 * 1024) nota.push(h('p', { class: 'up-info' }, 'Fail masih besar untuk WhatsApp (had dokumen biasa ~16 MB pada sesetengah telefon lama). Cuba "Mampat maksimum".'));
  if (mod === MOD.RINGAN) nota.push(h('p', { class: 'up-info' }, 'Jika fail ini masih tak boleh dibuka di peranti penerima, ulang dengan mod Ratakan.'));

  el.hasil.replaceChildren(
    h('h2', { class: 'up-tajuk' }, sahHasil ? '✅ Siap!' : '⚠️ Siap dengan amaran'),
    h('p', { class: 'up-info' }, `${mod === MOD.RATAKAN ? `Ratakan · ${tetapan.label}` : 'Baiki Ringan'} · ${bilHasil || '?'} halaman · ${(masa / 1000).toFixed(1)} saat`),
    h('div', { class: 'up-banding' },
      barSaiz('Saiz asal', asal, maks, false),
      barSaiz('Saiz baharu', baharu, maks, true),
      h('p', { class: `up-banding__ubah ${ubah <= 0 ? 'up-banding__ubah--kecil' : 'up-banding__ubah--besar'}` },
        ubah === 0 ? 'Saiz hampir sama' : ubah < 0 ? `${Math.abs(ubah)}% lebih kecil` : `${ubah}% lebih besar`)),
    ...nota,
    h('div', { class: 'up-tindakan' },
      h('a', { class: 'kp-btn up-btn--besar', href: S.urlHasil, download: nama }, '⬇️ Muat turun'),
      kongsi ? h('button', { type: 'button', class: 'kp-btn up-btn--kedua', onclick: async () => {
        try { await navigator.share({ files: [new File([blob], nama, { type: 'application/pdf' })], title: nama }); } catch { /* dibatal */ }
      } }, '📤 Kongsi') : null,
      h('a', { class: 'kp-btn up-btn--kedua', href: S.urlHasil, target: '_blank', rel: 'noopener' }, '👁️ Buka'),
      h('button', { type: 'button', class: 'kp-btn up-btn--kedua', onclick: () => { el.zon.pilih(); } }, 'Baiki fail lain')),
    h('p', { class: 'up-info up-nama-hasil' }, `Nama fail: ${nama}`));
  el.hasil.hidden = false;
  el.hasil.scrollIntoView({ behavior: 'smooth', block: 'start' });

  try {
    await save(STORE, {
      jenis: 'sejarah', namaFail: S.fail.name, namaHasil: nama, mod, mampat: mod === MOD.RATAKAN ? S.mampat : null,
      saizAsal: asal, saizHasil: baharu, bilHalaman: bilHasil, isu: S.diag.isu.map((i) => i.kod), tarikh: new Date().toISOString()
    });
    await hadSejarah();
    paparSejarah();
  } catch { /* sejarah pilihan sahaja */ }
}

function barSaiz(label, bait, maks, baharu) {
  return h('div', { class: 'up-bar' },
    h('span', { class: 'up-bar__label' }, label),
    h('span', { class: 'up-bar__trek' }, h('span', { class: `up-bar__isi${baharu ? ' up-bar__isi--baharu' : ''}`, style: `width:${Math.max(2, (bait / maks) * 100)}%` })),
    h('strong', { class: 'up-bar__nilai' }, formatSaiz(bait)));
}

// ---------- Sejarah ----------
async function senaraiSejarah() {
  const semua = (await getAll(STORE)).filter((r) => r.jenis === 'sejarah');
  return semua.sort((a, b) => String(b.tarikh).localeCompare(String(a.tarikh)));
}

async function hadSejarah() {
  const s = await senaraiSejarah();
  for (const r of s.slice(MAKS_SEJARAH)) await remove(STORE, r.id);
}

async function paparSejarah() {
  let s = [];
  try { s = await senaraiSejarah(); } catch { /* IndexedDB tiada */ }
  if (!s.length) { el.sejarah.replaceChildren(); return; }
  const fmtTarikh = (t) => { try { return new Date(t).toLocaleString('ms-MY', { dateStyle: 'medium', timeStyle: 'short' }); } catch { return t; } };
  el.sejarah.replaceChildren(h('details', {},
    h('summary', {}, `Sejarah fail dibaiki (${s.length})`),
    h('p', { class: 'up-info' }, 'Hanya maklumat ringkas disimpan dalam peranti ini — bukan kandungan fail.'),
    h('ul', { class: 'up-sejarah__senarai' }, s.map((r) => h('li', {},
      h('span', { class: 'up-sejarah__mod' }, r.mod === MOD.RATAKAN ? 'Ratakan' : 'Ringan'),
      h('span', { class: 'up-sejarah__nama', title: r.namaFail }, r.namaFail),
      h('small', {}, `${fmtTarikh(r.tarikh)} · ${formatSaiz(r.saizAsal)} → ${formatSaiz(r.saizHasil)}${r.bilHalaman ? ` · ${r.bilHalaman} hlm` : ''}`)))),
    h('button', { type: 'button', class: 'up-pautan', onclick: async () => {
      if (!confirm('Padam semua sejarah Ubat PDF?')) return;
      for (const r of s) await remove(STORE, r.id);
      paparSejarah();
    } }, 'Padam sejarah')));
}

bina();
