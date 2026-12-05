/**
 * Surat Rasmi — lib/form.js
 * Jana borang HTML dari definisi medan templat, dan baca nilainya semula.
 *
 * Definisi medan:
 *   { name, label, type, section?, required?, default?, placeholder?, help?, rows?,
 *     options?: [[nilai, label]], showIf?: (data, lang) => bool,
 *     columns?: [medan...] (untuk type 'repeat'), addLabel?, minRows? }
 * Jenis: text | textarea | date | time | number | select | checkbox | repeat
 * `default` boleh fungsi (lang) => nilai.
 */
import { esc } from './format.js';

export const resolveDefault = (f, lang) => (typeof f.default === 'function' ? f.default(lang) : f.default);

/** Nilai lalai untuk semua medan. */
export function defaultsFor(fields, lang) {
  const d = {};
  for (const f of fields) {
    const v = resolveDefault(f, lang);
    if (f.type === 'repeat') d[f.name] = Array.from({ length: f.minRows ?? 0 }, () => ({}));
    else if (v !== undefined) d[f.name] = v;
    else d[f.name] = f.type === 'checkbox' ? false : '';
  }
  return d;
}

/** Bila bahasa bertukar: medan yang masih bernilai lalai bahasa lama → tukar ke lalai bahasa baharu. */
export function swapLangDefaults(fields, data, from, to) {
  for (const f of fields) {
    if (typeof f.default !== 'function') continue;
    if (data[f.name] === f.default(from) || data[f.name] === '' || data[f.name] === undefined) data[f.name] = f.default(to);
  }
  return data;
}

function inputHtml(f, value, id, nameAttr) {
  const req = f.required ? ' required' : '';
  const ph = f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : '';
  const v = value ?? '';
  switch (f.type) {
    case 'textarea':
      return `<textarea id="${id}" name="${nameAttr}" rows="${f.rows || 3}"${ph}${req}>${esc(v)}</textarea>`;
    case 'select':
      return `<select id="${id}" name="${nameAttr}">${(f.options || []).map(([val, lab]) =>
        `<option value="${esc(val)}"${String(v) === String(val) ? ' selected' : ''}>${esc(lab)}</option>`).join('')}</select>`;
    case 'checkbox':
      return `<input type="checkbox" id="${id}" name="${nameAttr}"${v ? ' checked' : ''}>`;
    case 'number':
      return `<input type="number" inputmode="decimal" id="${id}" name="${nameAttr}" value="${esc(v)}"${f.min !== undefined ? ` min="${f.min}"` : ''}${f.step ? ` step="${f.step}"` : ''}${ph}${req}>`;
    default:
      return `<input type="${f.type || 'text'}" id="${id}" name="${nameAttr}" value="${esc(v)}"${ph}${req}>`;
  }
}

function fieldHtml(f, data, lang) {
  const id = `sr-f-${f.name}`;
  const hidden = f.showIf && !f.showIf(data, lang);
  const attrs = `class="sr-field sr-field--${f.type || 'text'}" data-field="${esc(f.name)}"${hidden ? ' hidden' : ''}`;
  const help = f.help ? `<small class="sr-field__help">${esc(f.help)}</small>` : '';
  if (f.type === 'checkbox') {
    return `<div ${attrs}><label class="sr-check">${inputHtml(f, data[f.name], id, f.name)}<span>${esc(f.label)}</span></label>${help}</div>`;
  }
  if (f.type === 'repeat') {
    const rows = Array.isArray(data[f.name]) ? data[f.name] : [];
    return `<div ${attrs}><span class="sr-field__label">${esc(f.label)}</span>${help}
      <ol class="sr-repeat" data-repeat="${esc(f.name)}">${rows.map((r, i) => repeatRowHtml(f, r, i)).join('')}</ol>
      <button type="button" class="kp-btn kp-btn--ghost sr-repeat__add" data-add="${esc(f.name)}">+ ${esc(f.addLabel || 'Tambah')}</button></div>`;
  }
  return `<div ${attrs}><label class="sr-field__label" for="${id}">${esc(f.label)}${f.required ? ' <span class="sr-req">*</span>' : ''}</label>
    ${inputHtml(f, data[f.name], id, f.name)}${help}</div>`;
}

export function repeatRowHtml(f, row, i) {
  return `<li class="sr-repeat__row" data-index="${i}">
    <div class="sr-repeat__head"><span>#${i + 1}</span><button type="button" class="sr-icon-btn" data-remove="${esc(f.name)}" data-index="${i}" aria-label="Buang baris">✕</button></div>
    ${f.columns.map((c) => {
      const id = `sr-f-${f.name}-${i}-${c.name}`;
      return `<div class="sr-field"><label class="sr-field__label" for="${id}">${esc(c.label)}</label>${inputHtml(c, row?.[c.name], id, `${f.name}.${i}.${c.name}`)}</div>`;
    }).join('')}
  </li>`;
}

/** Render semua medan, dikumpul ikut `section`. */
export function renderFields(fields, data, lang) {
  const groups = [];
  for (const f of fields) {
    const s = f.section || 'Butiran';
    let g = groups.find((x) => x.s === s);
    if (!g) groups.push((g = { s, items: [] }));
    g.items.push(f);
  }
  return groups.map((g) => `<fieldset class="sr-fieldset"><legend>${esc(g.s)}</legend>${g.items.map((f) => fieldHtml(f, data, lang)).join('')}</fieldset>`).join('');
}

/** Baca nilai borang ke objek data. */
export function readForm(form, fields) {
  const data = {};
  for (const f of fields) {
    if (f.type === 'repeat') {
      const rows = [];
      form.querySelectorAll(`[data-repeat="${CSS.escape(f.name)}"] > .sr-repeat__row`).forEach((li) => {
        const i = li.dataset.index; const r = {};
        for (const c of f.columns) {
          const el = form.elements[`${f.name}.${i}.${c.name}`];
          r[c.name] = el ? el.value : '';
        }
        rows.push(r);
      });
      data[f.name] = rows;
      continue;
    }
    const el = form.elements[f.name];
    if (!el) continue;
    data[f.name] = f.type === 'checkbox' ? el.checked : el.value;
  }
  return data;
}

/** Kemas kini keterlihatan medan bersyarat (showIf). */
export function applyVisibility(form, fields, data, lang) {
  for (const f of fields) {
    if (!f.showIf) continue;
    const el = form.querySelector(`[data-field="${CSS.escape(f.name)}"]`);
    if (el) el.hidden = !f.showIf(data, lang);
  }
}

/** Semak medan wajib yang kelihatan. Pulangkan senarai label yang kosong. */
export function missingRequired(fields, data, lang) {
  return fields.filter((f) => f.required && !(f.showIf && !f.showIf(data, lang)) && !String(data[f.name] ?? '').trim()).map((f) => f.label);
}
