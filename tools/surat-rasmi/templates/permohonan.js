/** Templat 1 — Surat Permohonan (am). */
import { medanPenerima, medanTajuk, medanLampiran, suratStandard, dariTeks } from '../lib/compose.js';
import { formatTarikh } from '../lib/format.js';

export default {
  id: 'permohonan',
  kod: 'PMH',
  nama: 'Surat Permohonan',
  ikon: '📝',
  keterangan: 'Mohon kelulusan, peruntukan, tempat, pinjaman peralatan dan lain-lain.',
  bahasa: ['ms'],
  rujukanTuan: true,
  fields: [
    ...medanPenerima(),
    { ...medanTajuk('Permohonan ', 'cth: Permohonan Menggunakan Dewan Serbaguna'), section: 'Kandungan' },
    { section: 'Kandungan', name: 'perkara', label: 'Perkara yang dipohon', type: 'text', required: true,
      placeholder: 'cth: menggunakan Dewan Serbaguna bagi Program Hari Keluarga' },
    { section: 'Kandungan', name: 'tujuan', label: 'Tujuan / latar belakang', type: 'textarea', rows: 4,
      placeholder: 'Terangkan sebab permohonan. Baris kosong = perenggan baharu.' },
    { section: 'Kandungan', name: 'tarikhDiperlukan', label: 'Tarikh diperlukan (pilihan)', type: 'date' },
    { section: 'Kandungan', name: 'tarikhTamatDiperlukan', label: 'Hingga tarikh (pilihan)', type: 'date' },
    { section: 'Kandungan', name: 'butiran', label: 'Butiran tambahan (pilihan)', type: 'textarea', rows: 3,
      placeholder: 'Maklumat lain, cth bilangan peserta, anggaran kos.' },
    { section: 'Kandungan', name: 'pertimbangan', label: 'Ayat penutup', type: 'text',
      default: 'Kerjasama dan pertimbangan pihak tuan/puan amatlah kami hargai dan didahului dengan ucapan terima kasih.' },
    ...medanLampiran()
  ],
  tajukRingkas: (d) => d.tajuk,
  build(ctx) {
    const d = ctx.data;
    let ayatMohon = `Sukacita dimaklumkan bahawa pihak kami ingin memohon ${d.perkara || '...'}`;
    if (d.tarikhDiperlukan) {
      ayatMohon += d.tarikhTamatDiperlukan && d.tarikhTamatDiperlukan !== d.tarikhDiperlukan
        ? ` dari ${formatTarikh(d.tarikhDiperlukan)} hingga ${formatTarikh(d.tarikhTamatDiperlukan)}`
        : ` pada ${formatTarikh(d.tarikhDiperlukan, 'ms', { hari: true })}`;
    }
    ayatMohon += '.';
    return suratStandard(ctx, {
      tajuk: d.tajuk,
      perenggan: [ayatMohon, ...dariTeks(d.tujuan), ...dariTeks(d.butiran), d.pertimbangan]
    });
  }
};
