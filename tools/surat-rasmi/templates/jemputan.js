/** Templat 3 — Surat Jemputan (majlis/program). */
import { medanPenerima, medanLampiran, suratStandard, dariTeks } from '../lib/compose.js';
import { formatJulatTarikh, formatJulatMasa, formatMasa, formatTarikh } from '../lib/format.js';

export default {
  id: 'jemputan',
  kod: 'JMP',
  nama: 'Surat Jemputan',
  ikon: '🎉',
  keterangan: 'Jemput tetamu, VIP atau perasmi ke majlis dan program.',
  bahasa: ['ms'],
  rujukanTuan: false,
  fields: [
    ...medanPenerima(),
    { section: 'Majlis', name: 'majlis', label: 'Nama majlis/program', type: 'text', required: true,
      placeholder: 'cth: Majlis Anugerah Kecemerlangan 2026' },
    { section: 'Majlis', name: 'peranan', label: 'Dijemput sebagai', type: 'select', default: 'tetamu',
      options: [['tetamu', 'Tetamu'], ['vip', 'Tetamu kehormat'], ['perasmi', 'Perasmi'], ['penceramah', 'Penceramah / panel']] },
    { section: 'Majlis', name: 'latar', label: 'Latar belakang / objektif (pilihan)', type: 'textarea', rows: 3 },
    { section: 'Majlis', name: 'tarikhMula', label: 'Tarikh', type: 'date', required: true },
    { section: 'Majlis', name: 'tarikhTamat', label: 'Hingga tarikh (pilihan)', type: 'date' },
    { section: 'Majlis', name: 'masaMula', label: 'Masa mula', type: 'time' },
    { section: 'Majlis', name: 'masaTamat', label: 'Masa tamat (pilihan)', type: 'time' },
    { section: 'Majlis', name: 'tempat', label: 'Tempat', type: 'text', required: true },
    { section: 'Majlis', name: 'pakaian', label: 'Pakaian (pilihan)', type: 'text', placeholder: 'cth: Batik / Pakaian kebangsaan' },
    { section: 'Atur cara', name: 'aturcara', label: 'Atur cara (pilihan)', type: 'repeat', addLabel: 'Tambah acara',
      columns: [
        { name: 'masa', label: 'Masa', type: 'time' },
        { name: 'acara', label: 'Acara', type: 'text' }
      ] },
    { section: 'Pengesahan kehadiran', name: 'rsvpNama', label: 'Nama untuk dihubungi (pilihan)', type: 'text' },
    { section: 'Pengesahan kehadiran', name: 'rsvpTel', label: 'No. telefon (pilihan)', type: 'text' },
    { section: 'Pengesahan kehadiran', name: 'rsvpTarikh', label: 'Sahkan kehadiran sebelum (pilihan)', type: 'date' },
    ...medanLampiran()
  ],
  tajukRingkas: (d) => `Jemputan: ${d.majlis || ''}`,
  build(ctx) {
    const d = ctx.data;
    const sebagai = {
      tetamu: 'menghadiri',
      vip: 'hadir sebagai tetamu kehormat ke',
      perasmi: 'menyempurnakan perasmian',
      penceramah: 'menjadi penceramah/panel bagi'
    }[d.peranan || 'tetamu'];
    const butiran = [
      ['Tarikh', formatJulatTarikh(d.tarikhMula, d.tarikhTamat, 'ms', { hari: true })],
      d.masaMula && ['Masa', formatJulatMasa(d.masaMula, d.masaTamat)],
      ['Tempat', d.tempat],
      d.pakaian && ['Pakaian', d.pakaian]
    ].filter(Boolean);
    const acara = (d.aturcara || []).filter((r) => r.masa || r.acara);
    const rsvp = [];
    if (d.rsvpNama || d.rsvpTel || d.rsvpTarikh) {
      let s = 'Untuk memudahkan urusan, mohon jasa baik tuan/puan mengesahkan kehadiran';
      if (d.rsvpTarikh) s += ` sebelum **${formatTarikh(d.rsvpTarikh)}**`;
      if (d.rsvpNama || d.rsvpTel) s += ` kepada ${[d.rsvpNama, d.rsvpTel].filter(Boolean).join(' di talian ')}`;
      rsvp.push(s + '.');
    }
    return suratStandard(ctx, {
      tajuk: `Jemputan ${d.peranan === 'perasmi' ? 'merasmikan' : 'ke'} ${d.majlis || 'majlis'}`,
      perenggan: [
        ...dariTeks(d.latar),
        `Sukacita dimaklumkan bahawa pihak kami akan menganjurkan **${d.majlis || '...'}** seperti butiran berikut:`,
        { t: 'kv', rows: butiran, indent: 28 },
        `Sehubungan itu, sukacita dijemput tuan/puan untuk ${sebagai} majlis tersebut. Kehadiran tuan/puan amatlah kami hargai dan akan memeriahkan lagi majlis ini.`,
        acara.length ? 'Atur cara majlis adalah seperti berikut:' : null,
        acara.length ? { t: 'table', head: ['Masa', 'Acara'], widths: [90, '*'],
          rows: acara.map((r) => [formatMasa(r.masa), r.acara || '']) } : null,
        ...rsvp,
        'Kami amat berbesar hati sekiranya tuan/puan dapat meluangkan masa untuk hadir.'
      ]
    });
  }
};
