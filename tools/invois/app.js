/**
 * KeraniPro — tools/invois/app.js
 * Modul Invois: borang → pratonton → PDF / WhatsApp, senarai invois tersimpan, tetapan.
 *
 * Storan (melalui shared/storage.js sahaja):
 *   store `invois`   : rekod invois, id = noInvois (cth "INV-2026-0001"), jenis: 'invois'
 *   store `tetapan`  : 'invois-kiraan'   { kiraan: { '2026': 3 } }  — pembilang nombor invois ikut tahun
 *                      'invois-pelanggan'{ senarai: [{ id, nama, alamat, telefon }] }
 *                      'invois-lalai'    { kredit, cukai, nota }   — nilai lalai invois baharu
 * Kepala invois (logo, nama, alamat, telefon) melalui shared/letterhead.js.
 */
import { save, get, getAll, remove, newId } from '../../shared/storage.js';
import { getLetterhead, saveLetterhead, setImage, removeImage, fileToBase64 } from '../../shared/letterhead.js';
import {
  STATUS, kiraInvois, ringgitKePerkataan, formatNoInvois, formatRM, formatKuantiti,
  formatTarikh, hariIni, tambahHari, bezaHari, normalisasiTelefon, statusBerkesan
} from './kira.js?v=1';
import { muatPdfMake, muatTurunPdf, janaPdfBlob, namaFailPdf } from './pdf.js?v=1';

const STORE = 'invois';
const STORE_TETAPAN = 'tetapan';
const ID_KIRAAN = 'invois-kiraan';
const ID_PELANGGAN = 'invois-pelanggan';
const ID_LALAI = 'invois-lalai';
const LALAI_ASAL = { kredit: 14, cukai: 0, nota: '' };

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const escBaris = (s) => esc(s).replace(/\n/g, '<br>');

const keadaan = {
  semasa: null,        // invois yang sedang diedit / dipratonton
  lh: null,            // kepala surat
  pelanggan: [],       // senarai pelanggan tersimpan
  lalai: { ...LALAI_ASAL },
  tapis: 'semua',
  cari: ''
};

/* ====================================================================== */
/* Storan                                                                  */
/* ====================================================================== */

async function muatPelanggan() {
  keadaan.pelanggan = (await get(STORE_TETAPAN, ID_PELANGGAN))?.senarai || [];
  keadaan.pelanggan.sort((a, b) => a.nama.localeCompare(b.nama, 'ms'));
}

async function simpanPelanggan(p) {
  const nama = p.nama.trim();
  if (!nama) return;
  const kunci = nama.toLowerCase();
  const ada = keadaan.pelanggan.find((x) => x.nama.trim().toLowerCase() === kunci);
  if (ada) Object.assign(ada, { nama, alamat: p.alamat, telefon: p.telefon });
  else keadaan.pelanggan.push({ id: newId(), nama, alamat: p.alamat, telefon: p.telefon });
  await save(STORE_TETAPAN, { id: ID_PELANGGAN, senarai: keadaan.pelanggan });
  await muatPelanggan();
}

async function padamPelanggan(id) {
  keadaan.pelanggan = keadaan.pelanggan.filter((p) => p.id !== id);
  await save(STORE_TETAPAN, { id: ID_PELANGGAN, senarai: keadaan.pelanggan });
}

async function muatLalai() {
  const r = await get(STORE_TETAPAN, ID_LALAI);
  keadaan.lalai = { ...LALAI_ASAL, ...(r || {}) };
}

/** Peruntukkan nombor invois seterusnya bagi tahun tersebut (INV-TAHUN-0001), dan kemas kini pembilang. */
async function peruntukNoInvois(tahun) {
  const rek = (await get(STORE_TETAPAN, ID_KIRAAN)) || { id: ID_KIRAAN, kiraan: {} };
  const kiraan = { ...(rek.kiraan || {}) };
  let n = (Number(kiraan[tahun]) || 0) + 1;
  // Elak pertembungan jika ada rekod dengan nombor sama (cth data dipulihkan).
  while (await get(STORE, formatNoInvois(tahun, n))) n++;
  kiraan[tahun] = n;
  await save(STORE_TETAPAN, { ...rek, id: ID_KIRAAN, kiraan });
  return formatNoInvois(tahun, n);
}

/** Pratonton nombor seterusnya tanpa memperuntukkannya. */
async function nomborSeterusnya(tahun) {
  const rek = await get(STORE_TETAPAN, ID_KIRAAN);
  return formatNoInvois(tahun, (Number(rek?.kiraan?.[tahun]) || 0) + 1);
}

async function semuaInvois() {
  return (await getAll(STORE)).filter((r) => r.jenis === 'invois');
}

async function simpanInvois(inv) {
  const k = kiraInvois(inv);
  const data = { ...inv, jenis: 'invois', jumlah: k };
  if (!data.id) {
    const tahun = String(data.tarikh || hariIni()).slice(0, 4);
    data.noInvois = await peruntukNoInvois(tahun);
    data.id = data.noInvois;
  }
  return save(STORE, data);
}

/* ====================================================================== */
/* Utiliti UI                                                              */
/* ====================================================================== */

let toastTimer;
function toast(mesej, jenis = '') {
  const el = $('#inv-toast');
  el.textContent = mesej;
  el.className = `inv-toast ${jenis ? 'inv-toast--' + jenis : ''}`;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
}

function lencanaStatus(inv) {
  const s = statusBerkesan(inv);
  if (s === 'lewat') return '<span class="inv-lencana inv-lencana--lewat" title="Melepasi tarikh akhir — tukar status kepada Tertunggak jika perlu">Belum Bayar · Lewat</span>';
  return `<span class="inv-lencana inv-lencana--${esc(s)}">${esc(STATUS[s] || s)}</span>`;
}

async function denganSibuk(butang, fn) {
  const asal = butang.innerHTML;
  butang.disabled = true;
  butang.textContent = 'Sila tunggu…';
  try { return await fn(); } finally { butang.disabled = false; butang.innerHTML = asal; }
}

/* ====================================================================== */
/* Navigasi (hash) — butang "back" telefon berfungsi secara semula jadi    */
/* ====================================================================== */

const PAPARAN = ['borang', 'pratonton', 'senarai', 'tetapan'];

function tunjuk(nama, tab) {
  for (const p of PAPARAN) $(`#paparan-${p}`).hidden = p !== nama;
  for (const a of $$('.inv-tabs__item')) a.setAttribute('aria-current', a.dataset.tab === tab ? 'page' : 'false');
  scrollTo({ top: 0 });
}

async function laluan() {
  const [aksi, ...rest] = decodeURIComponent(location.hash.slice(1)).split('/');
  const id = rest.join('/');
  try {
    switch (aksi) {
      case 'baharu': await bukaBorang(invoisKosong()); tunjuk('borang', 'baharu'); break;
      case 'edit': {
        const inv = await get(STORE, id);
        if (!inv) return gagalCari();
        await bukaBorang(structuredClone(inv)); tunjuk('borang', 'senarai'); break;
      }
      case 'salin': {
        const inv = await get(STORE, id);
        if (!inv) return gagalCari();
        await bukaBorang(salinInvois(inv)); tunjuk('borang', 'baharu');
        toast(`Disalin daripada ${inv.noInvois}. Semak dan simpan sebagai invois baharu.`);
        break;
      }
      case 'lihat': {
        const inv = await get(STORE, id);
        if (!inv) return gagalCari();
        await bukaPratonton(inv); tunjuk('pratonton', 'senarai'); break;
      }
      case 'tetapan': await bukaTetapan(); tunjuk('tetapan', 'tetapan'); break;
      case 'senarai': await renderSenarai(); tunjuk('senarai', 'senarai'); break;
      default: {
        // Halaman pertama: senarai jika sudah ada invois, jika tidak terus ke borang.
        const ada = (await semuaInvois()).length > 0;
        history.replaceState(null, '', ada ? '#senarai' : '#baharu');
        return laluan();
      }
    }
  } catch (e) {
    console.error(e);
    toast(`Ralat: ${e.message}`, 'ralat');
  }
}

function gagalCari() {
  toast('Invois tidak dijumpai.', 'ralat');
  location.hash = '#senarai';
}

/* ====================================================================== */
/* Borang                                                                  */
/* ====================================================================== */

function invoisKosong() {
  const tarikh = hariIni();
  const kredit = Number(keadaan.lalai.kredit) || 0;
  return {
    id: null,
    noInvois: '',
    tarikh,
    tempohKredit: kredit,
    tarikhAkhir: tambahHari(tarikh, kredit),
    pelanggan: { nama: '', alamat: '', telefon: '' },
    item: [{ nama: '', kuantiti: 1, harga: '' }],
    diskaun: { jenis: 'peratus', nilai: '' },
    cukaiPeratus: keadaan.lalai.cukai ?? 0,
    nota: keadaan.lalai.nota || '',
    status: 'belum'
  };
}

function salinInvois(asal) {
  const tarikh = hariIni();
  const kredit = Number(asal.tempohKredit) || 0;
  return {
    ...structuredClone(asal),
    id: null, noInvois: '', createdAt: undefined, updatedAt: undefined, jumlah: undefined,
    tarikh, tarikhAkhir: tambahHari(tarikh, kredit), status: 'belum'
  };
}

const borang = () => $('#inv-borang');
const medan = (nama) => borang().elements[nama];

async function bukaBorang(inv) {
  keadaan.semasa = inv;
  const f = borang();
  f.reset();
  $('#inv-ralat').hidden = true;
  $('#inv-borang-tajuk').textContent = inv.id ? `Edit Invois` : 'Invois Baharu';
  $('#inv-borang-no').textContent = inv.id
    ? inv.noInvois
    : `${await nomborSeterusnya(String(inv.tarikh).slice(0, 4))} · dijana semasa simpan`;

  renderPilihanPelanggan();
  medan('pelangganNama').value = inv.pelanggan?.nama || '';
  medan('pelangganAlamat').value = inv.pelanggan?.alamat || '';
  medan('pelangganTelefon').value = inv.pelanggan?.telefon || '';
  medan('simpanPelanggan').checked = true;
  medan('tarikh').value = inv.tarikh || hariIni();
  medan('tempohKredit').value = inv.tempohKredit ?? 0;
  medan('tarikhAkhir').value = inv.tarikhAkhir || '';
  medan('diskaunNilai').value = inv.diskaun?.nilai ?? '';
  for (const r of f.elements.diskaunJenis) r.checked = r.value === (inv.diskaun?.jenis || 'peratus');
  medan('cukaiPeratus').value = inv.cukaiPeratus ?? '';
  medan('nota').value = inv.nota || '';
  medan('status').value = inv.status || 'belum';

  $('#inv-item').innerHTML = '';
  const item = inv.item?.length ? inv.item : [{ nama: '', kuantiti: 1, harga: '' }];
  for (const it of item) tambahBarisItem(it);
  kemaskiniRingkasan();
}

function renderPilihanPelanggan() {
  const sel = $('#inv-pilih-pelanggan');
  sel.innerHTML = '<option value="">— Pelanggan baharu —</option>' +
    keadaan.pelanggan.map((p) => `<option value="${esc(p.id)}">${esc(p.nama)}${p.telefon ? ' · ' + esc(p.telefon) : ''}</option>`).join('');
  sel.closest('label').hidden = keadaan.pelanggan.length === 0;
}

function tambahBarisItem(it = { nama: '', kuantiti: 1, harga: '' }, fokus = false) {
  const li = document.createElement('li');
  li.className = 'inv-item__baris';
  li.innerHTML = `
    <label class="inv-item__nama"><span class="inv-item__label">Perkara</span>
      <input data-k="nama" placeholder="Nama item / perkhidmatan" value="${esc(it.nama)}"></label>
    <label><span class="inv-item__label">Kuantiti</span>
      <input data-k="kuantiti" type="number" min="0" step="any" inputmode="decimal" value="${esc(it.kuantiti)}"></label>
    <label><span class="inv-item__label">Harga seunit (RM)</span>
      <input data-k="harga" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00" value="${esc(it.harga)}"></label>
    <div class="inv-item__jumlah"><span class="inv-item__label">Jumlah (RM)</span><output>0.00</output></div>
    <button type="button" class="inv-item__buang" aria-label="Buang item" title="Buang item">✕</button>`;
  $('#inv-item').appendChild(li);
  if (fokus) $('[data-k="nama"]', li).focus();
}

function bacaBorang() {
  const f = borang();
  return {
    ...keadaan.semasa,
    tarikh: medan('tarikh').value,
    tempohKredit: Number(medan('tempohKredit').value) || 0,
    tarikhAkhir: medan('tarikhAkhir').value,
    pelanggan: {
      nama: medan('pelangganNama').value.trim(),
      alamat: medan('pelangganAlamat').value.trim(),
      telefon: medan('pelangganTelefon').value.trim()
    },
    item: $$('.inv-item__baris').map((li) => ({
      nama: $('[data-k="nama"]', li).value.trim(),
      kuantiti: $('[data-k="kuantiti"]', li).value,
      harga: $('[data-k="harga"]', li).value
    })),
    diskaun: { jenis: f.elements.diskaunJenis.value || 'peratus', nilai: medan('diskaunNilai').value },
    cukaiPeratus: medan('cukaiPeratus').value,
    nota: medan('nota').value,
    status: medan('status').value
  };
}

function kemaskiniRingkasan() {
  const inv = bacaBorang();
  const k = kiraInvois(inv);
  $$('.inv-item__baris output').forEach((o, i) => { o.textContent = formatRM(k.jumlahBaris[i]); });
  const peratus = inv.diskaun.jenis === 'peratus';
  $('#inv-label-diskaun').textContent = peratus ? 'Diskaun (%)' : 'Diskaun (RM)';
  medan('diskaunNilai').max = peratus ? '100' : '';
  $('#r-sub').textContent = `RM ${formatRM(k.subjumlah)}`;
  $('#r-diskaun-label').textContent = peratus && Number(inv.diskaun.nilai) ? `Diskaun (${Number(inv.diskaun.nilai)}%)` : 'Diskaun';
  $('#r-diskaun').textContent = `- RM ${formatRM(k.diskaun)}`;
  $('#r-cukai-label').textContent = `SST / Cukai (${Number(inv.cukaiPeratus) || 0}%)`;
  $('#r-cukai').textContent = `RM ${formatRM(k.cukai)}`;
  $('#r-besar').textContent = `RM ${formatRM(k.jumlahBesar)}`;
  $('#r-perkataan').textContent = ringgitKePerkataan(k.jumlahBesar);
}

function sahkan(inv) {
  const ralat = [];
  if (!inv.pelanggan.nama) ralat.push(['pelangganNama', 'Isi nama pelanggan.']);
  if (!inv.tarikh) ralat.push(['tarikh', 'Isi tarikh invois.']);
  if (inv.tarikhAkhir && inv.tarikh && inv.tarikhAkhir < inv.tarikh) ralat.push(['tarikhAkhir', 'Tarikh akhir bayaran tidak boleh sebelum tarikh invois.']);
  const ada = inv.item.filter((it) => it.nama || Number(it.harga));
  if (!ada.length) ralat.push([null, 'Tambah sekurang-kurangnya satu item.']);
  if (inv.item.some((it) => (it.nama || Number(it.harga)) && !it.nama)) ralat.push([null, 'Setiap item perlu ada nama.']);
  if (inv.item.some((it) => Number(it.kuantiti) < 0 || Number(it.harga) < 0)) ralat.push([null, 'Kuantiti dan harga tidak boleh negatif.']);
  if (inv.diskaun.jenis === 'peratus' && Number(inv.diskaun.nilai) > 100) ralat.push(['diskaunNilai', 'Diskaun peratus tidak boleh melebihi 100%.']);
  return ralat;
}

function pasangBorang() {
  const f = borang();

  f.addEventListener('input', (e) => {
    const n = e.target.name;
    if (n === 'tarikh' || n === 'tempohKredit') {
      if (medan('tarikh').value) medan('tarikhAkhir').value = tambahHari(medan('tarikh').value, Number(medan('tempohKredit').value) || 0);
    } else if (n === 'tarikhAkhir' && medan('tarikh').value && medan('tarikhAkhir').value) {
      medan('tempohKredit').value = Math.max(0, bezaHari(medan('tarikh').value, medan('tarikhAkhir').value));
    }
    if (n === 'pelangganNama') $('#inv-pilih-pelanggan').value = '';
    e.target.removeAttribute('aria-invalid');
    kemaskiniRingkasan();
  });
  f.addEventListener('change', (e) => { if (e.target.name === 'diskaunJenis') kemaskiniRingkasan(); });

  $('#inv-pilih-pelanggan').addEventListener('change', (e) => {
    const p = keadaan.pelanggan.find((x) => x.id === e.target.value);
    if (!p) return;
    medan('pelangganNama').value = p.nama;
    medan('pelangganAlamat').value = p.alamat || '';
    medan('pelangganTelefon').value = p.telefon || '';
  });

  $('#inv-tambah-item').addEventListener('click', () => { tambahBarisItem(undefined, true); kemaskiniRingkasan(); });

  $('#inv-item').addEventListener('click', (e) => {
    const b = e.target.closest('.inv-item__buang');
    if (!b) return;
    const baris = $$('.inv-item__baris');
    if (baris.length === 1) {
      $$('input', baris[0]).forEach((i) => { i.value = i.dataset.k === 'kuantiti' ? '1' : ''; });
    } else b.closest('li').remove();
    kemaskiniRingkasan();
  });

  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const inv = bacaBorang();
    inv.item = inv.item.filter((it) => it.nama || Number(it.harga));
    const ralat = sahkan({ ...inv, item: bacaBorang().item });
    $$('[aria-invalid]', f).forEach((el) => el.removeAttribute('aria-invalid'));
    if (ralat.length) {
      const el = $('#inv-ralat');
      el.innerHTML = ralat.map(([, m]) => esc(m)).join('<br>');
      el.hidden = false;
      for (const [n] of ralat) if (n) medan(n).setAttribute('aria-invalid', 'true');
      (ralat[0][0] ? medan(ralat[0][0]) : el).focus?.();
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    const butang = $('button[type="submit"]', f);
    await denganSibuk(butang, async () => {
      if (medan('simpanPelanggan').checked) await simpanPelanggan(inv.pelanggan);
      const disimpan = await simpanInvois(inv);
      keadaan.semasa = disimpan;
      toast(`Invois ${disimpan.noInvois} disimpan.`, 'ok');
      location.replace(`#lihat/${encodeURIComponent(disimpan.id)}`);
    });
  });
}

/* ====================================================================== */
/* Pratonton (HTML — kemas seperti invois rasmi)                           */
/* ====================================================================== */

function htmlInvois(inv, lh) {
  const k = kiraInvois(inv);
  const hubungi = [lh.telefon && `Tel: ${esc(lh.telefon)}`, esc(lh.emel), esc(lh.laman)].filter(Boolean).join(' &nbsp;·&nbsp; ');
  const baris = (inv.item || []).map((it, i) => `
    <tr>
      <td class="c">${i + 1}</td>
      <td>${esc(it.nama)}</td>
      <td class="r">${formatKuantiti(it.kuantiti)}</td>
      <td class="r">${formatRM(it.harga)}</td>
      <td class="r">${formatRM(k.jumlahBaris[i])}</td>
    </tr>`).join('');
  const labelDiskaun = inv.diskaun?.jenis === 'peratus' && Number(inv.diskaun?.nilai) ? `Diskaun (${Number(inv.diskaun.nilai)}%)` : 'Diskaun';

  return `
    <header class="iv-kepala">
      ${lh.logo ? `<img class="iv-logo" src="${esc(lh.logo)}" alt="Logo">` : ''}
      <div class="iv-syarikat">
        <div class="iv-syarikat__nama">${esc(lh.namaSyarikat) || '<span class="iv-kosong">Nama Syarikat</span>'}</div>
        ${lh.noPendaftaran ? `<div class="iv-kecil">(${esc(lh.noPendaftaran)})</div>` : ''}
        ${lh.alamat ? `<div class="iv-kecil">${escBaris(lh.alamat)}</div>` : ''}
        ${hubungi ? `<div class="iv-kecil">${hubungi}</div>` : ''}
      </div>
      <div class="iv-tajuk">
        <div class="iv-tajuk__teks">INVOIS</div>
        <div class="iv-tajuk__no">${esc(inv.noInvois || 'DRAF')}</div>
      </div>
    </header>

    <section class="iv-maklumat">
      <div>
        <div class="iv-label">Dibilkan kepada</div>
        <div class="iv-pelanggan">${esc(inv.pelanggan?.nama)}</div>
        ${inv.pelanggan?.alamat ? `<div class="iv-kelabu">${escBaris(inv.pelanggan.alamat)}</div>` : ''}
        ${inv.pelanggan?.telefon ? `<div class="iv-kelabu">Tel: ${esc(inv.pelanggan.telefon)}</div>` : ''}
      </div>
      <dl class="iv-meta">
        <dt>Tarikh Invois</dt><dd>${formatTarikh(inv.tarikh)}</dd>
        <dt>Tarikh Akhir Bayaran</dt><dd><b>${formatTarikh(inv.tarikhAkhir)}</b></dd>
        <dt>Tempoh Kredit</dt><dd>${Number(inv.tempohKredit) || 0} hari</dd>
        <dt>Status</dt><dd>${esc(STATUS[inv.status] || STATUS.belum)}</dd>
      </dl>
    </section>

    <div class="iv-jadual-bekas">
      <table class="iv-jadual">
        <thead><tr>
          <th class="c">Bil</th><th>Perkara / Perkhidmatan</th><th class="r">Kuantiti</th>
          <th class="r">Harga Seunit (RM)</th><th class="r">Jumlah (RM)</th>
        </tr></thead>
        <tbody>${baris}</tbody>
      </table>
    </div>

    <table class="iv-jumlah">
      <tr><td>Subjumlah</td><td>${formatRM(k.subjumlah)}</td></tr>
      ${k.diskaun > 0 ? `<tr><td>${labelDiskaun}</td><td>- ${formatRM(k.diskaun)}</td></tr>` : ''}
      ${Number(inv.cukaiPeratus) > 0 ? `<tr><td>SST / Cukai (${Number(inv.cukaiPeratus)}%)</td><td>${formatRM(k.cukai)}</td></tr>` : ''}
      <tr class="iv-jumlah__besar"><td>JUMLAH BESAR</td><td>RM ${formatRM(k.jumlahBesar)}</td></tr>
    </table>

    <div class="iv-perkataan">
      <div class="iv-label">Jumlah dalam perkataan</div>
      <div><b><i>Ringgit Malaysia: ${esc(ringgitKePerkataan(k.jumlahBesar))}</i></b></div>
    </div>

    ${inv.nota?.trim() ? `<div class="iv-nota"><div class="iv-label">Nota / Terma bayaran</div><div>${escBaris(inv.nota.trim())}</div></div>` : ''}

    <footer class="iv-kaki">Invois ini dijana oleh komputer. Tandatangan tidak diperlukan.</footer>`;
}

async function bukaPratonton(inv) {
  keadaan.semasa = inv;
  keadaan.lh = await getLetterhead();
  $('#inv-kertas').innerHTML = htmlInvois(inv, keadaan.lh);
  $('#inv-p-edit').href = `#edit/${encodeURIComponent(inv.id)}`;
  $('#inv-p-status').value = inv.status || 'belum';
}

async function tukarStatus(id, status) {
  const inv = await get(STORE, id);
  if (!inv) return null;
  const baru = await save(STORE, { ...inv, status });
  toast(`Status ${inv.noInvois}: ${STATUS[status]}`, 'ok');
  return baru;
}

async function janaPdf(inv, butang) {
  const lh = keadaan.lh || await getLetterhead();
  try {
    await denganSibuk(butang, () => muatTurunPdf(inv, lh));
    toast(`PDF ${namaFailPdf(inv)} dimuat turun.`, 'ok');
    return true;
  } catch (e) {
    console.error(e);
    toast(`Gagal jana PDF: ${e.message}`, 'ralat');
    return false;
  }
}

function pasangPratonton() {
  $('#inv-p-status').addEventListener('change', async (e) => {
    const baru = await tukarStatus(keadaan.semasa.id, e.target.value);
    if (baru) await bukaPratonton(baru);
  });
  $('#inv-p-pdf').addEventListener('click', (e) => janaPdf(keadaan.semasa, e.currentTarget));
  $('#inv-p-wa').addEventListener('click', () => bukaDialogWa(keadaan.semasa));
}

/* ====================================================================== */
/* WhatsApp (2 langkah: muat turun PDF → buka wa.me dengan mesej pra-isi)  */
/* ====================================================================== */

function mesejWa(inv, lh) {
  const k = kiraInvois(inv);
  return [
    `Salam ${inv.pelanggan?.nama || ''},`.trim(),
    '',
    'Invois anda sudah disediakan, sila lihat fail dilampirkan.',
    '',
    `No. Invois: ${inv.noInvois}`,
    `Jumlah: RM ${formatRM(k.jumlahBesar)}`,
    `Tarikh akhir bayaran: ${formatTarikh(inv.tarikhAkhir)}`,
    '',
    'Terima kasih.',
    lh.namaSyarikat || ''
  ].join('\n').trim();
}

async function bukaDialogWa(inv) {
  const lh = keadaan.lh || await getLetterhead();
  $('#inv-wa-tel').value = inv.pelanggan?.telefon || '';
  $('#inv-wa-mesej').value = mesejWa(inv, lh);
  const bolehKongsi = !!(navigator.canShare && navigator.canShare({ files: [new File([''], 'x.pdf', { type: 'application/pdf' })] }));
  $('#inv-wa-kongsi-bekas').hidden = !bolehKongsi;
  $('#inv-dialog-wa').showModal();
}

function pasangWa() {
  $('#inv-wa-1').addEventListener('click', (e) => janaPdf(keadaan.semasa, e.currentTarget));
  $('#inv-wa-2').addEventListener('click', () => {
    const tel = normalisasiTelefon($('#inv-wa-tel').value);
    const teks = encodeURIComponent($('#inv-wa-mesej').value);
    window.open(`https://wa.me/${tel}?text=${teks}`, '_blank', 'noopener');
  });
  $('#inv-wa-kongsi').addEventListener('click', async (e) => {
    const inv = keadaan.semasa;
    try {
      const blob = await denganSibuk(e.currentTarget, () => janaPdfBlob(inv, keadaan.lh));
      const fail = new File([blob], namaFailPdf(inv), { type: 'application/pdf' });
      await navigator.share({ files: [fail], text: $('#inv-wa-mesej').value });
    } catch (err) {
      if (err.name !== 'AbortError') toast(`Gagal kongsi: ${err.message}`, 'ralat');
    }
  });
}

/* ====================================================================== */
/* Senarai invois tersimpan                                                */
/* ====================================================================== */

async function renderSenarai() {
  const semua = (await semuaInvois()).sort((a, b) =>
    (b.tarikh || '').localeCompare(a.tarikh || '') || (b.noInvois || '').localeCompare(a.noInvois || ''));
  const cari = keadaan.cari.trim().toLowerCase();
  const tapis = keadaan.tapis;

  const papar = semua.filter((inv) => {
    if (tapis !== 'semua') {
      const s = statusBerkesan(inv);
      // "Tertunggak" turut memaparkan invois belum bayar yang sudah lewat tarikh akhir.
      if (tapis === 'tertunggak' ? !(s === 'tertunggak' || s === 'lewat') : inv.status !== tapis) return false;
    }
    if (cari && !`${inv.noInvois} ${inv.pelanggan?.nama || ''}`.toLowerCase().includes(cari)) return false;
    return true;
  });

  const jumlahBelum = semua.filter((i) => i.status !== 'sudah').reduce((a, i) => a + (kiraInvois(i).jumlahBesar), 0);
  $('#inv-senarai-ringkas').textContent = semua.length
    ? `${papar.length} daripada ${semua.length} invois · Belum dikutip: RM ${formatRM(jumlahBelum)}`
    : '';

  $('#inv-senarai').innerHTML = papar.map((inv) => {
    const id = encodeURIComponent(inv.id);
    return `
    <li class="inv-kad" data-id="${esc(inv.id)}">
      <a class="inv-kad__utama" href="#lihat/${id}">
        <span class="inv-kad__no">${esc(inv.noInvois)}</span>
        <span class="inv-kad__pelanggan">${esc(inv.pelanggan?.nama || '-')}</span>
        <span class="inv-kad__tarikh">${formatTarikh(inv.tarikh)} · Akhir ${formatTarikh(inv.tarikhAkhir)}</span>
      </a>
      <div class="inv-kad__kanan">
        <span class="inv-kad__jumlah">RM ${formatRM(kiraInvois(inv).jumlahBesar)}</span>
        ${lencanaStatus(inv)}
      </div>
      <div class="inv-kad__aksi">
        <a href="#lihat/${id}">Lihat</a>
        <a href="#edit/${id}">Edit</a>
        <button type="button" data-aksi="pdf">PDF</button>
        <a href="#salin/${id}">Salin baharu</a>
        <select data-aksi="status" aria-label="Tukar status ${esc(inv.noInvois)}">
          ${Object.entries(STATUS).map(([v, t]) => `<option value="${v}" ${inv.status === v ? 'selected' : ''}>${t}</option>`).join('')}
        </select>
        <button type="button" data-aksi="padam" class="inv-kad__padam">Padam</button>
      </div>
    </li>`;
  }).join('');

  $('#inv-kosong').hidden = papar.length > 0;
  $('#inv-kosong-teks').textContent = semua.length ? 'Tiada invois sepadan dengan tapisan.' : 'Belum ada invois.';
  $('#inv-kosong .kp-btn').hidden = semua.length > 0;
}

function pasangSenarai() {
  $('.inv-penapis__chip').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tapis]');
    if (!b) return;
    keadaan.tapis = b.dataset.tapis;
    $$('[data-tapis]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    renderSenarai();
  });
  $('#inv-cari').addEventListener('input', (e) => { keadaan.cari = e.target.value; renderSenarai(); });

  $('#inv-senarai').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-aksi]');
    if (!b) return;
    const id = b.closest('[data-id]').dataset.id;
    const inv = await get(STORE, id);
    if (!inv) return;
    if (b.dataset.aksi === 'pdf') await janaPdf(inv, b);
    if (b.dataset.aksi === 'padam') {
      if (!confirm(`Padam invois ${inv.noInvois} (${inv.pelanggan?.nama || ''})?\nTindakan ini tidak boleh dibatalkan.`)) return;
      await remove(STORE, id);
      toast(`Invois ${inv.noInvois} dipadam.`);
      renderSenarai();
    }
  });
  $('#inv-senarai').addEventListener('change', async (e) => {
    if (e.target.dataset.aksi !== 'status') return;
    await tukarStatus(e.target.closest('[data-id]').dataset.id, e.target.value);
    renderSenarai();
  });
}

/* ====================================================================== */
/* Tetapan: kepala invois (shared/letterhead.js) + nilai lalai + pelanggan  */
/* ====================================================================== */

function renderLogo(dataUrl) {
  const kotak = $('#inv-logo-pratonton');
  kotak.innerHTML = dataUrl ? `<img src="${esc(dataUrl)}" alt="Logo syarikat">` : 'Tiada logo';
  $('#inv-logo-buang').hidden = !dataUrl;
}

function renderSenaraiPelanggan() {
  const ul = $('#inv-senarai-pelanggan');
  ul.innerHTML = keadaan.pelanggan.length
    ? keadaan.pelanggan.map((p) => `
      <li data-id="${esc(p.id)}">
        <div><b>${esc(p.nama)}</b><br><small>${[esc(p.telefon), esc(p.alamat).replace(/\n/g, ', ')].filter(Boolean).join(' · ')}</small></div>
        <button type="button" class="kp-btn inv-btn--teks" data-aksi="padam-pelanggan">Padam</button>
      </li>`).join('')
    : '<li class="inv-bantu">Belum ada pelanggan tersimpan. Pelanggan disimpan secara automatik semasa menyimpan invois.</li>';
}

async function bukaTetapan() {
  const lh = keadaan.lh = await getLetterhead();
  const f = $('#inv-tetapan');
  for (const k of ['namaSyarikat', 'noPendaftaran', 'telefon', 'alamat', 'emel', 'laman']) f.elements[k].value = lh[k] || '';
  f.elements.lalaiKredit.value = keadaan.lalai.kredit ?? '';
  f.elements.lalaiCukai.value = keadaan.lalai.cukai ?? '';
  f.elements.lalaiNota.value = keadaan.lalai.nota || '';
  renderLogo(lh.logo);
  renderSenaraiPelanggan();
}

function pasangTetapan() {
  const f = $('#inv-tetapan');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const medanLh = {};
    for (const k of ['namaSyarikat', 'noPendaftaran', 'telefon', 'alamat', 'emel', 'laman']) medanLh[k] = f.elements[k].value.trim();
    keadaan.lh = await saveLetterhead(medanLh);
    keadaan.lalai = {
      kredit: Math.max(0, parseInt(f.elements.lalaiKredit.value, 10) || 0),
      cukai: Math.max(0, parseFloat(f.elements.lalaiCukai.value) || 0),
      nota: f.elements.lalaiNota.value
    };
    await save(STORE_TETAPAN, { id: ID_LALAI, ...keadaan.lalai });
    semakAmaranLh();
    toast('Tetapan disimpan.', 'ok');
  });

  $('#inv-logo-fail').addEventListener('change', async (e) => {
    const fail = e.target.files[0];
    e.target.value = '';
    if (!fail) return;
    if (fail.size > 2 * 1024 * 1024) { toast('Logo terlalu besar (maks 2 MB).', 'ralat'); return; }
    try {
      keadaan.lh = await setImage('logo', await fileToBase64(fail));
      renderLogo(keadaan.lh.logo);
      toast('Logo disimpan.', 'ok');
    } catch (err) { toast(err.message, 'ralat'); }
  });
  $('#inv-logo-buang').addEventListener('click', async () => {
    keadaan.lh = await removeImage('logo');
    renderLogo(null);
  });

  $('#inv-senarai-pelanggan').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-aksi="padam-pelanggan"]');
    if (!b) return;
    const li = b.closest('[data-id]');
    const p = keadaan.pelanggan.find((x) => x.id === li.dataset.id);
    if (!p || !confirm(`Padam pelanggan "${p.nama}" daripada senarai?\n(Invois sedia ada tidak terjejas.)`)) return;
    await padamPelanggan(p.id);
    renderSenaraiPelanggan();
  });
}

async function semakAmaranLh() {
  const lh = keadaan.lh || await getLetterhead();
  $('#inv-amaran-lh').hidden = !!lh.namaSyarikat?.trim();
}

/* ====================================================================== */
/* Mula                                                                    */
/* ====================================================================== */

async function mula() {
  pasangBorang();
  pasangPratonton();
  pasangWa();
  pasangSenarai();
  pasangTetapan();
  try {
    await Promise.all([muatPelanggan(), muatLalai()]);
    keadaan.lh = await getLetterhead();
    semakAmaranLh();
  } catch (e) {
    console.error(e);
    toast(`Storan tidak dapat dibuka: ${e.message}`, 'ralat');
  }
  addEventListener('hashchange', laluan);
  await laluan();
  // Pramuat pdfmake ketika senggang supaya ia dicache untuk kegunaan luar talian.
  (globalThis.requestIdleCallback || ((fn) => setTimeout(fn, 1500)))(() => muatPdfMake().catch(() => {}));
}

mula();
