/**
 * Surat Rasmi — lib/format.js
 * Pemformatan tarikh/masa/teks dalam Bahasa Melayu ('ms') dan Inggeris ('en').
 */

const BULAN = {
  ms: ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
};
const HARI = {
  ms: ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
};

/** Tarikh hari ini dalam bentuk YYYY-MM-DD (waktu tempatan). */
export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function parseISO(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** "2026-12-05" → "5 Disember 2026" / "5 December 2026". `hari` = sertakan nama hari. */
export function formatTarikh(iso, lang = 'ms', { hari = false } = {}) {
  const d = parseISO(iso);
  if (!d) return iso || '';
  const s = `${d.getDate()} ${BULAN[lang][d.getMonth()]} ${d.getFullYear()}`;
  if (!hari) return s;
  return lang === 'ms' ? `${s} (${HARI.ms[d.getDay()]})` : `${HARI.en[d.getDay()]}, ${s}`;
}

/** Tahun dari tarikh ISO (atau tahun semasa). */
export function tahunDari(iso) {
  return parseISO(iso)?.getFullYear() ?? new Date().getFullYear();
}

/** "14:30" → "2.30 petang" / "2:30 p.m." */
export function formatMasa(hhmm, lang = 'ms') {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ''));
  if (!m) return hhmm || '';
  const h = Number(m[1]); const min = m[2];
  const h12 = ((h + 11) % 12) + 1;
  if (lang === 'en') return `${h12}:${min} ${h < 12 ? 'a.m.' : 'p.m.'}`;
  let waktu = 'pagi';
  if (h >= 12 && h < 14) waktu = 'tengah hari';
  else if (h >= 14 && h < 19) waktu = 'petang';
  else if (h >= 19 || h < 5) waktu = 'malam';
  return `${h12}.${min} ${waktu}`;
}

/** Julat masa "8:00 pagi hingga 1.00 tengah hari". */
export function formatJulatMasa(mula, tamat, lang = 'ms') {
  if (!mula) return '';
  if (!tamat) return formatMasa(mula, lang);
  return `${formatMasa(mula, lang)} ${lang === 'ms' ? 'hingga' : 'to'} ${formatMasa(tamat, lang)}`;
}

/** Julat tarikh. */
export function formatJulatTarikh(mula, tamat, lang = 'ms', opts) {
  if (!mula) return '';
  if (!tamat || tamat === mula) return formatTarikh(mula, lang, opts);
  return `${formatTarikh(mula, lang, opts)} ${lang === 'ms' ? 'hingga' : 'to'} ${formatTarikh(tamat, lang, opts)}`;
}

/** Format nombor sebagai Ringgit: 3500 → "RM3,500.00". */
export function formatRM(n) {
  if (n === '' || n === null || n === undefined) return '';
  const v = Number(String(n).replace(/[^\d.-]/g, ''));
  if (!Number.isFinite(v)) return String(n);
  return 'RM' + v.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Pecah teks kepada baris bukan kosong. */
export function lines(text) {
  return String(text || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
}

/** Pecah teks kepada perenggan (dipisah baris kosong). Baris tunggal kekal sebagai "\n". */
export function paragraphs(text) {
  return String(text || '').replace(/\r/g, '').split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
}

/** Pecah teks dengan **tebal** kepada segmen [{text, bold}]. */
export function parseInline(text) {
  const out = [];
  // "****" muncul bila medan tebal kosong — buang.
  const parts = String(text ?? '').replace(/\*{4}/g, '').split(/(\*\*[^*]+\*\*)/g);
  for (const p of parts) {
    if (!p) continue;
    if (/^\*\*[^*]+\*\*$/.test(p)) out.push({ text: p.slice(2, -2), bold: true });
    else out.push({ text: p, bold: false });
  }
  return out;
}

/** Huruf besar (kekalkan undefined). */
export const upper = (s) => String(s ?? '').toLocaleUpperCase('ms-MY');

/** Escape HTML. */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Nama fail selamat. */
export function safeFilename(s) {
  return String(s || 'surat').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[\/]+/g, '-').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '').slice(0, 80) || 'surat';
}
