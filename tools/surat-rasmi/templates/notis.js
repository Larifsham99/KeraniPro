/** Templat 6 — Notis (mesyuarat / pekeliling / makluman). */
import { blokMeta, blokPerenggan, blokTandatangan, blokLampiranSk, medanLampiran, dariTeks } from '../lib/compose.js';
import { formatTarikh, formatJulatMasa, lines, upper } from '../lib/format.js';

const LABEL = { mesyuarat: 'NOTIS MESYUARAT', pekeliling: 'PEKELILING', makluman: 'MAKLUMAN' };
const isMesy = (d) => (d.jenis || 'mesyuarat') === 'mesyuarat';

export default {
  id: 'notis',
  kod: 'NTS',
  nama: 'Notis',
  ikon: '📢',
  keterangan: 'Notis mesyuarat, pekeliling dalaman atau makluman am.',
  bahasa: ['ms'],
  fields: [
    { section: 'Notis', name: 'jenis', label: 'Jenis notis', type: 'select', default: 'mesyuarat',
      options: [['mesyuarat', 'Notis mesyuarat'], ['pekeliling', 'Pekeliling'], ['makluman', 'Makluman am']] },
    { section: 'Notis', name: 'bilangan', label: 'Bilangan (pilihan)', type: 'text', placeholder: 'cth: Bil. 3/2026' },
    { section: 'Notis', name: 'kepada', label: 'Kepada', type: 'textarea', rows: 2, default: 'Semua ahli / kakitangan',
      placeholder: 'Satu baris setiap kumpulan penerima' },
    { section: 'Notis', name: 'tajuk', label: 'Tajuk', type: 'text', required: true,
      placeholder: 'cth: Mesyuarat Agung Tahunan Kali Ke-5' },
    { section: 'Mesyuarat', name: 'tarikhMesyuarat', label: 'Tarikh mesyuarat', type: 'date', showIf: isMesy },
    { section: 'Mesyuarat', name: 'masaMula', label: 'Masa mula', type: 'time', showIf: isMesy },
    { section: 'Mesyuarat', name: 'masaTamat', label: 'Masa tamat (pilihan)', type: 'time', showIf: isMesy },
    { section: 'Mesyuarat', name: 'tempat', label: 'Tempat / pautan dalam talian', type: 'text', showIf: isMesy },
    { section: 'Mesyuarat', name: 'agenda', label: 'Agenda', type: 'textarea', rows: 5, showIf: isMesy,
      default: 'Ucapan aluan Pengerusi\nPengesahan minit mesyuarat lalu\nPerkara berbangkit\nHal-hal lain',
      placeholder: 'Satu agenda setiap baris' },
    { section: 'Kandungan', name: 'isi', label: 'Isi notis', type: 'textarea', rows: 6,
      placeholder: 'Baris kosong = perenggan baharu. Guna **teks** untuk tebal.',
      help: 'Untuk notis mesyuarat, isi ini dicetak selepas butiran mesyuarat (pilihan).' },
    { section: 'Kandungan', name: 'berkuatkuasa', label: 'Berkuat kuasa mulai (pilihan)', type: 'date', showIf: (d) => d.jenis === 'pekeliling' },
    ...medanLampiran()
  ],
  tajukRingkas: (d) => `${LABEL[d.jenis || 'mesyuarat']}: ${d.tajuk || ''}`,
  build(ctx) {
    const d = ctx.data;
    const j = d.jenis || 'mesyuarat';
    const p = [];
    if (j === 'mesyuarat') {
      p.push(`Dengan hormatnya dimaklumkan bahawa **${d.tajuk || 'mesyuarat'}** akan diadakan seperti butiran berikut:`);
      p.push({ t: 'kv', indent: 28, rows: [
        ['Tarikh', formatTarikh(d.tarikhMesyuarat, 'ms', { hari: true })],
        ['Masa', formatJulatMasa(d.masaMula, d.masaTamat)],
        ['Tempat', d.tempat || '']
      ] });
      const ag = lines(d.agenda);
      if (ag.length) {
        p.push('Agenda mesyuarat adalah seperti berikut:');
        p.push({ t: 'list', items: ag, ordered: true, indent: 28 });
      }
      p.push(...dariTeks(d.isi));
      p.push('Kehadiran tuan/puan amatlah diharapkan. Sekiranya tidak dapat hadir, sila maklumkan kepada urus setia lebih awal.');
    } else {
      p.push(...dariTeks(d.isi));
      if (d.berkuatkuasa) p.push(`Pekeliling ini berkuat kuasa mulai **${formatTarikh(d.berkuatkuasa)}**.`);
      p.push('Makluman ini untuk perhatian dan tindakan semua pihak yang berkenaan.');
    }
    const kepada = lines(d.kepada);
    return [
      blokMeta(ctx),
      { t: 'spacer', h: 6 },
      { t: 'para', text: `**${LABEL[j]}**${d.bilangan ? ` **${d.bilangan}**` : ''}`, align: 'center', size: 13 },
      kepada.length ? { t: 'kv', rows: [['Kepada', kepada.join('\n')]] } : null,
      { t: 'title', text: upper(d.tajuk || '') },
      ...blokPerenggan(p, ctx),
      { t: 'spacer', h: 4 },
      blokTandatangan(ctx),
      ...blokLampiranSk(d, ctx)
    ].filter(Boolean);
  }
};
