/**
 * Surat Rasmi — lib/compose.js
 * Blok binaan surat yang dikongsi oleh semua templat.
 *
 * Templat tidak menghasilkan HTML/PDF terus. Ia memulangkan senarai BLOK ringkas
 * (model dokumen) yang kemudian dirender oleh lib/render-html.js (pratonton) dan
 * lib/render-pdf.js (PDF). Jenis blok:
 *
 *   { t: 'meta',    rows: [[label, nilai], ...] }                 Ruj. kami / Tarikh (kanan)
 *   { t: 'lines',   lines: [teks|{text,bold}], gap }              Alamat penerima, dsb.
 *   { t: 'title',   text }                                         Tajuk surat (tebal, huruf besar)
 *   { t: 'para',    text, no?, align?, bold?, italic?, size? }      Perenggan (sokong **tebal**)
 *   { t: 'kv',      rows: [[label, nilai], ...], indent? }          Butiran "Tarikh : ..."
 *   { t: 'list',    items: [teks], ordered?, indent? }              Senarai
 *   { t: 'table',   head: [..], rows: [[..]], widths? }             Jadual berbingkai
 *   { t: 'heading', text }                                          Subtajuk
 *   { t: 'sign',    ... }                                           Blok tandatangan
 *   { t: 'cut',     text }                                          Garis potong (keratan jawapan)
 *   { t: 'group',   blocks: [...] }                                 Kumpulan blok, tidak dipecah antara halaman
 *   { t: 'spacer',  h }                                             Ruang kosong (pt)
 *   { t: 'pagebreak' }
 */
import { formatTarikh, paragraphs, lines, upper } from './format.js';

/** Frasa tetap mengikut bahasa. */
export const FRASA = {
  ms: {
    rujKami: 'Ruj. Kami',
    rujTuan: 'Ruj. Tuan',
    tarikh: 'Tarikh',
    salam: 'Tuan/Puan,',
    pembuka: 'Dengan hormatnya perkara di atas adalah dirujuk.',
    sekian: 'Sekian, terima kasih.',
    yangBenar: 'Yang benar,',
    sk: 's.k.',
    lampiran: 'Lampiran',
    kepadaSesiapa: 'KEPADA SESIAPA YANG BERKENAAN'
  },
  en: {
    rujKami: 'Our Ref.',
    rujTuan: 'Your Ref.',
    tarikh: 'Date',
    salam: 'Dear Sir/Madam,',
    pembuka: '',
    sekian: 'Thank you.',
    yangBenar: 'Yours faithfully,',
    sk: 'c.c.',
    lampiran: 'Enclosure',
    kepadaSesiapa: 'TO WHOM IT MAY CONCERN'
  }
};

export const BAHASA_LABEL = { ms: 'Bahasa Melayu', en: 'English' };

/* ------------------------------------------------------------------ medan kongsi */

/**
 * Medan penerima (alamat surat). `opts.namaDefault` boleh fungsi(lang).
 * Semua medan borang guna struktur: { name, label, type, section, ... } — lihat lib/form.js.
 */
export function medanPenerima({ wajib = true, namaDefault = '', alamatDefault = '', help } = {}) {
  return [
    { section: 'Penerima', name: 'penerimaNama', label: 'Nama penerima', type: 'text', required: wajib,
      default: namaDefault, placeholder: 'cth: Pengarah', help },
    { section: 'Penerima', name: 'penerimaJawatan', label: 'Jawatan / jabatan (pilihan)', type: 'text',
      placeholder: 'cth: Jabatan Pendidikan Negeri Selangor' },
    { section: 'Penerima', name: 'penerimaAlamat', label: 'Alamat penerima', type: 'textarea', rows: 3,
      default: alamatDefault, placeholder: 'Satu baris setiap bahagian alamat' },
    { section: 'Penerima', name: 'salam', label: 'Panggilan hormat', type: 'text',
      default: (lang) => FRASA[lang].salam }
  ];
}

/** Medan tajuk + isi bebas. */
export const medanTajuk = (defaultTajuk = '', placeholder = '') => ({
  name: 'tajuk', label: 'Tajuk surat', type: 'text', required: true, default: defaultTajuk,
  placeholder, help: 'Akan dicetak tebal dan huruf besar.'
});

export const medanLampiran = () => ([
  { section: 'Tambahan', name: 'lampiran', label: 'Lampiran (pilihan)', type: 'textarea', rows: 2,
    placeholder: 'Satu lampiran setiap baris' },
  { section: 'Tambahan', name: 'sk', label: 'Salinan kepada / s.k. (pilihan)', type: 'textarea', rows: 2,
    placeholder: 'Satu penerima setiap baris' }
]);

/* ------------------------------------------------------------------ pembina blok */

/** Blok Ruj. Kami / Ruj. Tuan / Tarikh. */
export function blokMeta(ctx, { rujTuan } = {}) {
  const f = FRASA[ctx.lang];
  const rows = [];
  if (ctx.rujukan) rows.push([f.rujKami, ctx.rujukan]);
  if (rujTuan) rows.push([f.rujTuan, rujTuan]);
  rows.push([f.tarikh, formatTarikh(ctx.tarikh, ctx.lang)]);
  return { t: 'meta', rows };
}

/** Blok alamat penerima. */
export function blokPenerima(d) {
  const ls = [];
  if (d.penerimaNama) ls.push({ text: d.penerimaNama, bold: true });
  if (d.penerimaJawatan) ls.push(...lines(d.penerimaJawatan));
  ls.push(...lines(d.penerimaAlamat));
  return ls.length ? { t: 'lines', lines: ls } : null;
}

/**
 * Tukar senarai perenggan kepada blok `para`, bernombor gaya surat rasmi Malaysia
 * (perenggan pertama tanpa nombor, seterusnya 2., 3., ...). Bahasa Inggeris: tanpa nombor.
 * Item boleh berupa string (perenggan) atau blok siap (dimasukkan terus).
 */
export function blokPerenggan(items, ctx, { bernombor = ctx.lang === 'ms', mula = 1 } = {}) {
  const out = [];
  let n = mula;
  for (const it of items) {
    if (it === null || it === undefined || it === '' || it === false) continue;
    if (typeof it === 'object') { out.push(it); continue; }
    const no = bernombor && n > 1 ? `${n}.` : undefined;
    out.push({ t: 'para', text: it, no });
    n++;
  }
  return out;
}

/** Baris yang hanya mengandungi `---` (3 sengkang atau lebih) dalam textarea = mula muka surat baharu. */
export const PEMISAH_HALAMAN = /^[ \t]*-{3,}[ \t]*$/m;

/**
 * Perenggan dari textarea (dipisah baris kosong). Baris `---` menghasilkan blok `pagebreak`
 * (kandungan selepasnya bermula di muka surat baharu).
 */
export function dariTeks(teks) {
  const bahagian = String(teks || '').replace(/\r/g, '').split(new RegExp(PEMISAH_HALAMAN.source, 'm'));
  const out = [];
  bahagian.forEach((b, i) => {
    if (i > 0 && out.length) out.push({ t: 'pagebreak' });
    out.push(...paragraphs(b));
  });
  return out;
}

/** Lampiran & s.k. */
export function blokLampiranSk(d, ctx) {
  const f = FRASA[ctx.lang];
  const out = [];
  const lamp = lines(d.lampiran);
  if (lamp.length) {
    out.push({ t: 'spacer', h: 6 });
    out.push({ t: 'para', text: `**${f.lampiran}:**` });
    out.push({ t: 'list', items: lamp, ordered: lamp.length > 1, indent: 0 });
  }
  const sk = lines(d.sk);
  if (sk.length) {
    out.push({ t: 'spacer', h: 6 });
    out.push({ t: 'para', text: `**${f.sk}**` });
    out.push({ t: 'list', items: sk, ordered: false, indent: 0, plain: true });
  }
  return out;
}

/**
 * Blok tandatangan standard: "Sekian, terima kasih." + "Yang benar," + tandatangan + nama/jawatan.
 * `label` menggantikan "Yang benar," (cth "Disediakan oleh:").
 */
export function blokTandatangan(ctx, { label, penutup = true, nama, jawatan, organisasi } = {}) {
  const f = FRASA[ctx.lang];
  const d = ctx.data;
  return {
    t: 'sign',
    closing: penutup ? [f.sekian] : [],
    label: label ?? f.yangBenar,
    // ctx.lh ialah kepala surat "berkesan" (lib/susun-atur.js → lhUntukSurat): imej yang
    // pengguna pilih untuk tidak dipapar sudah ditukar kepada null.
    image: ctx.lh.tandatangan || null,
    cop: ctx.lh.cop || null,
    nama: nama ?? d.ttdNama ?? '',
    jawatan: jawatan ?? d.ttdJawatan ?? '',
    organisasi: organisasi ?? (d.ttdSertaOrganisasi !== false ? ctx.lh.namaSyarikat : '')
  };
}

/**
 * Surat standard lengkap:
 *  meta → penerima → salam → tajuk → perenggan → penutup → tandatangan → lampiran/s.k. → tambahan
 */
export function suratStandard(ctx, { tajuk, perenggan = [], pembuka = true, bernombor, selepas = [], sebelumPenutup = [] }) {
  const d = ctx.data;
  const f = FRASA[ctx.lang];
  const items = [];
  if (pembuka && f.pembuka) items.push(f.pembuka);
  items.push(...perenggan);
  return [
    blokMeta(ctx, { rujTuan: d.rujukanTuan }),
    { t: 'spacer', h: 4 },
    blokPenerima(d),
    { t: 'spacer', h: 10 },
    d.salam ? { t: 'para', text: d.salam } : null,
    tajuk ? { t: 'title', text: upper(tajuk) } : null,
    ...blokPerenggan(items, ctx, { bernombor }),
    ...sebelumPenutup,
    { t: 'spacer', h: 4 },
    blokTandatangan(ctx),
    ...blokLampiranSk(d, ctx),
    ...selepas
  ].filter(Boolean);
}
