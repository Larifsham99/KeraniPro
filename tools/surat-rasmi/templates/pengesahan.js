/** Templat 4 — Surat Pengesahan (pelajar / pekerja / pendapatan). BM & EN. */
import { FRASA, medanPenerima, suratStandard, medanLampiran } from '../lib/compose.js';
import { formatTarikh, formatRM, upper } from '../lib/format.js';

const jenis = (v) => (d) => d.jenis === v;

const TAJUK = {
  ms: { pelajar: 'Pengesahan status pelajar', pekerja: 'Pengesahan jawatan', pendapatan: 'Pengesahan pendapatan' },
  en: { pelajar: 'Confirmation of student status', pekerja: 'Confirmation of employment', pendapatan: 'Confirmation of income' }
};

export default {
  id: 'pengesahan',
  kod: 'PGS',
  nama: 'Surat Pengesahan',
  ikon: '🪪',
  keterangan: 'Sahkan status pelajar, jawatan pekerja atau pendapatan. BM & English.',
  bahasa: ['ms', 'en'],
  rujukanTuan: true,
  fields: [
    { section: 'Jenis pengesahan', name: 'jenis', label: 'Jenis', type: 'select', default: 'pekerja',
      options: [['pelajar', 'Pelajar'], ['pekerja', 'Pekerja / jawatan'], ['pendapatan', 'Pendapatan']] },
    ...medanPenerima({ wajib: false, namaDefault: (lang) => FRASA[lang].kepadaSesiapa }),
    { section: 'Maklumat individu', name: 'nama', label: 'Nama penuh', type: 'text', required: true },
    { section: 'Maklumat individu', name: 'noKp', label: 'No. kad pengenalan / pasport', type: 'text', required: true },
    // Pelajar
    { section: 'Maklumat individu', name: 'noPelajar', label: 'No. matrik / pelajar (pilihan)', type: 'text', showIf: jenis('pelajar') },
    { section: 'Maklumat individu', name: 'program', label: 'Kursus / program / tingkatan', type: 'text', showIf: jenis('pelajar'),
      placeholder: 'cth: Diploma Pengurusan Perniagaan' },
    { section: 'Maklumat individu', name: 'tahunPengajian', label: 'Tahun / semester semasa (pilihan)', type: 'text', showIf: jenis('pelajar') },
    { section: 'Maklumat individu', name: 'tarikhDaftar', label: 'Tarikh mula belajar', type: 'date', showIf: jenis('pelajar') },
    { section: 'Maklumat individu', name: 'tarikhTamatBelajar', label: 'Jangkaan tamat (pilihan)', type: 'date', showIf: jenis('pelajar') },
    // Pekerja & pendapatan
    { section: 'Maklumat individu', name: 'jawatan', label: 'Jawatan', type: 'text', showIf: (d) => d.jenis !== 'pelajar' },
    { section: 'Maklumat individu', name: 'jabatan', label: 'Jabatan / bahagian (pilihan)', type: 'text', showIf: (d) => d.jenis !== 'pelajar' },
    { section: 'Maklumat individu', name: 'taraf', label: 'Taraf jawatan', type: 'select', default: 'tetap', showIf: (d) => d.jenis !== 'pelajar',
      options: [['tetap', 'Tetap'], ['kontrak', 'Kontrak'], ['sementara', 'Sementara'], ['sambilan', 'Sambilan']] },
    { section: 'Maklumat individu', name: 'tarikhMulaKhidmat', label: 'Tarikh mula berkhidmat', type: 'date', showIf: (d) => d.jenis !== 'pelajar' },
    { section: 'Maklumat individu', name: 'gajiPokok', label: 'Gaji pokok bulanan (RM)', type: 'number', min: 0, step: '0.01',
      showIf: (d) => d.jenis === 'pendapatan' },
    { section: 'Maklumat individu', name: 'elaun', label: 'Elaun tetap bulanan (RM, pilihan)', type: 'number', min: 0, step: '0.01',
      showIf: jenis('pendapatan') },
    { section: 'Maklumat individu', name: 'paparGaji', label: 'Nyatakan gaji dalam surat', type: 'checkbox', default: false,
      showIf: jenis('pekerja') },
    { section: 'Maklumat individu', name: 'gajiPekerja', label: 'Gaji bulanan (RM)', type: 'number', min: 0, step: '0.01',
      showIf: (d) => d.jenis === 'pekerja' && d.paparGaji },
    { section: 'Tujuan', name: 'tujuan', label: 'Tujuan surat (pilihan)', type: 'text',
      placeholder: 'cth: permohonan pinjaman perumahan / housing loan application' },
    { section: 'Tujuan', name: 'catatan', label: 'Catatan tambahan (pilihan)', type: 'textarea', rows: 3 },
    ...medanLampiran()
  ],
  tajukRingkas: (d) => `Pengesahan: ${d.nama || ''}`,
  build(ctx) {
    const d = ctx.data; const en = ctx.lang === 'en';
    const nama = `**${upper(d.nama || '...')}**`;
    const kp = d.noKp ? (en ? ` (NRIC/Passport No.: ${d.noKp})` : ` (No. K/P: ${d.noKp})`) : '';
    const t = d.jenis || 'pekerja';
    const p = [];
    const butiran = [];

    if (t === 'pelajar') {
      p.push(en
        ? `This is to confirm that ${nama}${kp} is a registered student of ${ctx.lh.namaSyarikat || 'this institution'}.`
        : `Dengan hormatnya dimaklumkan bahawa ${nama}${kp} adalah pelajar berdaftar di ${ctx.lh.namaSyarikat || 'institusi ini'}.`);
      if (d.noPelajar) butiran.push([en ? 'Student No.' : 'No. Matrik', d.noPelajar]);
      if (d.program) butiran.push([en ? 'Programme' : 'Program', d.program]);
      if (d.tahunPengajian) butiran.push([en ? 'Current Year/Semester' : 'Tahun/Semester', d.tahunPengajian]);
      if (d.tarikhDaftar) butiran.push([en ? 'Date of Enrolment' : 'Tarikh Daftar', formatTarikh(d.tarikhDaftar, ctx.lang)]);
      if (d.tarikhTamatBelajar) butiran.push([en ? 'Expected Completion' : 'Jangkaan Tamat', formatTarikh(d.tarikhTamatBelajar, ctx.lang)]);
    } else {
      const tarafEn = { tetap: 'permanent', kontrak: 'contract', sementara: 'temporary', sambilan: 'part-time' }[d.taraf] || '';
      p.push(en
        ? `This is to confirm that ${nama}${kp} is employed by ${ctx.lh.namaSyarikat || 'our organisation'} on a ${tarafEn} basis.`
        : `Dengan hormatnya dimaklumkan bahawa ${nama}${kp} adalah pekerja ${d.taraf || 'tetap'} di ${ctx.lh.namaSyarikat || 'organisasi ini'}.`);
      if (d.jawatan) butiran.push([en ? 'Position' : 'Jawatan', d.jawatan]);
      if (d.jabatan) butiran.push([en ? 'Department' : 'Jabatan', d.jabatan]);
      if (d.tarikhMulaKhidmat) butiran.push([en ? 'Date Joined' : 'Tarikh Mula Berkhidmat', formatTarikh(d.tarikhMulaKhidmat, ctx.lang)]);
      if (t === 'pekerja' && d.paparGaji && d.gajiPekerja) butiran.push([en ? 'Monthly Salary' : 'Gaji Bulanan', formatRM(d.gajiPekerja)]);
      if (t === 'pendapatan') {
        const pokok = Number(d.gajiPokok) || 0; const elaun = Number(d.elaun) || 0;
        butiran.push([en ? 'Basic Salary' : 'Gaji Pokok', formatRM(pokok)]);
        if (elaun) butiran.push([en ? 'Fixed Allowances' : 'Elaun Tetap', formatRM(elaun)]);
        butiran.push([en ? '**Gross Monthly Income**' : '**Jumlah Pendapatan Kasar**', `**${formatRM(pokok + elaun)}**`]);
      }
    }
    if (butiran.length) {
      p.push(en ? 'The details are as follows:' : 'Butiran adalah seperti berikut:');
      p.push({ t: 'kv', rows: butiran, indent: en ? 0 : 28 });
    }
    if (t === 'pekerja' || t === 'pendapatan') {
      p.push(en ? 'To the best of our knowledge, the above employee is currently in active service with us.'
        : 'Untuk makluman, beliau masih berkhidmat dengan pihak kami sehingga tarikh surat ini.');
    }
    if (d.tujuan) p.push(en ? `This letter is issued upon request for the purpose of ${d.tujuan}.`
      : `Surat ini dikeluarkan atas permintaan beliau bagi tujuan ${d.tujuan}.`);
    p.push(...String(d.catatan || '').split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean));
    p.push(en ? 'Should you require any further information, please do not hesitate to contact us.'
      : 'Sebarang pertanyaan lanjut, sila hubungi pihak kami.');
    return suratStandard(ctx, { tajuk: TAJUK[ctx.lang][t], perenggan: p, pembuka: false });
  }
};
