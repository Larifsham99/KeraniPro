/**
 * Surat Rasmi — lib/render-html.js
 * Render model blok (lib/compose.js) kepada HTML untuk pratonton.
 * Ukuran dalam `pt` supaya sepadan dengan PDF (lib/render-pdf.js).
 */
import { esc, parseInline, lines } from './format.js';
import { PAGE_W, PAGE_H, marginPt, geometriKepala, geometriTtd, latarHalaman2, atasHalaman2Pt } from './susun-atur.js';

/**
 * Imej bersaiz tepat (pt) dengan anjakan relatif x/y — sepadan dengan relativePosition pdfmake.
 * Semua imej berada di LAPISAN BAWAH (z-index:-1 dalam .sr-doc yang `isolation:isolate`), supaya teks
 * sentiasa di atas imej — sama seperti PDF, di mana imej dilukis dahulu dan teks selepasnya.
 */
function imgTag(url, w, h, { x = 0, y = 0, style = '', cls = '', alt = '', ks = '' } = {}) {
  const pos = `position:relative;z-index:-1;${x || y ? `left:${x}pt;top:${y}pt;` : ''}`;
  return `<img${cls ? ` class="${cls}"` : ''}${ks ? ` data-ks="${ks}"` : ''} src="${esc(url)}" alt="${esc(alt)}" style="width:${w}pt;height:${h}pt;${pos}${style}">`;
}

function inline(text) {
  return parseInline(text).map((s) => {
    const t = esc(s.text).replace(/\n/g, '<br>');
    return s.bold ? `<strong>${t}</strong>` : t;
  }).join('');
}

function lineText(l) {
  return typeof l === 'string' ? inline(l) : (l.bold ? `<strong>${esc(l.text)}</strong>` : esc(l.text));
}

/** Kepala surat (perlu `sediakanImej(lh)` dipanggil dahulu supaya ukuran imej diketahui). */
export function renderLetterheadHtml(lh) {
  const g = geometriKepala(lh);
  let html = '';
  if (g.latar) {
    // Letterhead A4 penuh di belakang teks (kedudukan mutlak dari bucu halaman).
    html += imgTag(g.latar.url, g.latar.w, g.latar.h, { cls: 'sr-doc__latar', alt: '', ks: 'kepala',
      style: 'position:absolute;left:0;top:0;z-index:-1;' });
  }
  if (g.banner) {
    const b = g.banner;
    if (b.penuh) {
      html += imgTag(b.url, b.w, b.h, { cls: 'sr-doc__banner--penuh', alt: 'Kepala surat', ks: 'kepala',
        style: `position:absolute;left:${b.left + b.x}pt;top:${b.y}pt;z-index:-1;` });
      if (b.ruang) html += `<div style="height:${b.ruang}pt"></div>`;
    } else {
      html += `<div class="sr-doc__banner">${imgTag(b.url, b.w, b.h, { x: b.x, y: b.y, alt: 'Kepala surat', ks: 'kepala', style: `margin-left:${b.left}pt;` })}</div>`;
    }
  }
  if (!g.teks) return html;
  const alamat = lines(lh.alamat).join(', ');
  const hubungi = [lh.telefon && `Tel: ${lh.telefon}`, lh.emel && `E-mel: ${lh.emel}`, lh.laman].filter(Boolean).join('  |  ');
  const L = g.logo;
  const jajar = L ? L.jajar : 'kiri';
  const text = `<div class="sr-doc__lh-text"${L && jajar !== 'tengah' ? ' style="padding-top:6pt"' : ''}>
      ${lh.namaSyarikat ? `<div class="sr-doc__org">${esc(lh.namaSyarikat)} ${lh.noPendaftaran ? `<span class="sr-doc__reg">(${esc(lh.noPendaftaran)})</span>` : ''}</div>` : ''}
      ${alamat ? `<div>${esc(alamat)}</div>` : ''}
      ${hubungi ? `<div>${esc(hubungi)}</div>` : ''}
    </div>`;
  const logo = L ? imgTag(L.url, L.w, L.h, { x: L.x, y: L.y, cls: 'sr-doc__logo', alt: 'Logo', ks: 'logo',
    style: jajar === 'tengah' ? `margin:0 0 4pt ${(g.cw - L.w) / 2}pt;display:block;` : '' }) : '';
  return html + `<header class="sr-doc__lh sr-doc__lh--${jajar}" data-ks="maklumat">${jajar === 'kanan' ? text + logo : logo + text}</header>`;
}

function signHtml(b, lh) {
  const g = geometriTtd(lh, b.image, b.cop);
  return `<div class="sr-doc__sign">
    ${b.closing.map((c) => `<p>${inline(c)}</p>`).join('')}
    ${b.label ? `<p>${inline(b.label)}</p>` : ''}
    ${g.sig || g.cop ? `<div class="sr-doc__sign-img">
      ${g.sig ? imgTag(g.sig.url, g.sig.w, g.sig.h, { x: g.sig.x, y: g.sig.y, alt: 'Tandatangan', ks: 'tandatangan' }) : ''}
      ${g.cop ? imgTag(g.cop.url, g.cop.w, g.cop.h, { x: g.cop.x, y: g.cop.y, alt: 'Cop', ks: 'cop', style: `margin-left:${g.cop.gap}pt;` }) : ''}
    </div>` : '<div style="height:40pt"></div>'}
    ${b.nama ? `<p><strong>(${esc(b.nama.toLocaleUpperCase('ms-MY'))})</strong></p>` : '<p>...................................</p>'}
    ${lines(b.jawatan).map((j) => `<p>${esc(j)}</p>`).join('')}
    ${b.organisasi ? `<p>${esc(b.organisasi)}</p>` : ''}
  </div>`;
}

function blockHtml(b, lh) {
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
      return signHtml(b, lh);
    case 'signRow':
      return `<div class="sr-doc__sign-row">${b.items.map((it) => signHtml(it, lh)).join('')}</div>`;
    case 'cut':
      return `<div class="sr-doc__cut"><span>${esc(b.text || '')}</span></div>`;
    case 'group':
      return `<div class="sr-doc__group">${b.blocks.filter(Boolean).map((x) => blockHtml(x, lh)).join('')}</div>`;
    case 'spacer':
      return `<div style="height:${b.h || 6}pt"></div>`;
    default:
      return '';
  }
}

/** Pecah senarai blok kepada muka surat pada setiap blok `pagebreak` (aras atas). */
export function pecahHalaman(blocks) {
  const pages = [[]];
  for (const b of blocks.filter(Boolean)) {
    if (b.t === 'pagebreak') pages.push([]);
    else pages[pages.length - 1].push(b);
  }
  return pages;
}

/** Latar muka surat 2+ (sama / letterhead lain / tiada). */
function latar2Html(lh) {
  const l = latarHalaman2(lh);
  if (!l) return '';
  return imgTag(l.url, l.w, l.h, { cls: 'sr-doc__latar', alt: '', ks: 'halaman2',
    style: `position:absolute;left:${l.left}pt;top:${l.top}pt;z-index:-1;` });
}

/**
 * HTML satu muka surat A4. `halaman` = nombor muka surat (1 = dengan kepala surat; 2+ = ikut tetapan halaman2).
 * Panggil `await sediakanImej(lh)` (susun-atur.js) dahulu.
 * `panduan: true` lukis garis putus-putus di sempadan margin (untuk melaras margin).
 */
export function renderHalaman(blocks, lh, { panduan = false, halaman = 1, jumlah = 1 } = {}) {
  const [l, t1, r, b] = marginPt(lh);
  const t = halaman > 1 ? atasHalaman2Pt(lh) : t1;
  const guide = panduan
    ? `<div class="sr-doc__panduan" data-ks="${halaman > 1 ? 'halaman2' : 'margin'}" style="left:${l}pt;top:${t}pt;width:${PAGE_W - l - r}pt;height:${PAGE_H - t - b}pt"></div>`
    : '';
  const no = jumlah > 1 ? `<div class="sr-doc__no" style="top:${PAGE_H - b + 20}pt">${halaman} / ${jumlah}</div>` : '';
  const kepala = halaman > 1 ? latar2Html(lh) : renderLetterheadHtml(lh);
  return `<article class="sr-doc" data-halaman="${halaman}" style="padding:${t}pt ${r}pt ${b}pt ${l}pt">${kepala}${blocks.filter(Boolean).map((x) => blockHtml(x, lh)).join('')}${guide}${no}</article>`;
}

/**
 * Pulangkan HTML surat penuh: satu <article> A4 bagi setiap muka surat yang dipisah dengan `pagebreak`.
 * (Limpahan teks automatik tidak dipecah dalam pratonton — PDF memecahnya.)
 */
export function renderHtml(blocks, lh, opts = {}) {
  const pages = pecahHalaman(blocks);
  return pages.map((p, i) => renderHalaman(p, lh, { ...opts, halaman: i + 1, jumlah: pages.length })).join('');
}
