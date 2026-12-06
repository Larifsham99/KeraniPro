# KeraniPro (oleh Mawar Ikhlas Digital)

> **Sesi akan datang — baca fail ini dulu sebelum mula, jangan minta penjelasan
> projek berulang, terus rujuk bahagian berkaitan sahaja.**

## Ringkasan

KeraniPro ialah PWA (app web, bukan native) untuk kegunaan kerani / pejabat kecil:
surat rasmi, invois, alat PDF, ubat PDF dan sijil. Semua data kekal dalam peranti
pengguna (IndexedDB) — **tiada server, tiada backend**. Boleh dipasang ("Add to Home
Screen") dan dibuka tanpa internet.

## Stack

| Perkara | Pilihan |
|---|---|
| UI | Static HTML + CSS + vanilla JS (ES modules). Alpine.js dibenarkan jika perlu ringan |
| Storan | IndexedDB melalui `shared/storage.js` sahaja |
| PDF — edit/gabung/pisah/tandatangan | pdf-lib |
| PDF — render/diagnosis | pdf.js |
| PDF — jana dokumen baharu | pdfmake atau jsPDF |
| Hosting | Cloudflare Pages / Netlify (repo private). Tiada langkah build — deploy folder root terus |

## Struktur folder

```
/
├── index.html            Menu utama (pilih tool)
├── manifest.json         Manifest PWA
├── service-worker.js     Cache offline — bahagian PRECACHE DIJANA, jangan edit tangan
├── _headers              Header HTTP untuk Cloudflare Pages / Netlify
├── .nojekyll             Matikan Jekyll di GitHub Pages
├── .github/workflows/deploy.yml  Semak PR & terbit selepas merge (lihat "Terbit & kemas kini automatik")
├── scripts/build.mjs     Jana menu + senarai cache offline + CACHE_VERSION
├── icons/                Ikon app (svg + png 192/512 + maskable + apple-touch)
├── shared/
│   ├── pwa.js            Daftar service worker + notis "Versi baharu tersedia" (WAJIB dimuat setiap halaman)
│   ├── letterhead.js     Logo, nama syarikat, cop, tandatangan (guna semula semua modul)
│   ├── storage.js        Wrapper IndexedDB (save, get, getAll, remove/del, clear)
│   └── styles.css        Gaya kongsi + pemboleh ubah warna
├── tools/
│   ├── <modul>/tool.json Nama, ikon, keterangan, susunan dalam menu (lihat bawah)
│   ├── surat-rasmi/      Modul surat rasmi (lihat "Modul: Surat Rasmi" di bawah)
│   ├── invois/           index.html, app.js, kira.js, pdf.js, style.css, vendor/ (pdfmake), tests/
│   ├── pdf-tools/        index.html (placeholder)
│   ├── ubat-pdf/         Modul Ubat PDF (lihat "Modul Ubat PDF" di bawah)
│   └── sijil/            index.html (placeholder)
├── CLAUDE.md             Ringkasan peraturan untuk sesi Claude (rujuk fail ini)
└── PROJECT.md            Fail ini
```

## Status modul

| Modul | Folder | Status |
|---|---|---|
| Shell PWA (menu, manifest, SW, storage, letterhead) | `/` & `/shared` | ✅ Siap |
| Surat Rasmi | `tools/surat-rasmi` | ✅ Siap |
| Invois | `tools/invois` | ✅ Siap |
| Alat PDF | `tools/pdf-tools` | ✅ Siap |
| Ubat PDF | `tools/ubat-pdf` | ✅ Siap |
| Sijil | `tools/sijil` | ⏳ Belum dibina |

Kemas kini jadual ini setiap kali modul siap.

## API kongsi

### `shared/storage.js`
```js
import { save, get, getAll, remove, clear, newId } from '../../shared/storage.js';
await save('invois', { id: 'INV-001', ... });   // id dijana jika tiada; tambah createdAt/updatedAt
await get('invois', 'INV-001');                  // undefined jika tiada
await getAll('invois');                          // []
await remove('invois', 'INV-001');               // alias: del
```
Store sedia ada: `letterhead`, `surat-rasmi`, `invois`, `pdf-tools`, `ubat-pdf`, `sijil`, `tetapan`.
Store baharu → tambah dalam `STORES` **dan** naikkan `DB_VERSION`.

### `shared/letterhead.js`
```js
import { getLetterhead, saveLetterhead, setImage, getImage, fileToBase64 } from '../../shared/letterhead.js';
const lh = await getLetterhead();   // { namaSyarikat, noPendaftaran, alamat, telefon, emel, laman,
                                    //   namaPenandatangan, jawatanPenandatangan,
                                    //   gambarKepala, gambarSambungan, logo, cop, tandatangan, susunAtur }
await saveLetterhead({ namaSyarikat: 'ABC Sdn Bhd' });           // gabung separa
await setImage('logo', await fileToBase64(file));                 // 'gambarKepala' | 'gambarSambungan' | 'logo' | 'cop' | 'tandatangan'
```
Pintasan: `getLogo/setLogo`, `getCop/setCop`, `getTandatangan/setTandatangan`, `getGambarKepala/setGambarKepala`,
`getCompanyName/setCompanyName`, `removeImage`. Imej = data URL base64.
`gambarKepala` = kepala surat siap reka (banner, pilihan). `gambarSambungan` = letterhead A4 untuk muka surat 2+ (pilihan).
`susunAtur` = kedudukan/saiz/papar lalai setiap imej (`{ kepala, logo, tandatangan, cop, margin, halaman2 }`, null = lalai) — skema & pengiraan dalam `tools/surat-rasmi/lib/susun-atur.js`;
modul lain (invois, sijil) boleh guna semula fail itu supaya imej diletak di tempat yang sama.

## Modul: Surat Rasmi (`tools/surat-rasmi`)

```
tools/surat-rasmi/
├── index.html, style.css, app.js   UI: tab Surat Baharu / Tersimpan / Kepala Surat (hash router #/...)
├── templates/                      SATU fail setiap templat + index.js (daftar)
│   └── permohonan, kebenaran, jemputan, pengesahan (BM/EN), tawaran (BM/EN), notis, kosong (BM/EN), minit
├── lib/
│   ├── compose.js      Blok binaan kongsi (suratStandard, blokTandatangan, medanPenerima, FRASA BM/EN)
│   ├── form.js         Borang dijana dari definisi medan (text/textarea/date/time/number/select/checkbox/repeat, showIf)
│   ├── render-html.js  Model blok → HTML pratonton (unit pt, fon sama dengan PDF)
│   ├── render-pdf.js   Model blok → pdfmake → PDF A4 (fon Arimo dibenamkan)
│   ├── rujukan.js      Nombor rujukan KOD/TAHUN/NNN (auto-increment)
│   ├── susun-atur.js   Kedudukan/saiz/papar imej, margin, halaman 2+ — geometri dikongsi HTML & PDF
│   └── format.js       Tarikh/masa BM & EN, RM, **tebal**
├── tests/              node --test (halaman 2+, pemisah muka surat)
└── vendor/             pdfmake 0.2.x (MIT) + fon Arimo subset Latin (OFL) — offline
```

- **Tambah templat baharu:** cipta `templates/<id>.js` (eksport `{ id, kod, nama, ikon, keterangan, bahasa, fields, tajukRingkas, build(ctx) }`)
  dan daftar dalam `templates/index.js`. `build` pulangkan senarai blok (rujuk komen atas `lib/compose.js`) — tiada HTML/PDF dalam templat.
- **Medan kongsi** (bahasa, tarikh, kod/rujukan, penandatangan, tandatangan/cop) ditambah oleh `app.js` untuk semua templat.
- **Storan:** surat dalam store `surat-rasmi` (`{ templat, bahasa, data, rujukan, rujukanAuto, tajuk, status: 'draf'|'dijana' }`).
  Pembilang rujukan dalam store `tetapan`, id `surat-rasmi:rujukan:<KOD>:<TAHUN>`; kod terakhir per templat: `surat-rasmi:kod:<templat>`.
  Nombor diambil hanya bila simpan/jana PDF (pratonton hanya "intip").
- **Kepala surat:** tab "Kepala Surat" dalam modul ini ialah UI untuk `shared/letterhead.js` (data dikongsi semua modul).
  Disusun ikut bahagian (`BAHAGIAN` dalam `app.js`: maklumat, kepala, halaman2, margin, logo, tandatangan, cop) — setiap
  bahagian `<details>` dengan status ringkas, cip navigasi melekat, dan klik pada pratonton (elemen `data-ks="<bahagian>"`)
  membuka bahagian berkaitan. Pautan terus: `#/kepala-surat/<bahagian>`. Pratonton contoh 2 muka surat.
  Gambar kepala surat ada 2 mod (`susunAtur.kepala.mod`): `banner` (di atas surat; boleh lebar penuh halaman) dan
  `halaman` (letterhead A4 penuh sebagai latar, teks ditindih). Kedua-dua mod boleh menggantikan teks kepala surat.
- **Margin surat:** `susunAtur.margin` = `{ atas, bawah, kiri, kanan }` dalam **mm** (lalai 14/18/20/20); `atas` untuk
  halaman 1 sahaja (`marginPt(lh)`, `contentW(lh)` dalam `lib/susun-atur.js`). Pratonton tab Kepala Surat melukis garis panduan.
- **Muka surat 2+:** `susunAtur.halaman2 = { letterhead: 'sama'|'lain'|'tiada', atas: mm }` (null = lalai; rekod lama ikut
  `kepala.semuaHalaman`). `halaman2(lh)` beri nilai berkesan, `latarHalaman2(lh)` beri imej latar. `lain` guna
  `gambarSambungan`. pdfmake hanya ada satu margin halaman → PDF guna margin atas halaman 2 dan anjak kandungan halaman 1
  dengan ruang (boleh negatif) di awal. Per surat: medan `letterheadHalaman2` ('' = ikut tetapan).
  Baris `---` dalam textarea perenggan (`dariTeks`) = blok `pagebreak`; pratonton memaparkan satu `<article>` setiap muka surat.
- **Papar/sorok imej per surat:** medan `sertaGambarKepala`, `sertaLogo`, `sertaTandatangan`, `sertaCop` dalam data surat
  (lalai ikut `susunAtur.*.papar`). `lhUntukSurat(lh, data)` menghasilkan kepala surat "berkesan" yang dihantar ke templat & renderer.
- **Offline:** semua fail modul di-precache secara automatik oleh `scripts/build.mjs` (lihat "Terbit & kemas kini automatik").

## Modul Invois (`tools/invois`)

- `kira.js` — logik tulen (tiada DOM): pengiraan dalam sen, jumlah dalam perkataan BM, format, no. telefon wa.me.
  Ujian: `node --test tools/invois/tests/kira.test.mjs`.
- `pdf.js` — pdfmake (salinan tempatan `vendor/`, fon Roboto dibenamkan via `vfs_fonts.js`), dimuat secara malas.
- `app.js` — UI berasaskan hash: `#baharu`, `#edit/<id>`, `#salin/<id>`, `#lihat/<id>`, `#senarai`, `#tetapan`.
- Storan: store `invois` (id = `INV-TAHUN-0001`, `jenis: 'invois'`); store `tetapan` → `invois-kiraan`
  (pembilang ikut tahun, nombor diperuntuk semasa simpan pertama), `invois-pelanggan`, `invois-lalai`.
- Tab Tetapan modul ini menulis kepala surat kongsi melalui `shared/letterhead.js`.
- **Offline:** semua fail modul di-precache secara automatik oleh `scripts/build.mjs`.

## Modul Alat PDF (`tools/pdf-tools`)

Untuk PDF **normal** (boleh dibuka). PDF rosak → modul Ubat PDF. Semua proses dalam pelayar — tiada fail dihantar ke server.

```
tools/pdf-tools/
├── index.html, style.css (prefix pt-), app.js   Penghala hash: # (menu) #gabung #pisah #susun #putar #gambar #mampat #tandatangan #watermark
├── views/<id>.js       Satu fail setiap sub-alat, eksport mount(bekas) → fungsi bersih. _asas.js = kerangka kongsi
│                       (muat naik → pratonton → tindakan → Proses + kemajuan → muat turun)
├── lib/ops.js          Operasi pdf-lib (gabung, pisah, susun, putar, gambarKePdf, letakImej, tambahWatermark, mampatImejPdf) — tiada DOM
├── lib/render.js       pdf.js: render halaman + thumbnail malas (IntersectionObserver, satu demi satu)
├── lib/ui.js           Zon muat naik, amaran fail >20MB, kemajuan, kad hasil/ZIP, susun seret (pointer — sentuh OK), sejarah
├── lib/halaman.js      Logik tulen: julat halaman "1-3, 5", saiz fail, nama fail hasil
├── lib/geometri.js     Koordinat visual ↔ PDF (ambil kira /Rotate & CropBox), grid gambar
├── lib/zip.js          Penulis ZIP "store" ringkas (tiada kebergantungan)
├── vendor/             pdf-lib 1.17.1 (ESM, MIT) + pdf.js 4.10.38 legacy (Apache-2.0) — offline
└── tests/              node --test tools/pdf-tools/tests/*.test.mjs
```

- **Tandatangan/cop & tera air** ambil imej dari `shared/letterhead.js` (tandatangan/cop; logo/cop untuk tera air); imej baharu boleh disimpan semula ke kepala surat.
- **Mampat:** kod semula imej JPEG/Flate (8-bit RGB/Gray) melalui kanvas, ganti hanya jika lebih kecil; mod "rasterkan" render setiap halaman jadi JPEG.
- **Storan:** store `pdf-tools` hanya simpan rekod sejarah (`jenis: 'sejarah'`, metadata — maks 30), **bukan** kandungan fail.
- Tambah sub-alat baharu: cipta `views/<id>.js` + daftar dalam `ALAT` (`app.js`).

## Modul Ubat PDF (`tools/ubat-pdf`)

Untuk PDF **bermasalah** (tak boleh dibuka di sesetengah peranti). Aliran: muat naik → diagnosis automatik →
cadangan mod (pengguna boleh tukar) → proses dengan kemajuan → muat turun + banding saiz. Semua dalam pelayar.

```
tools/ubat-pdf/
├── index.html, style.css (prefix up-), app.js   UI satu halaman (langkah 1–3 + kad hasil + sejarah)
├── lib/periksa.js    Semakan bait tulen: jenis fail sebenar (ZIP/JPEG/HTML…), header %PDF, %%EOF, startxref sah, formatSaiz
├── lib/diagnosis.js  Logik tulen: fakta → senarai isu BM mudah (teruk/amaran/info) + mod dibenar + cadangan; tetapan ratakan/mampat, had kanvas, anggaran saiz
├── lib/struktur.js   pdf-lib: penyulitan, bil. halaman, fon tak dibenam (abai 14 fon standard), borang/XFA; baikiRingan() = tulis semula (xref klasik, tanpa object stream)
├── lib/render.js     pdf.js (pelayar): buka + kata laluan, semak halaman, ratakan() halaman demi halaman → JPEG → PDF pdf-lib
└── tests/            node --test tools/ubat-pdf/tests/*.test.mjs
```

- **Vendor:** guna semula pdf-lib & pdf.js dalam `tools/pdf-tools/vendor/` (tidak disalin — elak 2 MB precache berganda).
  Jika Alat PDF menukar/memindah vendor, kemas kini import dalam `lib/struktur.js` & `lib/render.js`. jsPDF tidak digunakan — pdf-lib cukup.
- **Kata laluan:** pdf.js membuka fail dengan kata laluan pengguna (tidak disimpan); hasil Ratakan tiada kata laluan.
  Mod Ringan dimatikan untuk fail disulitkan (pdf-lib tak boleh nyahsulit).
- **Mampat:** `tetapanRatakan('tiada'|'sederhana'|'maksimum')` = 150/120/96 dpi, JPEG 0.85/0.7/0.55. Anggaran saiz dari render halaman contoh (pertama/tengah/akhir).
- **Hasil disemak** semula dengan pdf.js sebelum dipaparkan; kegagalan dilaporkan dengan jujur.
- **Storan:** store `ubat-pdf` — sejarah sahaja (`jenis: 'sejarah'`, metadata, maks 30), bukan kandungan fail.

## Konvensyen kod

- **Bahasa UI = Bahasa Melayu.** Teks butang, label, mesej ralat dalam BM.
  Komen kod boleh BM atau Inggeris.
- **JS:** vanilla ES modules (`<script type="module">`), tiada bundler. `camelCase` untuk
  fungsi/pemboleh ubah, `UPPER_SNAKE_CASE` untuk pemalar. Nama fungsi dalam bentuk
  kata kerja (`saveInvois`, `janaPdfSurat`). Medan data boleh dalam BM (`namaSyarikat`).
- **Storan:** jangan panggil `indexedDB` terus dalam modul — guna `shared/storage.js`.
  Kepala surat/logo/cop/tandatangan — guna `shared/letterhead.js`.
- **CSS:** guna pemboleh ubah dalam `:root` (`--kp-*`). Kelas berprefix `kp-` gaya BEM
  ringkas (`kp-card__name`, `kp-btn--secondary`). Gaya khusus modul letak dalam
  `tools/<modul>/style.css` dengan prefix modul (cth `inv-`, `sr-`).
- **Fail modul:** setiap modul dalam `tools/<modul>/` dengan sekurang-kurangnya `index.html`
  dan `tool.json` (+ `app.js`, `style.css` jika perlu). Path relatif ke shared: `../../shared/...`.
  `index.html` modul WAJIB ada `<script type="module" src="../../shared/pwa.js"></script>`.
- **Ujian modul:** letak dalam `tools/<modul>/tests/*.test.mjs` (`node --test`). Ia dijalankan
  automatik pada setiap PR dan sebelum terbit — ujian gagal = tidak diterbitkan.
- **Library luar (pdf-lib, pdf.js, pdfmake/jsPDF):** utamakan salinan tempatan dalam
  `tools/<modul>/vendor/` atau `shared/vendor/` supaya berfungsi offline (di-precache automatik).
- **Service worker:** JANGAN edit senarai `SHELL` / `CACHE_VERSION` dengan tangan — dijana oleh
  `node scripts/build.mjs`. Fail dalam `tests/`, `*.md`, lesen dan `tool.json` tidak di-precache.
- **Commit:** gaya Conventional Commits (`feat(invois): ...`, `fix(shared): ...`, `chore: ...`).

## Terbit & kemas kini automatik

App dihidangkan oleh **GitHub Pages** dari branch **`claude/loving-gates-3o7ixx`**
(https://larifsham99.github.io/keranipro/). Aliran:

1. Sesi/pembangun push ke branch sendiri (`claude/**`) dan buka **pull request** ke `claude/loving-gates-3o7ixx`.
   Push ke branch sesi **tidak** diterbitkan.
2. GitHub Action `.github/workflows/deploy.yml`, job **semak**: untuk setiap PR (dan push ke `claude/**`), jalankan
   ujian modul + `node scripts/build.mjs`. Tiada apa digabung atau diterbitkan.
3. Selepas PR di-**merge**, job **terbit** berjalan pada `claude/loving-gates-3o7ixx`: ujian → `node scripts/build.mjs`
   → commit hasil jana jika berubah → minta Pages bina semula. Boleh juga dijalankan manual (tab Actions →
   "Semak & terbit KeraniPro" → Run workflow).
4. `scripts/build.mjs`:
   - Menu utama (`index.html`, antara `<!-- TOOLS:START -->` dan `<!-- TOOLS:END -->`) dijana daripada
     `tools/*/tool.json` → **modul baharu muncul dalam menu secara automatik**.
   - Senarai precache + `CACHE_VERSION` (hash kandungan) dalam `service-worker.js` dijana semula →
     **sebarang perubahan fail = versi baharu**.
5. Di peranti pengguna, `shared/pwa.js` menyemak versi baharu (semasa dibuka, bila app kembali ke depan,
   setiap 30 minit). Service worker baharu mengambil alih serta-merta dan notis
   "Versi baharu KeraniPro tersedia — Muat semula" dipaparkan. Halaman yang dibuka selepas itu terus guna versi baharu.

**Tambah modul baharu:** cipta `tools/<modul>/index.html` (muatkan `../../shared/pwa.js`) + `tool.json`:
```json
{ "nama": "Nama Tool", "ikon": "🛠️", "keterangan": "Ayat ringkas", "susunan": 6 }
```
(`"tersembunyi": true` untuk sembunyikan dari menu.) Tidak perlu sentuh `index.html` root atau `service-worker.js`.

**Konflik gabungan:** jika dua branch mengubah baris sama (biasanya `PROJECT.md`), GitHub menandakan PR
"has conflicts". Betulkan dengan gabung `claude/loving-gates-3o7ixx` ke branch anda, selesaikan konflik, push semula.
Untuk elak: kemas kini hanya bahagian modul sendiri dalam `PROJECT.md`.

Sebelum push (pilihan, Action akan buat juga): `node scripts/build.mjs`.

## Uji secara tempatan

```bash
python3 -m http.server 8080
```
Buka http://localhost:8080 — service worker perlukan `localhost` atau HTTPS.
