/**
 * Surat Rasmi — lib/render-html.js
 * Render model blok (lib/compose.js) kepada HTML untuk pratonton.
 * Ukuran dalam `pt` supaya sepadan dengan PDF (lib/render-pdf.js).
 */
import { esc, parseInline, lines } from './format.js';

function inline(text) {
  return parseInline(text).map((s) => {
    const t = esc(s.text).replace(/\n/g, '<br>');
    return s.bold ? `<strong>${t}</strong>` : t;
  }).join('');
}

function lineText(l) {
  return typeof l === 'string' ? inline(l) : (l.bold ? `<strong>${esc(l.text)}</strong>` : esc(l.text));
}

export function renderLetterheadHtml(lh) {
  const info = [lh.noPendaftaran ? `(${lh.noPendaftaran})` : ''].filter(Boolean);
  const alamat = lines(lh.alamat).join(', ');
  const hubungi = [lh.telefon && `Tel: ${lh.telefon}`, lh.emel && `E-mel: ${lh.emel}`, lh.laman].filter(Boolean).join('  |  ');
  if (!lh.namaSyarikat && !lh.logo && !alamat) return '';
  return `<header class="sr-doc__lh">
    ${lh.logo ? `<img class="sr-doc__logo" src="${esc(lh.logo)}" alt="">` : ''}
    <div class="sr-doc__lh-text">
      ${lh.namaSyarikat ? `<div class="sr-doc__org">${esc(lh.namaSyarikat)} ${info.length ? `<span class="sr-doc__reg">${esc(info.join(' '))}</span>` : ''}</div>` : ''}
      ${alamat ? `<div>${esc(alamat)}</div>` : ''}
      ${hubungi ? `<div>${esc(hubungi)}</div>` : ''}
    </div>
  </header>`;
}

function signHtml(b) {
  return `<div class="sr-doc__sign">
    ${b.closing.map((c) => `<p>${inline(c)}</p>`).join('')}
    ${b.label ? `<p>${inline(b.label)}</p>` : ''}
    <div class="sr-doc__sign-img">
      ${b.image ? `<img src="${esc(b.image)}" alt="Tandatangan">` : ''}
      ${b.cop ? `<img class="sr-doc__cop" src="${esc(b.cop)}" alt="Cop">` : ''}
    </div>
    ${b.nama ? `<p><strong>(${esc(b.nama.toLocaleUpperCase('ms-MY'))})</strong></p>` : '<p>...................................</p>'}
    ${lines(b.jawatan).map((j) => `<p>${esc(j)}</p>`).join('')}
    ${b.organisasi ? `<p>${esc(b.organisasi)}</p>` : ''}
  </div>`;
}

function blockHtml(b) {
  switch (b.t) {
    case 'meta':
      return `<table class="sr-doc__meta">${b.rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>:</td><td>${inline(v)}</td></tr>`).join('')}</table>`;
    case 'lines':
      return `<div class="sr-doc__lines">${b.lines.map((l) => `<div>${lineText(l)}</div>`).join('')}</div>`;
    case 'title':
      return `<p class="sr-doc__title">${inline(b.text)}</p>`;
    case 'heading':
      return `<p class="sr-doc__heading">${inline(b.text)}</p>`;
    case 'para': {
      const style = [
        b.align && `text-align:${b.align}`,
        b.size && `font-size:${b.size}pt`,
        b.indent && `margin-left:${b.indent}pt`,
        b.italic && 'font-style:italic',
        b.bold && 'font-weight:700'
      ].filter(Boolean).join(';');
      if (b.no) return `<div class="sr-doc__para sr-doc__para--no" style="${style}"><span>${esc(b.no)}</span><div>${inline(b.text)}</div></div>`;
      return `<p class="sr-doc__para" style="${style}">${inline(b.text)}</p>`;
    }
    case 'kv':
      return `<table class="sr-doc__kv" style="margin-left:${b.indent || 0}pt">${b.rows.map(([k, v]) =>
        `<tr><td>${inline(k)}</td><td>:</td><td>${inline(v)}</td></tr>`).join('')}</table>`;
    case 'list': {
      const tag = b.ordered ? 'ol' : 'ul';
      return `<${tag} class="sr-doc__list${b.plain ? ' sr-doc__list--plain' : ''}" style="margin-left:${b.indent || 0}pt">${b.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${tag}>`;
    }
    case 'table':
      return `<table class="sr-doc__table"><thead><tr>${b.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
        <tbody>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    case 'sign':
      return signHtml(b);
    case 'signRow':
      return `<div class="sr-doc__sign-row">${b.items.map(signHtml).join('')}</div>`;
    case 'cut':
      return `<div class="sr-doc__cut"><span>${esc(b.text || '')}</span></div>`;
    case 'group':
      return `<div class="sr-doc__group">${b.blocks.filter(Boolean).map(blockHtml).join('')}</div>`;
    case 'spacer':
      return `<div style="height:${b.h || 6}pt"></div>`;
    case 'pagebreak':
      return '<hr class="sr-doc__pagebreak">';
    default:
      return '';
  }
}

/** Pulangkan HTML penuh satu halaman surat. */
export function renderHtml(blocks, lh) {
  return `<article class="sr-doc">${renderLetterheadHtml(lh)}${blocks.filter(Boolean).map(blockHtml).join('')}</article>`;
}
