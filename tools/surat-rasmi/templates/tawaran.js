/** Templat 5 — Surat Tawaran (jawatan/pekerjaan) + akuan penerimaan. BM & EN. */
import { medanPenerima, suratStandard, medanLampiran, dariTeks } from '../lib/compose.js';
import { formatTarikh, formatRM, lines, upper } from '../lib/format.js';

const TARAF = {
  ms: { tetap: 'tetap', kontrak: 'kontrak', sementara: 'sementara', sambilan: 'sambilan', latihan: 'pelatih (latihan industri)' },
  en: { tetap: 'permanent', kontrak: 'contract', sementara: 'temporary', sambilan: 'part-time', latihan: 'internship' }
};

export default {
  id: 'tawaran',
  kod: 'TWR',
  nama: 'Surat Tawaran',
  ikon: '🤝',
  keterangan: 'Tawaran jawatan/pekerjaan atau latihan, dengan akuan penerimaan. BM & English.',
  bahasa: ['ms', 'en'],
  rujukanTuan: false,
  fields: [
    ...medanPenerima({ help: 'Nama calon yang ditawarkan.' }),
    { section: 'Tawaran', name: 'jawatan', label: 'Jawatan ditawarkan', type: 'text', required: true, placeholder: 'cth: Pembantu Tadbir' },
    { section: 'Tawaran', name: 'jabatan', label: 'Jabatan / unit (pilihan)', type: 'text' },
    { section: 'Tawaran', name: 'taraf', label: 'Taraf lantikan', type: 'select', default: 'tetap',
      options: [['tetap', 'Tetap'], ['kontrak', 'Kontrak'], ['sementara', 'Sementara'], ['sambilan', 'Sambilan'], ['latihan', 'Latihan industri']] },
    { section: 'Tawaran', name: 'tarikhLapor', label: 'Tarikh lapor diri', type: 'date', required: true },
    { section: 'Tawaran', name: 'masaLapor', label: 'Masa lapor diri (pilihan)', type: 'time' },
    { section: 'Tawaran', name: 'tempatLapor', label: 'Tempat lapor diri (pilihan)', type: 'text' },
    { section: 'Tawaran', name: 'tempoh', label: 'Tempoh kontrak/latihan (pilihan)', type: 'text', placeholder: 'cth: 12 bulan / 12 months' },
    { section: 'Saraan', name: 'gaji', label: 'Gaji bulanan (RM)', type: 'number', min: 0, step: '0.01' },
    { section: 'Saraan', name: 'elaun', label: 'Elaun / faedah (pilihan)', type: 'textarea', rows: 3,
      placeholder: 'Satu item setiap baris, cth: Elaun perjalanan RM200 sebulan' },
    { section: 'Saraan', name: 'percubaan', label: 'Tempoh percubaan (pilihan)', type: 'text', placeholder: 'cth: 3 bulan / 3 months' },
    { section: 'Saraan', name: 'waktuKerja', label: 'Waktu bekerja (pilihan)', type: 'text', placeholder: 'cth: Isnin–Jumaat, 8.30 pagi – 5.30 petang' },
    { section: 'Saraan', name: 'cuti', label: 'Cuti tahunan (pilihan)', type: 'text', placeholder: 'cth: 14 hari / 14 days' },
    { section: 'Syarat', name: 'syarat', label: 'Syarat lain (pilihan)', type: 'textarea', rows: 4, placeholder: 'Satu syarat setiap baris' },
    { section: 'Syarat', name: 'tarikhAkhirTerima', label: 'Tarikh akhir maklum balas', type: 'date' },
    { section: 'Syarat', name: 'catatan', label: 'Perenggan tambahan (pilihan)', type: 'textarea', rows: 3 },
    { section: 'Syarat', name: 'akuan', label: 'Sertakan borang akuan penerimaan', type: 'checkbox', default: true },
    ...medanLampiran()
  ],
  tajukRingkas: (d) => `Tawaran: ${d.jawatan || ''} — ${d.penerimaNama || ''}`,
  build(ctx) {
    const d = ctx.data; const en = ctx.lang === 'en';
    const org = ctx.lh.namaSyarikat || (en ? 'our organisation' : 'pihak kami');
    const taraf = TARAF[ctx.lang][d.taraf || 'tetap'];
    const jawatan = `**${upper(d.jawatan || '...')}**`;
    const butiran = [
      [en ? 'Position' : 'Jawatan', d.jawatan || ''],
      d.jabatan && [en ? 'Department' : 'Jabatan', d.jabatan],
      [en ? 'Employment Type' : 'Taraf Lantikan', taraf.charAt(0).toUpperCase() + taraf.slice(1)],
      d.tempoh && [en ? 'Duration' : 'Tempoh', d.tempoh],
      d.gaji && [en ? 'Monthly Salary' : 'Gaji Bulanan', formatRM(d.gaji)],
      d.percubaan && [en ? 'Probation' : 'Tempoh Percubaan', d.percubaan],
      d.waktuKerja && [en ? 'Working Hours' : 'Waktu Bekerja', d.waktuKerja],
      d.cuti && [en ? 'Annual Leave' : 'Cuti Tahunan', d.cuti],
      [en ? 'Reporting Date' : 'Tarikh Lapor Diri', formatTarikh(d.tarikhLapor, ctx.lang, { hari: true }) + (d.masaLapor ? `, ${d.masaLapor}` : '')],
      d.tempatLapor && [en ? 'Reporting Venue' : 'Tempat Lapor Diri', d.tempatLapor]
    ].filter(Boolean);
    const elaun = lines(d.elaun);
    const syarat = lines(d.syarat);
    const ind = en ? 0 : 28;
    const p = [
      en ? `We are pleased to offer you the position of ${jawatan} at ${org} on a ${taraf} basis, subject to the following terms and conditions:`
        : `Sukacita dimaklumkan bahawa pihak ${org} bersetuju menawarkan jawatan ${jawatan} kepada tuan/puan secara ${taraf} tertakluk kepada syarat-syarat berikut:`,
      { t: 'kv', rows: butiran, indent: ind },
      elaun.length ? (en ? 'You will also be entitled to the following allowances/benefits:' : 'Tuan/puan juga layak menerima elaun/faedah berikut:') : null,
      elaun.length ? { t: 'list', items: elaun, ordered: false, indent: ind } : null,
      syarat.length ? (en ? 'This offer is also subject to the following conditions:' : 'Tawaran ini juga tertakluk kepada syarat-syarat berikut:') : null,
      syarat.length ? { t: 'list', items: syarat, ordered: true, indent: ind } : null,
      ...dariTeks(d.catatan),
      en ? `Kindly confirm your acceptance by signing and returning the acceptance form below${d.tarikhAkhirTerima ? ` no later than **${formatTarikh(d.tarikhAkhirTerima, 'en')}**` : ''}. Failing which, this offer shall be deemed withdrawn.`
        : `Sekiranya tuan/puan bersetuju menerima tawaran ini, sila lengkapkan dan kembalikan borang akuan penerimaan di bawah${d.tarikhAkhirTerima ? ` sebelum **${formatTarikh(d.tarikhAkhirTerima)}**` : ''}. Tawaran ini akan terbatal sekiranya tiada maklum balas diterima.`,
      en ? 'We look forward to welcoming you to our team.' : 'Pihak kami mengucapkan tahniah dan berharap dapat bekerjasama dengan tuan/puan.'
    ];
    const selepas = [];
    if (d.akuan !== false) {
      const dot = '.................................................................';
      selepas.push({ t: 'group', blocks: [
        { t: 'cut', text: en ? 'acceptance form' : 'akuan penerimaan' },
        { t: 'para', text: en ? '**ACCEPTANCE OF OFFER**' : '**AKUAN PENERIMAAN TAWARAN**', align: 'center' },
        { t: 'para', text: en
          ? `I, **${upper(d.penerimaNama || '....................................')}**, hereby *accept / decline the offer for the position of ${jawatan} as stated in letter reference ${ctx.rujukan || '................'} dated ${formatTarikh(ctx.tarikh, 'en')}.`
          : `Saya, **${upper(d.penerimaNama || '....................................')}**, dengan ini *menerima / menolak tawaran jawatan ${jawatan} sebagaimana surat rujukan ${ctx.rujukan || '................'} bertarikh ${formatTarikh(ctx.tarikh)}.` },
        { t: 'spacer', h: 18 },
        { t: 'kv', rows: [
          [en ? 'Signature' : 'Tandatangan', dot],
          [en ? 'NRIC No.' : 'No. K/P', dot],
          [en ? 'Date' : 'Tarikh', dot]
        ] },
        { t: 'para', text: en ? '* Delete where not applicable' : '* Potong yang tidak berkenaan', italic: true, size: 8.5 }
      ] });
    }
    return suratStandard(ctx, { tajuk: en ? `Letter of offer — ${d.jawatan || ''}` : `Tawaran jawatan ${d.jawatan || ''}`, perenggan: p, pembuka: false, selepas });
  }
};
