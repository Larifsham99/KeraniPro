/** Templat 2 — Surat Kebenaran (ibu bapa/penjaga untuk aktiviti) + keratan jawapan. */
import { FRASA, blokMeta, blokPerenggan, blokTandatangan, blokLampiranSk, medanLampiran, dariTeks } from '../lib/compose.js';
import { formatTarikh, formatJulatTarikh, formatJulatMasa, formatRM, lines, upper } from '../lib/format.js';

export default {
  id: 'kebenaran',
  kod: 'KBN',
  nama: 'Surat Kebenaran',
  ikon: '✅',
  keterangan: 'Mohon kebenaran ibu bapa/penjaga untuk aktiviti, lawatan atau program — dengan keratan jawapan.',
  bahasa: ['ms'],
  fields: [
    { section: 'Pelajar / peserta', name: 'namaPelajar', label: 'Nama pelajar/peserta', type: 'text',
      placeholder: 'Kosongkan untuk surat umum (diisi tangan)' },
    { section: 'Pelajar / peserta', name: 'kelas', label: 'Kelas / kumpulan (pilihan)', type: 'text', placeholder: 'cth: 4 Bestari' },
    { section: 'Aktiviti', name: 'aktiviti', label: 'Nama aktiviti', type: 'text', required: true,
      placeholder: 'cth: Lawatan Sambil Belajar ke Muzium Negara' },
    { section: 'Aktiviti', name: 'penganjur', label: 'Penganjur (pilihan)', type: 'text', placeholder: 'cth: Kelab Sejarah' },
    { section: 'Aktiviti', name: 'tarikhMula', label: 'Tarikh aktiviti', type: 'date', required: true },
    { section: 'Aktiviti', name: 'tarikhTamat', label: 'Tarikh tamat (jika lebih sehari)', type: 'date' },
    { section: 'Aktiviti', name: 'masaMula', label: 'Masa mula', type: 'time' },
    { section: 'Aktiviti', name: 'masaTamat', label: 'Masa tamat', type: 'time' },
    { section: 'Aktiviti', name: 'tempat', label: 'Tempat', type: 'text', required: true },
    { section: 'Aktiviti', name: 'pengangkutan', label: 'Pengangkutan (pilihan)', type: 'text', placeholder: 'cth: Bas sekolah' },
    { section: 'Aktiviti', name: 'bayaran', label: 'Bayaran (RM, pilihan)', type: 'number', min: 0, step: '0.01' },
    { section: 'Aktiviti', name: 'bawa', label: 'Perkara yang perlu dibawa (pilihan)', type: 'textarea', rows: 3,
      placeholder: 'Satu item setiap baris' },
    { section: 'Aktiviti', name: 'catatan', label: 'Maklumat tambahan (pilihan)', type: 'textarea', rows: 3 },
    { section: 'Jawapan', name: 'tarikhAkhir', label: 'Tarikh akhir hantar keratan jawapan', type: 'date' },
    { section: 'Jawapan', name: 'hubungi', label: 'Pegawai untuk dihubungi (pilihan)', type: 'text',
      placeholder: 'cth: Cikgu Aminah (012-345 6789)' },
    { section: 'Jawapan', name: 'keratan', label: 'Sertakan keratan jawapan', type: 'checkbox', default: true },
    ...medanLampiran()
  ],
  tajukRingkas: (d) => `Kebenaran: ${d.aktiviti || ''}`,
  build(ctx) {
    const d = ctx.data;
    const f = FRASA.ms;
    const tarikh = formatJulatTarikh(d.tarikhMula, d.tarikhTamat, 'ms', { hari: true });
    const butiran = [
      ['Aktiviti', d.aktiviti],
      d.penganjur && ['Penganjur', d.penganjur],
      ['Tarikh', tarikh],
      d.masaMula && ['Masa', formatJulatMasa(d.masaMula, d.masaTamat)],
      ['Tempat', d.tempat],
      d.pengangkutan && ['Pengangkutan', d.pengangkutan],
      d.bayaran && ['Bayaran', formatRM(d.bayaran)]
    ].filter(Boolean);
    const bawa = lines(d.bawa);
    const anak = d.namaPelajar ? `anak/jagaan tuan/puan, **${upper(d.namaPelajar)}**${d.kelas ? ` (${d.kelas})` : ''},` : 'anak/jagaan tuan/puan';
    const perenggan = [
      `Dengan hormatnya saya diarah merujuk perkara di atas.`,
      `Sukacita dimaklumkan bahawa pihak kami akan mengadakan ${d.aktiviti || '...'} seperti butiran berikut:`,
      { t: 'kv', rows: butiran, indent: 28 },
      `Sehubungan itu, pihak kami memohon kebenaran tuan/puan untuk membenarkan ${anak} menyertai aktiviti tersebut.`,
      bawa.length ? 'Peserta dikehendaki membawa perkara berikut:' : null,
      bawa.length ? { t: 'list', items: bawa, ordered: true, indent: 28 } : null,
      ...dariTeks(d.catatan),
      d.keratan !== false
        ? `Tuan/puan diminta melengkapkan keratan jawapan di bawah dan mengembalikannya${d.tarikhAkhir ? ` sebelum **${formatTarikh(d.tarikhAkhir)}**` : ''}.${d.hubungi ? ` Sebarang pertanyaan, sila hubungi ${d.hubungi}.` : ''}`
        : (d.hubungi ? `Sebarang pertanyaan, sila hubungi ${d.hubungi}.` : null),
      'Kerjasama tuan/puan amatlah dihargai.'
    ];
    const blok = [
      blokMeta(ctx),
      { t: 'spacer', h: 4 },
      { t: 'lines', lines: [{ text: 'Ibu bapa / penjaga', bold: true }, d.namaPelajar ? `${d.namaPelajar}${d.kelas ? ` (${d.kelas})` : ''}` : ''].filter(Boolean) },
      { t: 'spacer', h: 10 },
      { t: 'para', text: f.salam },
      { t: 'title', text: upper(`Permohonan kebenaran menyertai ${d.aktiviti || 'aktiviti'}`) },
      ...blokPerenggan(perenggan, ctx),
      { t: 'spacer', h: 4 },
      blokTandatangan(ctx),
      ...blokLampiranSk(d, ctx)
    ];
    if (d.keratan !== false) {
      blok.push({ t: 'group', blocks: [
        { t: 'cut', text: 'potong di sini' },
        { t: 'para', text: upper(`Keratan jawapan — ${d.aktiviti || 'aktiviti'}`), bold: true, align: 'center' },
        { t: 'kv', rows: [
          ['Nama ibu bapa/penjaga', '.................................................................'],
          ['No. kad pengenalan', '.................................................................'],
          ['No. telefon', '.................................................................']
        ] },
        { t: 'para', text: `Saya ${d.namaPelajar ? '' : 'yang bertandatangan di bawah '}*membenarkan / tidak membenarkan anak/jagaan saya${d.namaPelajar ? `, **${upper(d.namaPelajar)}**${d.kelas ? ` (${d.kelas})` : ''},` : ' ..........................................................'} menyertai ${d.aktiviti || 'aktiviti tersebut'} pada ${tarikh || '................'}.` },
        { t: 'spacer', h: 18 },
        { t: 'kv', rows: [
          ['Tandatangan', '.................................................................'],
          ['Tarikh', '.................................................................']
        ] },
        { t: 'para', text: '* Potong yang tidak berkenaan', italic: true, size: 8.5 }
      ] });
    }
    return blok.filter(Boolean);
  }
};
