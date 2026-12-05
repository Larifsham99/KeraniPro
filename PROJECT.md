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
│   ├── surat-rasmi/      index.html (placeholder)
│   ├── invois/           index.html, app.js, kira.js, pdf.js, style.css, vendor/ (pdfmake), tests/
│   ├── pdf-tools/        index.html (placeholder)
│   ├── ubat-pdf/         index.html (placeholder)
│   └── sijil/            index.html (placeholder)
└── PROJECT.md            Fail ini
```

## Status modul

| Modul | Folder | Status |
|---|---|---|
| Shell PWA (menu, manifest, SW, storage, letterhead) | `/` & `/shared` | ✅ Siap |
| Surat Rasmi | `tools/surat-rasmi` | ⏳ Belum dibina |
| Invois | `tools/invois` | ✅ Siap |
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
                                    //   namaPenandatangan, jawatanPenandatangan, logo, cop, tandatangan }
await saveLetterhead({ namaSyarikat: 'ABC Sdn Bhd' });           // gabung separa
await setImage('logo', await fileToBase64(file));                 // 'logo' | 'cop' | 'tandatangan'
```
Pintasan: `getLogo/setLogo`, `getCop/setCop`, `getTandatangan/setTandatangan`,
`getCompanyName/setCompanyName`, `removeImage`. Imej = data URL base64.

## Modul Invois (`tools/invois`)

- `kira.js` — logik tulen (tiada DOM): pengiraan dalam sen, jumlah dalam perkataan BM, format, no. telefon wa.me.
  Ujian: `node --test tools/invois/tests/kira.test.mjs`.
- `pdf.js` — pdfmake (salinan tempatan `vendor/`, fon Roboto dibenamkan via `vfs_fonts.js`), dimuat secara malas.
- `app.js` — UI berasaskan hash: `#baharu`, `#edit/<id>`, `#salin/<id>`, `#lihat/<id>`, `#senarai`, `#tetapan`.
- Storan: store `invois` (id = `INV-TAHUN-0001`, `jenis: 'invois'`); store `tetapan` → `invois-kiraan`
  (pembilang ikut tahun, nombor diperuntuk semasa simpan pertama), `invois-pelanggan`, `invois-lalai`.
- Tab Tetapan modul ini menulis kepala surat kongsi melalui `shared/letterhead.js`.
- Fail modul belum disenaraikan dalam `SHELL` service worker; ia dicache semasa lawatan pertama (runtime cache).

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
