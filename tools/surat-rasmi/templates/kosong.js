/** Templat 7 — Surat Rasmi Kosong (templat bebas, semua medan manual). */
import { medanPenerima, medanLampiran, suratStandard, dariTeks } from '../lib/compose.js';

export default {
  id: 'kosong',
  kod: 'SR',
  nama: 'Surat Rasmi Kosong',
  ikon: '📄',
  keterangan: 'Templat bebas — tulis tajuk dan isi surat sendiri.',
  bahasa: ['ms', 'en'],
  rujukanTuan: true,
  fields: [
    ...medanPenerima({ wajib: false }),
    { section: 'Kandungan', name: 'tajuk', label: 'Tajuk surat', type: 'text', required: true },
    { section: 'Kandungan', name: 'isi', label: 'Isi surat', type: 'textarea', rows: 10, required: true,
      placeholder: 'Baris kosong = perenggan baharu. Guna **teks** untuk tebal.' },
    { section: 'Kandungan', name: 'pembuka', label: 'Mulakan dengan "Dengan hormatnya perkara di atas adalah dirujuk."', type: 'checkbox', default: true,
      showIf: (d, lang) => lang === 'ms' },
    { section: 'Kandungan', name: 'bernombor', label: 'Nomborkan perenggan (2., 3., ...)', type: 'checkbox', default: true },
    ...medanLampiran()
  ],
  tajukRingkas: (d) => d.tajuk,
  build(ctx) {
    const d = ctx.data;
    return suratStandard(ctx, {
      tajuk: d.tajuk,
      perenggan: dariTeks(d.isi),
      pembuka: ctx.lang === 'ms' && d.pembuka !== false,
      bernombor: d.bernombor !== false
    });
  }
};
