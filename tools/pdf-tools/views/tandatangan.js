/** Alat PDF — Tambah tandatangan / cop */
import { h, kadHasil, jalankanProses, rekodSejarah, dataUrlKeBytes, muatImej, sediaImej, adakahImej, toast } from '../lib/ui.js';
import { namaFailHasil } from '../lib/halaman.js';
import { hadkanRect } from '../lib/geometri.js';
import { letakImej } from '../lib/ops.js';
import { renderHalaman } from '../lib/render.js';
import { getLetterhead, setImage } from '../../../shared/letterhead.js';
import { kerangka, langkahSatuPdf, medan, pilih } from './_asas.js';

/** Bytes → data URL. */
function bytesKeDataUrl(data, mime) {
  return new Promise((resolve) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.readAsDataURL(new Blob([data], { type: mime }));
  });
}

/** Imej → PNG dengan latar putih dibuang (untuk tandatangan yang diimbas/difoto). */
async function buangLatarPutih(file, ambang = 225) {
  const img = await muatImej(file);
  const s = Math.min(1, 1200 / Math.max(img.width, img.height));
  const kanvas = document.createElement('canvas');
  kanvas.width = Math.round(img.width * s); kanvas.height = Math.round(img.height * s);
  const ctx = kanvas.getContext('2d');
  ctx.drawImage(img, 0, 0, kanvas.width, kanvas.height);
  const d = ctx.getImageData(0, 0, kanvas.width, kanvas.height);
  const p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const terang = Math.min(p[i], p[i + 1], p[i + 2]);
    if (terang >= ambang) p[i + 3] = 0;
    else if (terang > ambang - 40) p[i + 3] = Math.round(p[i + 3] * (ambang - terang) / 40); // tepi lembut
  }
  ctx.putImageData(d, 0, 0);
  const blob = await new Promise((r) => kanvas.toBlob(r, 'image/png'));
  return { data: new Uint8Array(await blob.arrayBuffer()), jenis: 'png', lebar: kanvas.width, tinggi: kanvas.height };
}

export function mount(bekas) {
  const k = kerangka({ tajuk: 'Tambah Tandatangan / Cop', ikon: '✍️', keterangan: 'Pilih imej tandatangan atau cop, ketik "Letak", kemudian seret ke posisi yang dikehendaki. Seret penjuru ◢ untuk ubah saiz.', teksButang: 'Simpan PDF' });
  let s = null, noHal = 1, imej = [], imejAktif = -1, letakan = [], aktif = null, idL = 0, renderToken = 0;

  // ---- Panel imej ----
  const senaraiImej = h('div', { class: 'pt-imej-senarai', role: 'listbox', 'aria-label': 'Imej tandatangan/cop' });
  const cbBuangLatar = h('input', { type: 'checkbox', checked: true });
  let simpanKe = '';
  const inputImej = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
    const f = inputImej.files[0]; inputImej.value = '';
    if (!f || !adakahImej(f)) return;
    try {
      const im = cbBuangLatar.checked ? await buangLatarPutih(f) : await sediaImej(f, { maksPiksel: 1200, kekalLutSinar: true });
      const url = await bytesKeDataUrl(im.data, 'image/png');
      if (simpanKe) { await setImage(simpanKe, url); toast(`Disimpan ke Kepala Surat sebagai ${simpanKe}.`); }
      tambahImej({ label: f.name, ...im, url });
    } catch (e) { toast(e.message, 'ralat'); }
  } });
  k.pilihan.append(h('fieldset', { class: 'pt-kumpulan' }, h('legend', {}, '1. Pilih imej'),
    senaraiImej,
    h('div', { class: 'pt-muatnaik-imej' },
      h('button', { type: 'button', class: 'kp-btn pt-btn--kedua', onclick: () => inputImej.click() }, '＋ Muat naik imej baharu'), inputImej,
      h('label', { class: 'pt-semak' }, cbBuangLatar, ' Buang latar putih (untuk gambar tandatangan atas kertas)'),
      medan('Simpan juga ke Kepala Surat sebagai', pilih([['', 'Jangan simpan'], ['tandatangan', 'Tandatangan'], ['cop', 'Cop']], '', (v) => { simpanKe = v; })))));

  function tambahImej(im) {
    imej.push(im);
    imejAktif = imej.length - 1;
    lukisImej();
  }
  function lukisImej() {
    senaraiImej.replaceChildren(...(imej.length ? imej.map((im, i) => h('button', {
      type: 'button', role: 'option', class: `pt-imej${i === imejAktif ? ' pt-imej--aktif' : ''}`, 'aria-selected': String(i === imejAktif),
      onclick: () => { imejAktif = i; lukisImej(); }
    }, h('img', { src: im.url, alt: '' }), h('span', {}, im.label))) : [h('p', { class: 'pt-info' }, 'Tiada tandatangan/cop tersimpan dalam Kepala Surat. Muat naik imej baharu.')]));
    butangLetak.disabled = imejAktif < 0;
  }

  // ---- Paparan halaman ----
  const kanvasTempat = h('div', { class: 'pt-pentas__kanvas' });
  const lapisan = h('div', { class: 'pt-pentas__lapisan' });
  const pentas = h('div', { class: 'pt-pentas' }, kanvasTempat, lapisan);
  const labelHal = h('span', { class: 'pt-nav__label' });
  const btnSebelum = h('button', { type: 'button', class: 'kp-btn pt-btn--kedua pt-btn--kecil', 'aria-label': 'Halaman sebelum', onclick: () => keHalaman(noHal - 1) }, '◀');
  const btnSelepas = h('button', { type: 'button', class: 'kp-btn pt-btn--kedua pt-btn--kecil', 'aria-label': 'Halaman seterusnya', onclick: () => keHalaman(noHal + 1) }, '▶');
  const butangLetak = h('button', { type: 'button', class: 'kp-btn', disabled: true, onclick: () => letakBaharu() }, '＋ Letak di halaman ini');
  const btnSemua = h('button', { type: 'button', class: 'kp-btn pt-btn--kedua', disabled: true, onclick: () => salinSemua() }, 'Salin ke semua halaman');
  const btnPadam = h('button', { type: 'button', class: 'kp-btn pt-btn--kedua', disabled: true, onclick: () => padamAktif() }, '🗑 Buang');
  const ringkasan = h('p', { class: 'pt-info' });
  k.kerja.append(
    h('div', { class: 'pt-nav' }, btnSebelum, labelHal, btnSelepas),
    h('div', { class: 'pt-bar-alat pt-bar-alat--tengah' }, butangLetak, btnSemua, btnPadam),
    pentas, ringkasan);

  async function keHalaman(n) {
    if (!s) return;
    noHal = Math.min(Math.max(1, n), s.bil);
    labelHal.textContent = `Halaman ${noHal} / ${s.bil}`;
    btnSebelum.disabled = noHal <= 1; btnSelepas.disabled = noHal >= s.bil;
    const token = ++renderToken;
    const lebar = Math.min(pentas.parentElement?.clientWidth || 600, 900);
    let r;
    try { r = await renderHalaman(s.doc, noHal, { lebar }); } catch { return; } // dokumen ditutup
    if (token !== renderToken) return;
    r.kanvas.className = 'pt-pentas__gambar';
    kanvasTempat.replaceChildren(r.kanvas);
    pentas.style.aspectRatio = `${r.lebarVisual} / ${r.tinggiVisual}`;
    lukisLetakan();
  }

  function nisbahVisual() { return pentas.clientWidth / pentas.clientHeight || 0.707; }

  function letakBaharu() {
    const im = imej[imejAktif];
    if (!im) return;
    const w = 0.28;
    const hFr = w * (im.tinggi / im.lebar) * nisbahVisual();
    const l = { id: ++idL, halaman: noHal - 1, imej: imejAktif, rect: hadkanRect({ x: 0.6, y: 0.75, w, h: hFr }) };
    letakan.push(l);
    aktif = l.id;
    lukisLetakan();
  }

  function salinSemua() {
    const l = letakan.find((x) => x.id === aktif);
    if (!l) return;
    for (let i = 0; i < s.bil; i++) {
      if (i === l.halaman) continue;
      if (letakan.some((x) => x.halaman === i && x.imej === l.imej && Math.abs(x.rect.x - l.rect.x) < 1e-3 && Math.abs(x.rect.y - l.rect.y) < 1e-3)) continue;
      letakan.push({ id: ++idL, halaman: i, imej: l.imej, rect: { ...l.rect } });
    }
    toast(`Disalin ke ${s.bil} halaman (posisi sama).`);
    lukisLetakan();
  }

  function padamAktif() {
    letakan = letakan.filter((x) => x.id !== aktif);
    aktif = null;
    lukisLetakan();
  }

  function lukisLetakan() {
    const sini = letakan.filter((l) => l.halaman === noHal - 1);
    lapisan.replaceChildren(...sini.map((l) => {
      const kotak = h('div', { class: `pt-letak${l.id === aktif ? ' pt-letak--aktif' : ''}`, tabindex: '0', 'aria-label': 'Tandatangan/cop — seret untuk alih' },
        h('img', { src: imej[l.imej].url, alt: '', draggable: false }),
        h('span', { class: 'pt-letak__saiz', title: 'Seret untuk ubah saiz', 'aria-hidden': 'true' }, '◢'),
        h('button', { type: 'button', class: 'pt-letak__buang', 'aria-label': 'Buang', onclick: (e) => { e.stopPropagation(); aktif = l.id; padamAktif(); } }, '✕'));
      letakGaya(kotak, l.rect);
      seretKotak(kotak, l);
      kotak.addEventListener('keydown', (e) => {
        const langkah = e.shiftKey ? 0.05 : 0.01;
        const d = { ArrowLeft: [-langkah, 0], ArrowRight: [langkah, 0], ArrowUp: [0, -langkah], ArrowDown: [0, langkah] }[e.key];
        if (d) { e.preventDefault(); l.rect = hadkanRect({ ...l.rect, x: l.rect.x + d[0], y: l.rect.y + d[1] }); letakGaya(kotak, l.rect); }
        if (e.key === 'Delete' || e.key === 'Backspace') { aktif = l.id; padamAktif(); }
      });
      return kotak;
    }));
    btnSemua.disabled = btnPadam.disabled = !letakan.some((x) => x.id === aktif);
    const bilHal = new Set(letakan.map((l) => l.halaman)).size;
    ringkasan.textContent = letakan.length ? `${letakan.length} letakan pada ${bilHal} halaman.` : 'Belum ada tandatangan/cop diletakkan.';
    k.butang.disabled = !letakan.length;
  }

  function letakGaya(el, r) {
    Object.assign(el.style, { left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` });
  }

  function seretKotak(kotak, l) {
    kotak.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.pt-letak__buang')) return;
      e.preventDefault();
      if (aktif !== l.id) { aktif = l.id; lapisan.querySelectorAll('.pt-letak').forEach((x) => x.classList.remove('pt-letak--aktif')); kotak.classList.add('pt-letak--aktif'); btnSemua.disabled = btnPadam.disabled = false; }
      const ubahSaiz = !!e.target.closest('.pt-letak__saiz');
      const W = pentas.clientWidth, H = pentas.clientHeight;
      const mula = { x: e.clientX, y: e.clientY, rect: { ...l.rect } };
      const nisbah = mula.rect.h / mula.rect.w;
      kotak.setPointerCapture(e.pointerId);
      const gerak = (ev) => {
        const dx = (ev.clientX - mula.x) / W, dy = (ev.clientY - mula.y) / H;
        if (ubahSaiz) {
          const w = Math.min(Math.max(mula.rect.w + dx, 0.03), 1 - mula.rect.x);
          l.rect = { ...mula.rect, w, h: Math.min(w * nisbah, 1 - mula.rect.y) };
          if (l.rect.h < w * nisbah) l.rect.w = l.rect.h / nisbah;
        } else l.rect = hadkanRect({ ...mula.rect, x: mula.rect.x + dx, y: mula.rect.y + dy });
        letakGaya(kotak, l.rect);
      };
      const henti = () => { kotak.removeEventListener('pointermove', gerak); kotak.removeEventListener('pointerup', henti); kotak.removeEventListener('pointercancel', henti); };
      kotak.addEventListener('pointermove', gerak);
      kotak.addEventListener('pointerup', henti);
      kotak.addEventListener('pointercancel', henti);
    });
  }

  async function muatImejKepalaSurat() {
    imej = []; imejAktif = -1;
    try {
      const lh = await getLetterhead();
      for (const [medanLh, label] of [['tandatangan', 'Tandatangan (Kepala Surat)'], ['cop', 'Cop (Kepala Surat)']]) {
        if (!lh[medanLh]) continue;
        try {
          let { data, jenis } = dataUrlKeBytes(lh[medanLh]);
          const img = await muatImej(lh[medanLh]);
          let lebar = img.naturalWidth || img.width, tinggi = img.naturalHeight || img.height;
          if (jenis !== 'png' && jenis !== 'jpg') ({ data, jenis, lebar, tinggi } = await sediaImej(new Blob([data]), { kekalLutSinar: true }));
          imej.push({ label, data, jenis, lebar, tinggi, url: lh[medanLh] });
        } catch { /* abaikan imej rosak */ }
      }
    } catch { /* storan tidak tersedia */ }
    if (imej.length) imejAktif = 0;
    lukisImej();
  }

  const diSaiz = () => { if (s) keHalaman(noHal); };
  let tSaiz;
  const onResize = () => { clearTimeout(tSaiz); tSaiz = setTimeout(diSaiz, 250); };
  window.addEventListener('resize', onResize);
  k.bersih.push(() => { window.removeEventListener('resize', onResize); clearTimeout(tSaiz); renderToken++; s = null; });

  langkahSatuPdf(k, async (st) => {
    s = st; letakan = []; aktif = null;
    await muatImejKepalaSurat();
    await keHalaman(1);
  });

  k.butang.addEventListener('click', () => jalankanProses({
    ...k, tempatHasil: k.hasil, saizInput: [s.file.size],
    fn: async (kemajuan) => {
      const bytes = await letakImej(s.bytes, imej.map(({ data, jenis }) => ({ data, jenis })), letakan.map(({ halaman, imej: i, rect }) => ({ halaman, imej: i, rect })), kemajuan);
      rekodSejarah({ alat: 'Tandatangan / Cop', namaFail: s.file.name, saizAsal: s.file.size, saizHasil: bytes.length, bilHalaman: s.bil });
      return kadHasil({ fail: [{ nama: namaFailHasil(s.file.name, 'ditandatangan'), bytes }], nota: `${letakan.length} tandatangan/cop diletakkan.` });
    }
  }));

  k.root.insertBefore(k.pilihan, k.kerja); // pilih imej dahulu, kemudian letak pada halaman
  bekas.replaceChildren(k.root);
  return () => k.bersih.forEach((f) => f());
}
