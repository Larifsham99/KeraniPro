/** Templat 8 — Minit Mesyuarat (ringkas). */
import { blokMeta, blokTandatangan } from '../lib/compose.js';
import { formatTarikh, formatJulatMasa, formatMasa, lines, upper, paragraphs } from '../lib/format.js';

export default {
  id: 'minit',
  kod: 'MM',
  nama: 'Minit Mesyuarat',
  ikon: '🗒️',
  keterangan: 'Tajuk, tarikh, kehadiran, agenda dan keputusan mesyuarat.',
  bahasa: ['ms'],
  fields: [
    { section: 'Mesyuarat', name: 'tajuk', label: 'Nama mesyuarat', type: 'text', required: true,
      placeholder: 'cth: Mesyuarat Jawatankuasa Bil. 2/2026' },
    { section: 'Mesyuarat', name: 'tarikhMesyuarat', label: 'Tarikh', type: 'date', required: true },
    { section: 'Mesyuarat', name: 'masaMula', label: 'Masa mula', type: 'time' },
    { section: 'Mesyuarat', name: 'masaTamat', label: 'Masa tamat (pilihan)', type: 'time' },
    { section: 'Mesyuarat', name: 'tempat', label: 'Tempat', type: 'text' },
    { section: 'Kehadiran', name: 'pengerusi', label: 'Pengerusi', type: 'text' },
    { section: 'Kehadiran', name: 'hadir', label: 'Hadir', type: 'textarea', rows: 5, placeholder: 'Satu nama setiap baris (boleh tambah jawatan)' },
    { section: 'Kehadiran', name: 'tidakHadir', label: 'Tidak hadir dengan maaf (pilihan)', type: 'textarea', rows: 2 },
    { section: 'Kehadiran', name: 'turutHadir', label: 'Turut hadir (pilihan)', type: 'textarea', rows: 2 },
    { section: 'Agenda & keputusan', name: 'agenda', label: 'Agenda', type: 'repeat', addLabel: 'Tambah agenda', minRows: 1,
      columns: [
        { name: 'perkara', label: 'Perkara', type: 'text' },
        { name: 'perbincangan', label: 'Perbincangan (pilihan)', type: 'textarea', rows: 2 },
        { name: 'keputusan', label: 'Keputusan', type: 'textarea', rows: 2 },
        { name: 'tindakan', label: 'Tindakan (pilihan)', type: 'text' }
      ] },
    { section: 'Penutup', name: 'masaTangguh', label: 'Mesyuarat ditangguhkan pada (pilihan)', type: 'time' },
    { section: 'Penutup', name: 'disahkanNama', label: 'Disahkan oleh — nama (pilihan)', type: 'text', help: 'Biasanya pengerusi.' },
    { section: 'Penutup', name: 'disahkanJawatan', label: 'Disahkan oleh — jawatan (pilihan)', type: 'text' }
  ],
  ttdLabel: 'Disediakan oleh (setiausaha)',
  tajukRingkas: (d) => `Minit: ${d.tajuk || ''}`,
  build(ctx) {
    const d = ctx.data;
    const blok = [
      blokMeta(ctx),
      { t: 'spacer', h: 6 },
      { t: 'para', text: '**MINIT MESYUARAT**', align: 'center', size: 13 },
      { t: 'para', text: `**${upper(d.tajuk || '')}**`, align: 'center' },
      { t: 'kv', rows: [
        ['Tarikh', formatTarikh(d.tarikhMesyuarat, 'ms', { hari: true })],
        ['Masa', formatJulatMasa(d.masaMula, d.masaTamat)],
        ['Tempat', d.tempat || '']
      ] }
    ];
    const kehadiran = [
      ['Pengerusi', d.pengerusi ? [d.pengerusi] : []],
      ['Hadir', lines(d.hadir)],
      ['Tidak hadir dengan maaf', lines(d.tidakHadir)],
      ['Turut hadir', lines(d.turutHadir)]
    ].filter(([, v]) => v.length);
    if (kehadiran.length) {
      blok.push({ t: 'heading', text: 'KEHADIRAN' });
      for (const [label, names] of kehadiran) {
        blok.push({ t: 'para', text: `**${label}:**` });
        blok.push({ t: 'list', items: names, ordered: label !== 'Pengerusi', indent: 14, plain: label === 'Pengerusi' });
      }
    }
    const agenda = (d.agenda || []).filter((a) => a.perkara || a.keputusan || a.perbincangan);
    agenda.forEach((a, i) => {
      blok.push({ t: 'heading', text: `${i + 1}. ${upper(a.perkara || 'Perkara')}` });
      for (const para of paragraphs(a.perbincangan)) blok.push({ t: 'para', text: para, indent: 18 });
      if (a.keputusan) blok.push({ t: 'para', text: `**Keputusan:** ${a.keputusan}`, indent: 18 });
      if (a.tindakan) blok.push({ t: 'para', text: `**Tindakan:** ${a.tindakan}`, indent: 18, italic: false });
    });
    if (d.masaTangguh) {
      blok.push({ t: 'spacer', h: 6 });
      blok.push({ t: 'para', text: `Mesyuarat ditangguhkan pada jam ${formatMasa(d.masaTangguh)}.` });
    }
    blok.push({ t: 'spacer', h: 8 });
    const sediakan = blokTandatangan(ctx, { label: 'Disediakan oleh:', penutup: false });
    if (d.disahkanNama || d.disahkanJawatan) {
      const sah = blokTandatangan(ctx, { label: 'Disahkan oleh:', penutup: false, nama: d.disahkanNama || '', jawatan: d.disahkanJawatan || '' });
      sah.image = null; sah.cop = null;
      blok.push({ t: 'signRow', items: [sediakan, sah] });
    } else {
      blok.push(sediakan);
    }
    return blok;
  }
};
