#!/usr/bin/env node
/**
 * KeraniPro — scripts/build.mjs
 * Jalankan: node scripts/build.mjs        (tulis perubahan)
 *           node scripts/build.mjs --check (gagal jika fail belum dijana semula)
 *
 * 1. Menu utama (index.html, antara TOOLS:START/END) dijana daripada tools/<modul>/tool.json.
 * 2. Senarai PRECACHE + CACHE_VERSION dalam service-worker.js dijana daripada semua fail yang dihidangkan.
 * 3. Semak setiap tools/<modul>/index.html memuatkan shared/pwa.js.
 * Tiada kebergantungan luar (Node 18+).
 */
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const CHECK = process.argv.includes('--check');
const warnings = [];
const changed = [];

const read = (p) => readFileSync(join(ROOT, p), 'utf8');
function write(p, content) {
  if (read(p) === content) return;
  changed.push(p);
  if (!CHECK) writeFileSync(join(ROOT, p), content);
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------- 1. Menu ----------
const toolsDir = join(ROOT, 'tools');
const tools = readdirSync(toolsDir)
  .filter((d) => statSync(join(toolsDir, d)).isDirectory() && existsSync(join(toolsDir, d, 'index.html')))
  .map((d) => {
    const metaPath = join(toolsDir, d, 'tool.json');
    let meta = {};
    if (existsSync(metaPath)) meta = JSON.parse(readFileSync(metaPath, 'utf8'));
    else warnings.push(`tools/${d}/tool.json tiada — guna nilai lalai.`);
    if (meta.tersembunyi) return null;
    return {
      folder: d,
      nama: meta.nama || d.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      ikon: meta.ikon || '🛠️',
      keterangan: meta.keterangan || '',
      susunan: meta.susunan ?? 999
    };
  })
  .filter(Boolean)
  .sort((a, b) => a.susunan - b.susunan || a.nama.localeCompare(b.nama));

const cards = tools.map((t) => `      <li><a class="kp-card" href="tools/${t.folder}/index.html">
        <span class="kp-card__icon" aria-hidden="true">${esc(t.ikon)}</span>
        <span class="kp-card__name">${esc(t.nama)}</span>
        <span class="kp-card__desc">${esc(t.keterangan)}</span>
      </a></li>`).join('\n');

let index = read('index.html');
const menuRe = /(<!-- TOOLS:START[^>]*-->)[\s\S]*?(\n[ \t]*<!-- TOOLS:END -->)/;
if (!menuRe.test(index)) throw new Error('index.html: penanda TOOLS:START / TOOLS:END tiada.');
index = index.replace(menuRe, (_, a, b) => `${a}\n${cards}${b}`);
write('index.html', index);

// ---------- 3. Semak pwa.js ----------
for (const t of tools) {
  const html = read(`tools/${t.folder}/index.html`);
  if (!html.includes('shared/pwa.js')) warnings.push(`tools/${t.folder}/index.html tidak memuatkan ../../shared/pwa.js (kemas kini automatik tidak aktif di halaman itu).`);
}

// ---------- 2. Precache ----------
const EXCLUDE_DIRS = new Set(['.git', '.github', 'scripts', 'node_modules', 'tests', 'test']);
const EXCLUDE_FILE = (name) =>
  /\.(md|test\.m?js|spec\.m?js)$/i.test(name) ||
  /^(LICENSE|OFL)/i.test(name) || /-LICENSE\.txt$/i.test(name) ||
  ['service-worker.js', '_headers', '_redirects', '.nojekyll', '.gitignore', 'package.json', 'package-lock.json', 'tool.json'].includes(name) ||
  name.startsWith('.');

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) { if (!EXCLUDE_DIRS.has(name) && !name.startsWith('.')) out.push(...walk(full)); }
    else if (!EXCLUDE_FILE(name)) out.push(full);
  }
  return out;
}
const files = walk(ROOT).map((f) => relative(ROOT, f).split(sep).join('/'));
// index.html di atas mungkin belum ditulis (mod --check) — guna kandungan baharu untuk hash.
const hash = createHash('sha256');
for (const f of files) {
  hash.update(f + '\0');
  hash.update(f === 'index.html' ? index : readFileSync(join(ROOT, f)));
  hash.update('\0');
}
const version = hash.digest('hex').slice(0, 12);
const list = ['./', ...files.map((f) => `./${f}`)];
const block = `// PRECACHE:START\nconst CACHE_VERSION = '${version}';\nconst SHELL = [\n${list.map((f) => `  '${f}'`).join(',\n')}\n];\n// PRECACHE:END`;

let sw = read('service-worker.js');
const swRe = /\/\/ PRECACHE:START[\s\S]*?\/\/ PRECACHE:END/;
if (!swRe.test(sw)) throw new Error('service-worker.js: penanda PRECACHE:START / PRECACHE:END tiada.');
write('service-worker.js', sw.replace(swRe, block));

// ---------- Laporan ----------
console.log(`Modul dalam menu: ${tools.map((t) => t.nama).join(', ')}`);
console.log(`Fail precache: ${list.length}, CACHE_VERSION: ${version}`);
for (const w of warnings) console.warn(`AMARAN: ${w}`);
if (CHECK && changed.length) {
  console.error(`Fail belum dijana semula: ${changed.join(', ')}. Jalankan: node scripts/build.mjs`);
  process.exit(1);
}
console.log(changed.length ? `${CHECK ? 'Perlu dikemas kini' : 'Dikemas kini'}: ${changed.join(', ')}` : 'Tiada perubahan.');
