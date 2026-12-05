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
├── service-worker.js     Cache shell offline (naikkan CACHE_VERSION bila fail berubah)
├── _headers              Header HTTP untuk Cloudflare Pages / Netlify
├── icons/                Ikon app (svg + png 192/512 + maskable + apple-touch)
├── shared/
│   ├── letterhead.js     Logo, nama syarikat, cop, tandatangan (guna semula semua modul)
│   ├── storage.js        Wrapper IndexedDB (save, get, getAll, remove/del, clear)
│   └── styles.css        Gaya kongsi + pemboleh ubah warna
├── tools/
│   ├── surat-rasmi/      Modul surat rasmi (lihat "Modul: Surat Rasmi" di bawah)
│   ├── invois/           index.html (placeholder)
│   ├── pdf-tools/        index.html (placeholder)
│   ├── ubat-pdf/         index.html (placeholder)
│   └── sijil/            index.html (placeholder)
└── PROJECT.md            Fail ini
```

## Status modul

| Modul | Folder | Status |
|---|---|---|
| Shell PWA (menu, manifest, SW, storage, letterhead) | `/` & `/shared` | ✅ Siap |
| Surat Rasmi | `tools/surat-rasmi` | ✅ Siap |
| Invois | `tools/invois` | ⏳ Belum dibina |
| Alat PDF | `tools/pdf-tools` | ⏳ Belum dibina |
| Ubat PDF | `tools/ubat-pdf` | ⏳ Belum dibina |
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
                                    //   gambarKepala, logo, cop, tandatangan, susunAtur }
await saveLetterhead({ namaSyarikat: 'ABC Sdn Bhd' });           // gabung separa
await setImage('logo', await fileToBase64(file));                 // 'gambarKepala' | 'logo' | 'cop' | 'tandatangan'
```
Pintasan: `getLogo/setLogo`, `getCop/setCop`, `getTandatangan/setTandatangan`, `getGambarKepala/setGambarKepala`,
`getCompanyName/setCompanyName`, `removeImage`. Imej = data URL base64.
`gambarKepala` = kepala surat siap reka (banner, pilihan). `susunAtur` = kedudukan/saiz/papar lalai setiap imej
(`{ kepala, logo, tandatangan, cop }`, null = lalai) — skema & pengiraan dalam `tools/surat-rasmi/lib/susun-atur.js`;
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
│   ├── susun-atur.js   Kedudukan/saiz/papar imej (banner, logo, tandatangan, cop) — geometri dikongsi HTML & PDF
│   └── format.js       Tarikh/masa BM & EN, RM, **tebal**
└── vendor/             pdfmake 0.2.x (MIT) + fon Arimo subset Latin (OFL) — offline
```

- **Tambah templat baharu:** cipta `templates/<id>.js` (eksport `{ id, kod, nama, ikon, keterangan, bahasa, fields, tajukRingkas, build(ctx) }`)
  dan daftar dalam `templates/index.js`. `build` pulangkan senarai blok (rujuk komen atas `lib/compose.js`) — tiada HTML/PDF dalam templat.
- **Medan kongsi** (bahasa, tarikh, kod/rujukan, penandatangan, tandatangan/cop) ditambah oleh `app.js` untuk semua templat.
- **Storan:** surat dalam store `surat-rasmi` (`{ templat, bahasa, data, rujukan, rujukanAuto, tajuk, status: 'draf'|'dijana' }`).
  Pembilang rujukan dalam store `tetapan`, id `surat-rasmi:rujukan:<KOD>:<TAHUN>`; kod terakhir per templat: `surat-rasmi:kod:<templat>`.
  Nombor diambil hanya bila simpan/jana PDF (pratonton hanya "intip").
- **Kepala surat:** tab "Kepala Surat" dalam modul ini ialah UI untuk `shared/letterhead.js` (data dikongsi semua modul),
  dengan kawalan kedudukan (anjakan X/Y dalam pt), saiz, jajaran dan "papar secara lalai" untuk setiap imej + pratonton langsung.
  Gambar kepala surat boleh lebar penuh halaman (tepi ke tepi) dan boleh menggantikan teks kepala surat.
- **Papar/sorok imej per surat:** medan `sertaGambarKepala`, `sertaLogo`, `sertaTandatangan`, `sertaCop` dalam data surat
  (lalai ikut `susunAtur.*.papar`). `lhUntukSurat(lh, data)` menghasilkan kepala surat "berkesan" yang dihantar ke templat & renderer.
- **Offline:** fail modul belum disenaraikan dalam `SHELL` service worker (sesi ini tidak menyentuh shell);
  ia di-cache semasa runtime (stale-while-revalidate) selepas dibuka sekali dalam talian. pdfmake & fon dipramuat
  semasa halaman dibuka. Bila shell dikemas kini kelak, tambah fail `tools/surat-rasmi/**` ke `SHELL` dan naikkan `CACHE_VERSION`.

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
  (+ `app.js`, `style.css` jika perlu). Path relatif ke shared: `../../shared/...`.
- **Library luar (pdf-lib, pdf.js, pdfmake/jsPDF):** utamakan salinan tempatan dalam
  `tools/<modul>/vendor/` atau `shared/vendor/` supaya berfungsi offline, dan tambah ke
  `SHELL` dalam `service-worker.js`.
- **Service worker:** setiap fail baharu yang perlu offline → tambah dalam `SHELL` dan
  naikkan `CACHE_VERSION`.
- **Commit:** gaya Conventional Commits (`feat(invois): ...`, `fix(shared): ...`, `chore: ...`).

## Uji secara tempatan

```bash
python3 -m http.server 8080
```
Buka http://localhost:8080 — service worker perlukan `localhost` atau HTTPS.
