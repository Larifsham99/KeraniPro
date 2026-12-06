/**
 * KeraniPro — Surat Rasmi (tools/surat-rasmi/app.js)
 * Aliran: pilih templat → isi borang → pratonton → jana PDF / simpan draf → senarai surat tersimpan.
 * Storan: shared/storage.js (store 'surat-rasmi' untuk surat, 'tetapan' untuk pembilang rujukan).
 * Kepala surat: shared/letterhead.js.
 */
import { get, getAll, save, remove } from '../../shared/storage.js';
import { getLetterhead, saveLetterhead, setImage, removeImage, fileToBase64 } from '../../shared/letterhead.js';
import { TEMPLATES, getTemplate } from './templates/index.js';
import { BAHASA_LABEL } from './lib/compose.js';
import { todayISO, tahunDari, esc, safeFilename, formatTarikh } from './lib/format.js';
import { defaultsFor, swapLangDefaults, renderFields, readForm, applyVisibility, missingRequired, repeatRowHtml } from './lib/form.js';
import { renderHtml } from './lib/render-html.js';
import { janaPdfSurat, loadPdfMake, FONTS } from './lib/render-pdf.js';
import { intipRujukan, ambilRujukan, bersihKod } from './lib/rujukan.js';
import { getSusunAtur, lhUntukSurat, sediakanImej, halaman2, SUSUN_LALAI, HAD, PILIHAN_HALAMAN2 } from './lib/susun-atur.js';
import kosong from './templates/kosong.js';

const STORE = 'surat-rasmi';
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const state = {
  lh: null,
  tpl: null,
  lang: 'ms',
  data: {},
  record: null,     // rekod tersimpan (jika edit)
  fields: [],
  dirty: false
};

/* ================================================================ util UI */

function toast(msg, kind = 'info') {
  const el = $('#sr-toast');
  el.textContent = msg;
  el.dataset.kind = kind;
  el.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { el.hidden = true; }, 3200);
}

function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

function showView(name) {
  for (const v of $$('.sr-view')) v.hidden = v.dataset.view !== name;
  for (const a of $$('.sr-tabs a')) a.setAttribute('aria-current', a.dataset.tab === name || (name === 'editor' && a.dataset.tab === 'pilih') ? 'page' : 'false');
  window.scrollTo(0, 0);
}

/* ================================================================ medan kongsi */

/** Medan yang sama untuk semua templat: bahasa, tarikh, rujukan, penandatangan. */
function commonFields(tpl, lh, kodLalai) {
  const meta = [];
  if (tpl.bahasa.length > 1) {
    meta.push({ section: 'Butiran surat', name: 'bahasa', label: 'Bahasa surat', type: 'select', default: tpl.bahasa[0],
      options: tpl.bahasa.map((l) => [l, BAHASA_LABEL[l]]) });
  }
  meta.push(
    { section: 'Butiran surat', name: 'tarikh', label: 'Tarikh surat', type: 'date', default: todayISO(), required: true },
    { section: 'Butiran surat', name: 'kodRujukan', label: 'Kod rujukan', type: 'text', default: kodLalai || tpl.kod,
      help: 'Format rujukan: KOD/TAHUN/NOMBOR. Nombor bertambah automatik untuk setiap kod.' },
    { section: 'Butiran surat', name: 'rujukanManual', label: 'Rujukan kami (pilihan — tulis sendiri)', type: 'text',
      placeholder: 'Kosongkan untuk nombor automatik' }
  );
  if (tpl.rujukanTuan) {
    meta.push({ section: 'Butiran surat', name: 'rujukanTuan', label: 'Rujukan tuan (pilihan)', type: 'text' });
  }
  const sec = tpl.ttdLabel || 'Penandatangan';
  const ttd = [
    { section: sec, name: 'ttdNama', label: 'Nama', type: 'text', default: lh.namaPenandatangan || '' },
    { section: sec, name: 'ttdJawatan', label: 'Jawatan', type: 'textarea', rows: 2, default: lh.jawatanPenandatangan || '',
      help: 'Boleh lebih dari satu baris.' },
    { section: sec, name: 'ttdSertaOrganisasi', label: 'Cetak nama organisasi di bawah jawatan', type: 'checkbox', default: true }
  ];
  // Papar/sorok imej untuk surat ini. Lalai ikut tetapan "Papar secara lalai" di tab Kepala Surat.
  const s = getSusunAtur(lh);
  const tiada = (n) => `Tiada ${n} disimpan — muat naik di tab Kepala Surat.`;
  const SEK = 'Imej & muka surat';
  const h2 = PILIHAN_HALAMAN2.find(([v]) => v === halaman2(lh).letterhead)?.[1] || '';
  const imej = [
    { section: SEK, name: 'sertaGambarKepala', label: 'Papar gambar kepala surat', type: 'checkbox', default: s.kepala.papar,
      help: lh.gambarKepala ? '' : tiada('gambar kepala surat') },
    { section: SEK, name: 'sertaLogo', label: 'Papar logo', type: 'checkbox', default: s.logo.papar,
      help: lh.logo ? '' : tiada('logo') },
    { section: SEK, name: 'sertaTandatangan', label: 'Papar tandatangan', type: 'checkbox', default: s.tandatangan.papar,
      help: lh.tandatangan ? '' : tiada('imej tandatangan') },
    { section: SEK, name: 'sertaCop', label: 'Papar cop', type: 'checkbox', default: s.cop.papar,
      help: lh.cop ? 'Kedudukan & saiz imej boleh dilaras di tab Kepala Surat.' : tiada('imej cop') },
    { section: SEK, name: 'letterheadHalaman2', label: 'Letterhead halaman 2 dan seterusnya', type: 'select', default: '',
      options: [['', `Ikut tetapan Kepala Surat (${h2})`], ...PILIHAN_HALAMAN2],
      help: 'Muka surat baharu: tulis --- pada baris sendiri dalam kotak teks perenggan. Surat panjang juga bersambung secara automatik.' }
  ];
  return { meta, ttd: [...imej, ...ttd] };
}

/* ================================================================ bina surat */

/** Tentukan rujukan untuk dipaparkan / dicetak. `commit` = ambil nombor baharu jika perlu. */
async function resolveRujukan(data, record, commit) {
  if (String(data.rujukanManual || '').trim()) return { rujukan: data.rujukanManual.trim(), auto: false };
  const kod = bersihKod(data.kodRujukan);
  const tahun = tahunDari(data.tarikh);
  const prefix = `${kod}/${tahun}/`;
  if (record?.rujukanAuto?.startsWith(prefix)) return { rujukan: record.rujukanAuto, auto: true, tetap: true };
  if (!commit) return { rujukan: await intipRujukan(kod, tahun), auto: true, tetap: false };
  return { rujukan: await ambilRujukan(kod, tahun), auto: true, tetap: true };
}

/**
 * Sediakan surat: kepala surat berkesan (ikut pilihan papar imej) + blok templat.
 * Pulangkan { blocks, lh } — hantar kedua-duanya ke renderHtml / janaPdfSurat.
 */
export async function sediaSurat(tpl, data, lang, lh, rujukan) {
  const lhS = lhUntukSurat(lh, data);
  await sediakanImej(lhS);
  const ctx = { lang, lh: lhS, data, rujukan, tarikh: data.tarikh || todayISO() };
  return { blocks: tpl.build(ctx), lh: lhS };
}

function namaFail(tpl, data, rujukan) {
  const ringkas = tpl.tajukRingkas?.(data) || tpl.nama;
  return `${safeFilename(rujukan || tpl.kod)}_${safeFilename(ringkas)}.pdf`;
}

/* ================================================================ paparan: pilih templat */

function renderPilih() {
  $('#sr-template-grid').innerHTML = TEMPLATES.map((t) => `
    <li><a class="kp-card sr-tpl-card" href="#/baru/${t.id}">
      <span class="kp-card__icon" aria-hidden="true">${t.ikon}</span>
      <span class="kp-card__name">${esc(t.nama)}</span>
      <span class="kp-card__desc">${esc(t.keterangan)}</span>
      ${t.bahasa.includes('en') ? '<span class="sr-chip">BM · EN</span>' : ''}
    </a></li>`).join('');
  showView('pilih');
}

/* ================================================================ paparan: editor */

async function openEditor({ tplId, recordId }) {
  state.lh = await getLetterhead();
  let record = null;
  if (recordId) {
    record = await get(STORE, recordId);
    if (!record) { toast('Surat tidak dijumpai.', 'error'); location.hash = '#/tersimpan'; return; }
    tplId = record.templat;
  }
  const tpl = getTemplate(tplId);
  if (!tpl) { toast('Templat tidak dijumpai.', 'error'); location.hash = '#/'; return; }

  const kodRec = await get('tetapan', `surat-rasmi:kod:${tpl.id}`);
  const { meta, ttd } = commonFields(tpl, state.lh, kodRec?.kod);
  state.tpl = tpl;
  state.record = record;
  state.fields = [...meta, ...tpl.fields, ...ttd];
  state.lang = record?.bahasa || tpl.bahasa[0];
  state.data = record ? { ...defaultsFor(state.fields, state.lang), ...record.data } : defaultsFor(state.fields, state.lang);
  if (state.data.bahasa === undefined || !tpl.bahasa.includes(state.data.bahasa)) state.data.bahasa = state.lang;
  state.dirty = false;

  $('#sr-editor-title').textContent = `${tpl.ikon} ${tpl.nama}`;
  $('#sr-editor-sub').textContent = record ? `Mengedit surat tersimpan · ${record.rujukan || ''}` : 'Surat baharu';
  $('#sr-lh-warning').hidden = Boolean(state.lh.namaSyarikat || state.lh.logo || state.lh.gambarKepala);
  const form = $('#sr-form');
  form.innerHTML = renderFields(state.fields, state.data, state.lang);
  setPane(location.hash.includes('lihat') ? 'preview' : 'form');
  showView('editor');
  await refreshPreview();
}

function onFormChange(e) {
  const form = $('#sr-form');
  const newData = readForm(form, state.fields);
  if (newData.bahasa && newData.bahasa !== state.lang) {
    const from = state.lang; const to = newData.bahasa;
    swapLangDefaults(state.fields, newData, from, to);
    state.lang = to; state.data = newData;
    form.innerHTML = renderFields(state.fields, state.data, state.lang);
  } else {
    state.data = newData;
    applyVisibility(form, state.fields, state.data, state.lang);
  }
  state.dirty = true;
  if (e?.type === 'change') refreshPreview(); else refreshPreviewSoon();
}

async function refreshPreview() {
  if (!state.tpl) return;
  const { rujukan, auto, tetap } = await resolveRujukan(state.data, state.record, false);
  const surat = await sediaSurat(state.tpl, state.data, state.lang, state.lh, rujukan);
  $('#sr-page').innerHTML = renderHtml(surat.blocks, surat.lh);
  $('#sr-ruj-note').textContent = auto && !tetap
    ? `Rujukan ${rujukan} akan ditetapkan bila surat disimpan atau PDF dijana.`
    : `Rujukan: ${rujukan}`;
  fitPreview();
}
const refreshPreviewSoon = debounce(refreshPreview, 250);

/** Skala halaman A4 supaya muat skrin (terutama telefon). */
function fitPreview() {
  const wrap = $('#sr-page-wrap'); const page = $('#sr-page');
  if (!wrap || !page || wrap.offsetParent === null) return;
  const scale = Math.min(1, (wrap.clientWidth - 2) / page.offsetWidth);
  page.style.transform = `scale(${scale})`;
  wrap.style.height = `${page.offsetHeight * scale}px`;
}

function setPane(p) {
  const ed = $('#sr-editor');
  ed.dataset.pane = p;
  for (const b of $$('.sr-seg button')) b.setAttribute('aria-pressed', String(b.dataset.pane === p));
  if (p === 'preview') requestAnimationFrame(fitPreview);
}

function validate() {
  const miss = missingRequired(state.fields, state.data, state.lang);
  if (miss.length) {
    toast(`Sila lengkapkan: ${miss.slice(0, 3).join(', ')}${miss.length > 3 ? ' ...' : ''}`, 'error');
    setPane('form');
    const f = state.fields.find((x) => miss.includes(x.label));
    document.getElementById(`sr-f-${f?.name}`)?.focus();
    return false;
  }
  return true;
}

/** Simpan rekod (ambil nombor rujukan jika belum). */
async function simpan({ status } = {}) {
  state.data = readForm($('#sr-form'), state.fields);
  const r = await resolveRujukan(state.data, state.record, true);
  const rec = {
    ...(state.record || {}),
    templat: state.tpl.id,
    bahasa: state.lang,
    data: state.data,
    rujukan: r.rujukan,
    rujukanAuto: r.auto ? r.rujukan : (state.record?.rujukanAuto || null),
    tajuk: state.tpl.tajukRingkas?.(state.data) || state.tpl.nama,
    status: status || state.record?.status || 'draf'
  };
  const saved = await save(STORE, rec);
  await save('tetapan', { id: `surat-rasmi:kod:${state.tpl.id}`, kod: bersihKod(state.data.kodRujukan) });
  state.record = saved;
  state.dirty = false;
  if (!location.hash.startsWith(`#/edit/${encodeURIComponent(saved.id)}`)) {
    history.replaceState(null, '', `#/edit/${encodeURIComponent(saved.id)}`); // tidak mencetuskan hashchange
    lastHash = location.hash;
  }
  $('#sr-editor-sub').textContent = `Surat tersimpan · ${saved.rujukan}`;
  await refreshPreview();
  return saved;
}

async function onSimpanDraf() {
  if (!state.tpl) return;
  try {
    const rec = await simpan();
    toast(`Draf disimpan (${rec.rujukan}).`, 'ok');
  } catch (e) {
    console.error(e); toast(`Gagal menyimpan: ${e.message}`, 'error');
  }
}

async function onJanaPdf() {
  if (!state.tpl || !validate()) return;
  const btn = $('#sr-btn-pdf');
  btn.disabled = true; const label = btn.textContent; btn.textContent = 'Menjana…';
  try {
    const rec = await simpan({ status: 'dijana' });
    const surat = await sediaSurat(state.tpl, rec.data, rec.bahasa, state.lh, rec.rujukan);
    await janaPdfSurat(surat.blocks, surat.lh, { filename: namaFail(state.tpl, rec.data, rec.rujukan), title: rec.tajuk });
    await save(STORE, { ...rec, pdfDijanaPada: new Date().toISOString() }).then((x) => { state.record = x; });
    toast('PDF dijana dan surat disimpan.', 'ok');
  } catch (e) {
    console.error(e); toast(`Gagal menjana PDF: ${e.message}`, 'error');
  } finally {
    btn.disabled = false; btn.textContent = label;
  }
}

/* ================================================================ paparan: tersimpan */

async function renderTersimpan() {
  showView('tersimpan');
  const list = $('#sr-saved-list');
  let recs = [];
  try { recs = await getAll(STORE); } catch (e) { list.innerHTML = `<p class="sr-empty">Gagal membaca storan: ${esc(e.message)}</p>`; return; }
  recs.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const q = $('#sr-search').value.trim().toLowerCase();
  const shown = q ? recs.filter((r) => `${r.tajuk} ${r.rujukan} ${getTemplate(r.templat)?.nama}`.toLowerCase().includes(q)) : recs;
  $('#sr-saved-count').textContent = recs.length ? `${recs.length} surat` : '';
  if (!shown.length) {
    list.innerHTML = `<p class="sr-empty">${recs.length ? 'Tiada padanan.' : 'Belum ada surat tersimpan. Pilih templat di tab <a href="#/">Surat Baharu</a> untuk mula.'}</p>`;
    return;
  }
  list.innerHTML = shown.map((r) => {
    const t = getTemplate(r.templat);
    const tarikh = formatTarikh(String(r.updatedAt).slice(0, 10));
    return `<li class="sr-saved">
      <div class="sr-saved__icon" aria-hidden="true">${t?.ikon || '📄'}</div>
      <div class="sr-saved__body">
        <div class="sr-saved__title">${esc(r.tajuk || t?.nama || 'Surat')}</div>
        <div class="sr-saved__meta">${esc(t?.nama || r.templat)} · ${esc(r.rujukan || '')} · ${r.bahasa === 'en' ? 'EN · ' : ''}dikemas kini ${esc(tarikh)}</div>
        <span class="sr-status sr-status--${esc(r.status || 'draf')}">${r.status === 'dijana' ? 'PDF dijana' : 'Draf'}</span>
      </div>
      <div class="sr-saved__actions">
        <a class="kp-btn kp-btn--ghost" href="#/edit/${encodeURIComponent(r.id)}/lihat">Lihat</a>
        <a class="kp-btn kp-btn--ghost" href="#/edit/${encodeURIComponent(r.id)}">Edit</a>
        <button type="button" class="kp-btn kp-btn--ghost" data-pdf="${esc(r.id)}">PDF</button>
        <button type="button" class="kp-btn kp-btn--danger" data-del="${esc(r.id)}">Padam</button>
      </div>
    </li>`;
  }).join('');
}

async function janaSemula(id, btn) {
  const rec = await get(STORE, id);
  const tpl = rec && getTemplate(rec.templat);
  if (!tpl) { toast('Surat/templat tidak dijumpai.', 'error'); return; }
  btn.disabled = true;
  try {
    const lh = await getLetterhead();
    const surat = await sediaSurat(tpl, rec.data, rec.bahasa, lh, rec.rujukan);
    await janaPdfSurat(surat.blocks, surat.lh, { filename: namaFail(tpl, rec.data, rec.rujukan), title: rec.tajuk });
    await save(STORE, { ...rec, status: 'dijana', pdfDijanaPada: new Date().toISOString() });
    toast('PDF dijana.', 'ok');
  } catch (e) {
    console.error(e); toast(`Gagal menjana PDF: ${e.message}`, 'error');
  } finally { btn.disabled = false; }
}

/* ================================================================ paparan: kepala surat */

const LH_FIELDS = [
  ['namaSyarikat', 'Nama organisasi / syarikat', 'text'],
  ['noPendaftaran', 'No. pendaftaran (pilihan)', 'text'],
  ['alamat', 'Alamat', 'textarea'],
  ['telefon', 'Telefon', 'tel'],
  ['emel', 'E-mel', 'email'],
  ['laman', 'Laman web (pilihan)', 'text'],
  ['namaPenandatangan', 'Nama penandatangan lalai', 'text'],
  ['jawatanPenandatangan', 'Jawatan penandatangan lalai', 'text']
];
const IMG_LABEL = { gambarKepala: 'Gambar kepala surat', gambarSambungan: 'Letterhead halaman 2+', logo: 'Logo', tandatangan: 'Tandatangan', cop: 'Cop' };
const JAJAR = [['kiri', 'Kiri'], ['tengah', 'Tengah'], ['kanan', 'Kanan']];
const XY = [
  ['x', 'range', 'Anjak mendatar (pt) — negatif ke kiri', HAD.x],
  ['y', 'range', 'Anjak menegak (pt) — negatif ke atas', HAD.y]
];
const isBanner = (v) => v.mod !== 'halaman';
/**
 * Kawalan kedudukan/saiz/papar setiap imej. Kunci = bahagian dalam susunAtur.
 * Setiap kawalan: [nama, jenis, label, pilihan/had, bila?(nilaiBahagian) → papar kawalan ini].
 */
const KAWALAN = {
  gambarKepala: { kunci: 'kepala',
    help: 'Banner: gambar di bahagian atas surat. Letterhead A4 penuh: reka bentuk satu halaman A4 (cth. dari Canva, '
      + '2480×3508px) — teks surat ditindih di atasnya, jadi laras "Margin halaman 1" supaya teks tidak kena kepala/kaki letterhead.',
    ctrl: [
      ['mod', 'select', 'Jenis gambar', [['banner', 'Banner di bahagian atas surat'], ['halaman', 'Letterhead A4 penuh (teks ditindih)']]],
      ['papar', 'checkbox', 'Papar secara lalai dalam surat'],
      ['gantiTeks', 'checkbox', 'Sembunyikan teks kepala surat (nama, alamat, logo) bila gambar ini dipapar'],
      ['penuh', 'checkbox', 'Lebar penuh halaman (tepi ke tepi, dari bucu atas)', null, isBanner],
      ['lebar', 'range', 'Lebar (%)', HAD.lebar, isBanner],
      ['jajar', 'select', 'Jajaran', JAJAR, isBanner],
      ['x', 'range', XY[0][2], HAD.x, isBanner],
      ['y', 'range', XY[1][2], HAD.y, isBanner]] },
  logo: { kunci: 'logo', help: 'Dipapar bersama teks kepala surat (nama & alamat). Tidak dipapar jika gambar kepala surat menggantikan teks.',
    ctrl: [['papar', 'checkbox', 'Papar secara lalai dalam surat'], ['saiz', 'range', 'Saiz (pt)', HAD.saizLogo],
      ['jajar', 'select', 'Kedudukan logo', JAJAR], ...XY] },
  tandatangan: { kunci: 'tandatangan', help: 'Guna PNG berlatar telus.',
    ctrl: [['papar', 'checkbox', 'Papar secara lalai dalam surat'], ['saiz', 'range', 'Lebar maksimum (pt)', HAD.saizTtd], ...XY] },
  cop: { kunci: 'cop', help: 'Guna PNG berlatar telus. Anjak ke kiri (X negatif) untuk bertindih dengan tandatangan.',
    ctrl: [['papar', 'checkbox', 'Papar secara lalai dalam surat'], ['saiz', 'range', 'Saiz (pt)', HAD.saizCop], ...XY] }
};
const KAWALAN_MARGIN = [
  ['atas', 'range', 'Atas (mm) — halaman 1', HAD.marginAtasBawah],
  ['bawah', 'range', 'Bawah (mm) — semua halaman', HAD.marginAtasBawah],
  ['kiri', 'range', 'Kiri (mm) — semua halaman', HAD.marginSisi],
  ['kanan', 'range', 'Kanan (mm) — semua halaman', HAD.marginSisi]
];
const KAWALAN_HALAMAN2 = [
  ['letterhead', 'select', 'Letterhead pada halaman 2 dan seterusnya', PILIHAN_HALAMAN2],
  ['atas', 'range', 'Margin atas halaman 2+ (mm)', HAD.marginAtasBawah]
];

/** Bahagian tab Kepala Surat, ikut susunan paparan. `img` = medan imej (jika ada). */
const BAHAGIAN = [
  { id: 'maklumat', ikon: '🏢', tajuk: 'Maklumat organisasi', ringkas: 'Maklumat' },
  { id: 'kepala', ikon: '🖼️', tajuk: 'Letterhead halaman 1', ringkas: 'Letterhead', img: 'gambarKepala' },
  { id: 'halaman2', ikon: '📄', tajuk: 'Halaman 2 dan seterusnya', ringkas: 'Halaman 2+' },
  { id: 'margin', ikon: '📏', tajuk: 'Margin surat', ringkas: 'Margin' },
  { id: 'logo', ikon: '🔰', tajuk: 'Logo', ringkas: 'Logo', img: 'logo' },
  { id: 'tandatangan', ikon: '✍️', tajuk: 'Tandatangan', ringkas: 'Tandatangan', img: 'tandatangan' },
  { id: 'cop', ikon: '🔵', tajuk: 'Cop', ringkas: 'Cop', img: 'cop' }
];

const ks = { lh: null, susun: null, buka: new Set(['maklumat']) };

/** HTML satu kawalan susun atur (`kunci.name`). */
function ctrlHtml(kunci, v, [name, type, label, opt, bila]) {
  const id = `sr-sa-${kunci}-${name}`;
  const attr = `id="${id}" data-susun="${kunci}.${name}"`;
  const hidden = bila && !bila(v) ? ' hidden' : '';
  if (type === 'checkbox') return `<label class="sr-check"${hidden}><input type="checkbox" ${attr}${v[name] ? ' checked' : ''}><span>${esc(label)}</span></label>`;
  if (type === 'select') return `<div class="sr-field"${hidden}><label class="sr-field__label" for="${id}">${esc(label)}</label>
    <select ${attr}>${opt.map(([val, lab]) => `<option value="${val}"${v[name] === val ? ' selected' : ''}>${esc(lab)}</option>`).join('')}</select></div>`;
  return `<div class="sr-field sr-range"${hidden}><label class="sr-field__label" for="${id}">${esc(label)} <output data-out="${kunci}.${name}">${v[name]}</output></label>
    <input type="range" ${attr} min="${opt[0]}" max="${opt[1]}" step="1" value="${v[name]}"></div>`;
}

/** Slot imej: pratonton kecil + butang muat naik/tukar/buang. */
function slotImejHtml(f, lh, help) {
  const ada = Boolean(lh[f]);
  return `<div class="sr-img-card__head">
      <div class="sr-img-slot__preview">${ada ? `<img src="${esc(lh[f])}" alt="${IMG_LABEL[f]}">` : '<span>Tiada imej</span>'}</div>
      <div class="sr-img-card__btns">
        <label class="kp-btn kp-btn--ghost">${ada ? 'Tukar' : 'Muat naik'}<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" data-img="${f}" hidden></label>
        ${ada ? `<button type="button" class="kp-btn kp-btn--danger" data-img-remove="${f}">Buang</button>` : ''}
      </div>
      ${help ? `<small class="sr-field__help">${esc(help)}</small>` : ''}
    </div>`;
}

function kawalanImejHtml(f, lh) {
  const k = KAWALAN[f]; const v = ks.susun[k.kunci];
  const ada = Boolean(lh[f]);
  return `${slotImejHtml(f, lh, k.help)}
    <fieldset class="sr-img-card__ctrl"${ada ? '' : ' disabled'}>
      ${ada ? '' : '<small class="sr-field__help">Muat naik imej dahulu untuk melaras kedudukannya.</small>'}
      ${k.ctrl.map((c) => ctrlHtml(k.kunci, v, c)).join('')}
      <button type="button" class="kp-btn kp-btn--ghost" data-susun-reset="${k.kunci}">Set semula kedudukan</button>
    </fieldset>`;
}

function maklumatHtml(lh) {
  return `<form id="sr-lh-form" class="sr-form sr-form--lh">
    ${LH_FIELDS.map(([k, label, type]) => `
    <div class="sr-field"><label class="sr-field__label" for="sr-lh-${k}">${esc(label)}</label>
    ${type === 'textarea'
      ? `<textarea id="sr-lh-${k}" name="${k}" rows="3">${esc(lh[k])}</textarea>`
      : `<input id="sr-lh-${k}" name="${k}" type="${type}" value="${esc(lh[k])}">`}</div>`).join('')}
    <button type="submit" class="kp-btn">Simpan maklumat</button>
  </form>`;
}

function marginHtml() {
  return `<small class="sr-field__help">Jarak teks surat dari tepi kertas A4. Garis biru putus-putus dalam pratonton menunjukkan
      kawasan teks. Besarkan margin atas/bawah supaya teks tidak bertindih dengan kepala/kaki letterhead.
      Margin atas halaman 2+ dilaras di bahagian "Halaman 2 dan seterusnya".</small>
    <fieldset class="sr-img-card__ctrl">
      ${KAWALAN_MARGIN.map((c) => ctrlHtml('margin', ks.susun.margin, c)).join('')}
      <button type="button" class="kp-btn kp-btn--ghost" data-susun-reset="margin">Set semula margin</button>
    </fieldset>`;
}

function halaman2Html(lh) {
  const h = halaman2({ ...lh, susunAtur: ks.susun });
  const v = { letterhead: h.letterhead, atas: h.atas };
  const amaran = h.letterhead === 'sama' && !lh.gambarKepala ? 'Tiada gambar kepala surat untuk diulang — muat naik di bahagian "Letterhead halaman 1".'
    : h.letterhead === 'sama' && ks.susun.kepala.mod !== 'halaman' && !ks.susun.kepala.penuh
      ? 'Banner biasa hanya dicetak pada halaman 1. Untuk ulang pada halaman 2+, guna "Letterhead A4 penuh" atau "Lebar penuh halaman", atau pilih "Letterhead lain".'
      : h.letterhead === 'lain' && !lh.gambarSambungan ? 'Muat naik gambar letterhead sambungan di bawah.' : '';
  return `<small class="sr-field__help">Surat yang panjang (atau ada baris <code>---</code> dalam kotak teks) bersambung ke muka surat baharu.
      Pilih sama ada halaman itu ada letterhead, guna letterhead lain (cth. versi ringkas tanpa alamat), atau kosong.
      Boleh ditukar juga untuk setiap surat dalam borang (bahagian "Imej &amp; muka surat").</small>
    <fieldset class="sr-img-card__ctrl">
      ${ctrlHtml('halaman2', v, KAWALAN_HALAMAN2[0])}
      ${amaran ? `<p class="sr-ks-amaran">${esc(amaran)}</p>` : ''}
      ${h.letterhead === 'lain' ? `<div class="sr-img-card">${slotImejHtml('gambarSambungan', lh,
        'Gambar A4 penuh (potret) untuk halaman 2 dan seterusnya. Margin atas dikesan automatik bila dimuat naik.')}</div>` : ''}
      ${ctrlHtml('halaman2', v, KAWALAN_HALAMAN2[1])}
      <button type="button" class="kp-btn kp-btn--ghost" data-susun-reset="halaman2">Set semula halaman 2+</button>
    </fieldset>`;
}

/** Status ringkas setiap bahagian (dipapar di tajuk bahagian) — nampak tetapan semasa tanpa membuka. */
function statusBahagian(id, lh) {
  const s = ks.susun;
  const imej = (f, k) => (!lh[f] ? 'Tiada imej' : s[k].papar ? 'Dipapar' : 'Disorok (lalai)');
  switch (id) {
    case 'maklumat': return lh.namaSyarikat || 'Belum diisi';
    case 'kepala': return !lh.gambarKepala ? 'Tiada gambar — teks sahaja'
      : `${s.kepala.mod === 'halaman' ? 'A4 penuh' : 'Banner'}${s.kepala.papar ? '' : ' · disorok'}`;
    case 'halaman2': {
      const h = halaman2({ ...lh, susunAtur: s });
      return `${{ sama: 'Sama', lain: 'Letterhead lain', tiada: 'Tiada letterhead' }[h.letterhead]} · atas ${h.atas} mm`;
    }
    case 'margin': { const m = s.margin; return `${m.atas} / ${m.bawah} / ${m.kiri} / ${m.kanan} mm`; }
    case 'logo': return imej('logo', 'logo');
    case 'tandatangan': return imej('tandatangan', 'tandatangan');
    case 'cop': return imej('cop', 'cop');
    default: return '';
  }
}

function isiBahagian(id, lh) {
  if (id === 'maklumat') return maklumatHtml(lh);
  if (id === 'margin') return marginHtml();
  if (id === 'halaman2') return halaman2Html(lh);
  return kawalanImejHtml(BAHAGIAN.find((b) => b.id === id).img, lh);
}

/** Render semua bahagian (kekalkan bahagian yang sedang dibuka & fokus). */
function renderBahagian() {
  const fokus = document.activeElement?.id;
  const lh = lhSemasaKS();
  $('#sr-ks-sections').innerHTML = BAHAGIAN.map((b) => `
    <details class="sr-ks-sec" id="sr-ks-sec-${b.id}" data-bahagian="${b.id}"${ks.buka.has(b.id) ? ' open' : ''}>
      <summary><span class="sr-ks-sec__ikon" aria-hidden="true">${b.ikon}</span><span class="sr-ks-sec__tajuk">${esc(b.tajuk)}</span>
        <span class="sr-ks-sec__status" data-status="${b.id}">${esc(statusBahagian(b.id, lh))}</span></summary>
      <div class="sr-ks-sec__body">${isiBahagian(b.id, lh)}</div>
    </details>`).join('');
  $('#sr-ks-nav').innerHTML = BAHAGIAN.map((b) =>
    `<button type="button" class="sr-ks-chip" data-ke="${b.id}"><span aria-hidden="true">${b.ikon}</span> ${esc(b.ringkas)}</button>`).join('');
  if (fokus) document.getElementById(fokus)?.focus();
}

function kemasStatus() {
  const lh = lhSemasaKS();
  for (const el of $$('[data-status]')) el.textContent = statusBahagian(el.dataset.status, lh);
}

/** Buka satu bahagian dan skrol kepadanya. */
function keBahagian(id, { skrol = true } = {}) {
  const el = $(`#sr-ks-sec-${CSS.escape(id)}`);
  if (!el) return;
  ks.buka.add(id);
  el.open = true;
  el.classList.remove('sr-ks-sec--sorot'); void el.offsetWidth; el.classList.add('sr-ks-sec--sorot');
  if (skrol) {
    const navH = ($('#sr-ks-nav')?.offsetHeight || 0) + ($('.sr-tabs')?.offsetHeight || 0);
    // Telefon: pratonton melekat di atas — tolak tingginya juga.
    const pv = $('.sr-ks__preview');
    const pvH = getComputedStyle(pv).order === '-1' ? pv.offsetHeight : 0;
    window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - navH - pvH - 8, behavior: 'smooth' });
  }
  for (const c of $$('.sr-ks-chip')) c.setAttribute('aria-current', String(c.dataset.ke === id));
}

async function renderKepalaSurat(bahagian) {
  showView('kepala-surat');
  const lh = await getLetterhead();
  ks.lh = lh; ks.susun = getSusunAtur(lh);
  if (bahagian && BAHAGIAN.some((b) => b.id === bahagian)) ks.buka.add(bahagian);
  renderBahagian();
  await refreshContohKS();
  if (bahagian) keBahagian(bahagian);
}

/** Kepala surat semasa (nilai borang yang belum disimpan + susun atur semasa). */
function lhSemasaKS() {
  const lh = { ...ks.lh, susunAtur: ks.susun };
  const form = $('#sr-lh-form');
  if (form) for (const [k] of LH_FIELDS) if (form.elements[k]) lh[k] = form.elements[k].value;
  return lh;
}

/** Pratonton contoh surat (2 muka surat) dalam tab Kepala Surat. */
async function refreshContohKS(fokus) {
  if (!ks.lh) return;
  const lh = lhSemasaKS();
  const data = {
    penerimaNama: 'Nama Penerima', penerimaAlamat: 'No. 1, Jalan Contoh\n43000 Kajang, Selangor', salam: 'Tuan/Puan,',
    tajuk: 'Contoh susun atur surat', bernombor: true, pembuka: true, tarikh: todayISO(),
    isi: 'Ini ialah pratonton untuk melihat kedudukan letterhead, logo, margin, tandatangan dan cop. Klik mana-mana bahagian '
      + 'pratonton untuk terus ke tetapannya — perubahan disimpan secara automatik.\n\n'
      + 'Garis biru putus-putus menunjukkan kawasan teks (margin). Teks surat tidak akan melepasi garis ini.\n\n---\n\n'
      + 'Ini muka surat kedua. Letterhead dan margin atas halaman ini dilaras di bahagian "Halaman 2 dan seterusnya". '
      + 'Dalam surat sebenar, tulis --- pada baris sendiri untuk mula muka surat baharu.',
    ttdNama: lh.namaPenandatangan || 'Nama Penandatangan', ttdJawatan: lh.jawatanPenandatangan || 'Jawatan'
  };
  const surat = await sediaSurat(kosong, data, 'ms', lh, 'SR/' + new Date().getFullYear() + '/001');
  $('#sr-ks-page').innerHTML = renderHtml(surat.blocks, surat.lh, { panduan: true });
  const wrap = $('#sr-ks-wrap'); const page = $('#sr-ks-page');
  const scale = Math.min(1, (wrap.clientWidth - 2) / page.offsetWidth);
  page.style.transform = `scale(${scale})`;
  wrap.style.height = `${page.offsetHeight * scale}px`;
  const box = $('#sr-ks-scroll');
  if (fokus === 'bawah') box.scrollTop = box.scrollHeight;
  else if (fokus === 'atas') box.scrollTop = 0;
  else if (fokus === 'halaman2') box.scrollTop = ($('#sr-ks-page [data-halaman="2"]')?.offsetTop || 0) * scale;
}

const refreshContohKSSoon = debounce(() => refreshContohKS(), 250);

const simpanSusunSoon = debounce(async () => {
  try { ks.lh = await saveLetterhead({ susunAtur: ks.susun }); } catch (e) { toast(`Gagal menyimpan: ${e.message}`, 'error'); }
}, 400);

const simpanMaklumatSoon = debounce(async () => {
  const form = $('#sr-lh-form');
  if (!form) return;
  const fields = {};
  for (const [k] of LH_FIELDS) fields[k] = String(form.elements[k]?.value ?? '').trim();
  try { ks.lh = await saveLetterhead(fields); } catch (e) { toast(`Gagal menyimpan: ${e.message}`, 'error'); }
}, 800);

function onSusunInput(e) {
  const el = e.target.closest('[data-susun]');
  if (!el) return;
  const [kunci, name] = el.dataset.susun.split('.');
  const val = el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value;
  ks.susun = { ...ks.susun, [kunci]: { ...ks.susun[kunci], [name]: val } };
  const out = $(`[data-out="${el.dataset.susun}"]`);
  if (out) out.textContent = val;
  // Tukar jenis gambar / pilihan halaman 2 → kawalan lain dipapar/disorok.
  if (name === 'mod' || kunci === 'halaman2' && name === 'letterhead') renderBahagian();
  else kemasStatus();
  const bawah = kunci === 'tandatangan' || kunci === 'cop' || (kunci === 'margin' && name === 'bawah');
  refreshContohKS(kunci === 'halaman2' ? 'halaman2' : bawah ? 'bawah' : 'atas');
  simpanSusunSoon();
}

/** Klik pada pratonton → buka bahagian tetapan yang berkaitan. */
function onKlikPratonton(e) {
  const tindan = document.elementsFromPoint(e.clientX, e.clientY);
  const sasaran = tindan.find((el) => el.dataset?.ks);
  let id = sasaran?.dataset.ks;
  if (!id) {
    const art = e.target.closest('.sr-doc');
    if (!art) return;
    id = art.dataset.halaman === '1' ? 'margin' : 'halaman2';
  }
  keBahagian(id);
}

/** 'halaman' jika imej berbentuk halaman (potret, nisbah hampir A4), selain itu 'banner'. */
async function modDariNisbah(dataUrl) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = dataUrl; });
  const r = (img.naturalHeight || 1) / (img.naturalWidth || 1);
  return r >= 1.2 && r <= 1.7 ? 'halaman' : 'banner';
}

/**
 * Anggar margin atas/bawah (mm) bagi letterhead A4: imbas baris piksel dari atas & bawah, cari di mana
 * reka bentuk kepala/kaki berakhir (diikuti jalur kosong). Tera air di tengah halaman tidak dikira
 * kerana imbasan berhenti pada jalur kosong pertama. Tiada reka bentuk dikesan → margin lalai.
 */
async function kesanMarginLetterhead(dataUrl) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = dataUrl; });
  const W = 200; const H = Math.round(W * img.naturalHeight / img.naturalWidth);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0, W, H);
  const px = g.getImageData(0, 0, W, H).data;
  const ada = (y) => { // baris ada "dakwat" (bukan putih/hampir putih)
    let n = 0;
    for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11 < 235) n++; }
    return n / W > 0.02;
  };
  const jalur = Math.max(3, Math.round(H * 0.015)); // jalur kosong minimum (~4.5 mm)
  const imbas = (mula, arah, had) => {
    let y = mula; let ditemui = false;
    while (Math.abs(y - mula) < had && !ada(y)) y += arah;             // langkau ruang kosong di tepi
    if (Math.abs(y - mula) >= had) return 0;                            // tiada reka bentuk
    while (Math.abs(y - mula) < had) {
      let kosong = 0;
      while (kosong < jalur && Math.abs(y + arah * kosong - mula) < had && !ada(y + arah * kosong)) kosong++;
      if (kosong >= jalur) { ditemui = true; break; }
      y += arah * (kosong + 1);
    }
    return ditemui ? Math.abs(y - mula) : 0;
  };
  const mmPerPx = 297 / H;
  const kepala = imbas(0, 1, Math.round(H * 0.45)) * mmPerPx;
  const kaki = imbas(H - 1, -1, Math.round(H * 0.35)) * mmPerPx;
  const [lo, hi] = HAD.marginAtasBawah;
  const kira = (v, lalai) => (v ? Math.min(hi, Math.max(lo, Math.round(v + 8))) : lalai);
  return { atas: kira(kepala, SUSUN_LALAI.margin.atas), bawah: kira(kaki, SUSUN_LALAI.margin.bawah) };
}

/** Kecilkan imej besar sebelum simpan (PDF lebih kecil, IndexedDB lebih ringan). */
async function kecilkanImej(dataUrl, max = 900) {
  if (/^data:image\/svg/i.test(dataUrl)) return dataUrl;
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = dataUrl; });
  const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const isJpeg = /^data:image\/jpe?g/i.test(dataUrl);
  if (s === 1 && (isJpeg || /^data:image\/png/i.test(dataUrl))) return dataUrl;
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return isJpeg ? c.toDataURL('image/jpeg', 0.9) : c.toDataURL('image/png');
}

/* ================================================================ penghala */

async function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const [view, a] = h.split('/');
  if (view === 'baru' && a) return openEditor({ tplId: a });
  if (view === 'edit' && a) return openEditor({ recordId: decodeURIComponent(a) });
  state.tpl = null;
  if (view === 'tersimpan') return renderTersimpan();
  if (view === 'kepala-surat') return renderKepalaSurat(a);
  return renderPilih();
}

let lastHash = location.hash;
function guardedRoute() {
  if (state.dirty && state.tpl && !confirm('Perubahan belum disimpan. Tinggalkan halaman ini?')) {
    history.replaceState(null, '', lastHash || '#/');
    return;
  }
  state.dirty = false;
  lastHash = location.hash;
  route().catch((e) => { console.error(e); toast(e.message, 'error'); });
}

/* ================================================================ init */

function bind() {
  const form = $('#sr-form');
  form.addEventListener('input', onFormChange);
  form.addEventListener('change', onFormChange);
  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    const rm = e.target.closest('[data-remove]');
    if (!add && !rm) return;
    const name = (add || rm).dataset.add || (add || rm).dataset.remove;
    const f = state.fields.find((x) => x.name === name);
    const data = readForm(form, state.fields);
    if (add) data[name] = [...(data[name] || []), {}];
    else data[name] = data[name].filter((_, i) => i !== Number(rm.dataset.index));
    state.data = data; state.dirty = true;
    const ol = form.querySelector(`[data-repeat="${CSS.escape(name)}"]`);
    ol.innerHTML = data[name].map((r, i) => repeatRowHtml(f, r, i)).join('');
    if (add) ol.lastElementChild?.querySelector('input,textarea')?.focus();
    refreshPreview();
  });

  $('#sr-btn-draf').addEventListener('click', onSimpanDraf);
  $('#sr-btn-pdf').addEventListener('click', onJanaPdf);
  for (const b of $$('.sr-seg button')) b.addEventListener('click', () => setPane(b.dataset.pane));
  addEventListener('resize', debounce(fitPreview, 100));

  $('#sr-search').addEventListener('input', debounce(renderTersimpan, 200));
  $('#sr-saved-list').addEventListener('click', async (e) => {
    const del = e.target.closest('[data-del]');
    const pdf = e.target.closest('[data-pdf]');
    if (del) {
      if (!confirm('Padam surat ini? Tindakan ini tidak boleh dibatalkan.')) return;
      await remove(STORE, del.dataset.del);
      toast('Surat dipadam.');
      renderTersimpan();
    } else if (pdf) {
      janaSemula(pdf.dataset.pdf, pdf);
    }
  });

  const sek = $('#sr-ks-sections');
  sek.addEventListener('submit', async (e) => {
    if (e.target.id !== 'sr-lh-form') return;
    e.preventDefault();
    const fd = new FormData(e.target);
    const fields = {};
    for (const [k] of LH_FIELDS) fields[k] = String(fd.get(k) ?? '').trim();
    ks.lh = await saveLetterhead(fields);
    toast('Maklumat kepala surat disimpan.', 'ok');
  });
  sek.addEventListener('toggle', (e) => {
    const d = e.target.closest?.('details[data-bahagian]');
    if (d) d.open ? ks.buka.add(d.dataset.bahagian) : ks.buka.delete(d.dataset.bahagian);
  }, true);
  sek.addEventListener('change', async (e) => {
    const input = e.target.closest('[data-img]');
    if (!input?.files?.[0]) return;
    try {
      const f = input.dataset.img;
      const besar = f === 'gambarKepala' || f === 'gambarSambungan';
      const data = await kecilkanImej(await fileToBase64(input.files[0]), besar ? 2200 : 900);
      await setImage(f, data);
      let mesej = `${IMG_LABEL[f]} disimpan.`;
      if (f === 'gambarKepala') {
        // Kesan saiz A4 (nisbah tinggi/lebar ≈ 1.414): guna mod letterhead penuh (latar), bukan banner.
        const mod = await modDariNisbah(data);
        ks.susun = { ...ks.susun, kepala: { ...ks.susun.kepala, mod, gantiTeks: true } };
        mesej = 'Gambar kepala surat disimpan sebagai banner di bahagian atas.';
        if (mod === 'halaman') {
          // Ukur kepala & kaki reka bentuk letterhead, set margin supaya teks bermula di bawah kepala.
          const m = await kesanMarginLetterhead(data);
          ks.susun = { ...ks.susun, margin: { ...ks.susun.margin, ...m } };
          mesej = `Gambar saiz A4 dikesan — dipasang sebagai letterhead penuh di lapisan bawah. `
            + `Margin atas ${ks.susun.margin.atas} mm, bawah ${ks.susun.margin.bawah} mm dilaras automatik (boleh ubah).`;
        }
        ks.lh = await saveLetterhead({ susunAtur: ks.susun });
      } else if (f === 'gambarSambungan') {
        const m = await kesanMarginLetterhead(data);
        ks.susun = { ...ks.susun,
          halaman2: { ...ks.susun.halaman2, letterhead: 'lain', atas: m.atas },
          margin: { ...ks.susun.margin, bawah: Math.max(Number(ks.susun.margin.bawah) || 0, m.bawah) } };
        ks.lh = await saveLetterhead({ susunAtur: ks.susun });
        mesej = `Letterhead halaman 2+ disimpan. Margin atas halaman 2+ dilaras ke ${m.atas} mm (boleh ubah).`;
      }
      toast(mesej, 'ok');
      await renderKepalaSurat(f === 'gambarSambungan' ? 'halaman2' : undefined);
    } catch (err) { toast(`Gagal: ${err.message}`, 'error'); }
  });
  sek.addEventListener('click', async (e) => {
    const reset = e.target.closest('[data-susun-reset]');
    if (reset) {
      const k = reset.dataset.susunReset;
      const kekal = k === 'kepala' ? { papar: ks.susun.kepala.papar, mod: ks.susun.kepala.mod }
        : 'papar' in SUSUN_LALAI[k] ? { papar: ks.susun[k].papar } : {};
      ks.susun = { ...ks.susun, [k]: { ...SUSUN_LALAI[k], ...kekal } };
      ks.lh = await saveLetterhead({ susunAtur: ks.susun });
      renderBahagian();
      await refreshContohKS(k === 'halaman2' ? 'halaman2' : undefined);
      return;
    }
    const b = e.target.closest('[data-img-remove]');
    if (!b) return;
    if (!confirm(`Buang ${IMG_LABEL[b.dataset.imgRemove].toLowerCase()}?`)) return;
    await removeImage(b.dataset.imgRemove);
    ks.lh = await getLetterhead();
    renderBahagian();
    await refreshContohKS();
  });
  sek.addEventListener('input', (e) => {
    if (e.target.closest('[data-susun]')) return onSusunInput(e);
    if (e.target.closest('#sr-lh-form')) { kemasStatus(); refreshContohKSSoon(); simpanMaklumatSoon(); }
  });
  $('#sr-ks-nav').addEventListener('click', (e) => {
    const c = e.target.closest('[data-ke]');
    if (c) keBahagian(c.dataset.ke);
  });
  $('#sr-ks-page').addEventListener('click', onKlikPratonton);
  addEventListener('resize', debounce(() => { if (!$('[data-view="kepala-surat"]').hidden) refreshContohKS(); }, 150));

  addEventListener('beforeunload', (e) => { if (state.dirty) { e.preventDefault(); e.returnValue = ''; } });
  addEventListener('hashchange', guardedRoute);
}

bind();
route().catch((e) => { console.error(e); toast(e.message, 'error'); });
// Pramuat pdfmake di latar bila talian lapang, supaya "Jana PDF" pantas dan cache offline terisi.
setTimeout(() => {
  loadPdfMake().catch(() => {});
  for (const url of Object.values(FONTS.Arimo)) fetch(url).catch(() => {});
}, 2000);
