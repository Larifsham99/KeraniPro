# KeraniPro — arahan untuk sesi Claude

Baca **PROJECT.md** dahulu (rujuk bahagian berkaitan sahaja). Jangan minta penjelasan projek berulang.

Peraturan penting:
- Bahasa UI = Bahasa Melayu.
- Storan hanya melalui `shared/storage.js`; kepala surat/logo/cop/tandatangan melalui `shared/letterhead.js`.
- Setiap modul: `tools/<modul>/index.html` + `tools/<modul>/tool.json`, dan `index.html` modul mesti memuatkan
  `<script type="module" src="../../shared/pwa.js"></script>`.
- JANGAN edit kad menu dalam `index.html` root atau senarai `SHELL`/`CACHE_VERSION` dalam `service-worker.js` —
  dijana oleh `node scripts/build.mjs`. Jalankan skrip itu sebelum commit.
- Push ke branch sesi (`claude/**`) TIDAK diterbitkan. Buka pull request ke `claude/loving-gates-3o7ixx`;
  `.github/workflows/deploy.yml` menyemak PR (ujian + build), dan hanya selepas PR di-merge app diterbitkan ke
  GitHub Pages. Ujian dalam `tools/<modul>/tests/*.test.mjs` mesti lulus.
- Dalam `PROJECT.md`, kemas kini hanya baris status modul anda dan bahagian modul anda sendiri (elak konflik).
