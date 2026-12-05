/**
 * KeraniPro — tools/invois/pdf.js
 * Jana PDF invois dengan pdfmake (salinan tempatan dalam ./vendor).
 * Fon Roboto dibenamkan dalam PDF melalui vendor/vfs_fonts.js — tidak bergantung fon sistem.
 */
import {
  kiraInvois, ringgitKePerkataan, formatRM, formatKuantiti, formatTarikh, STATUS
} from './kira.js?v=1';

const WARNA = '#7a1f3d';
const WARNA_LEMBUT = '#f6ecef';
const KELABU = '#6b5f63';
const GARIS = '#e3d6d0';

let pdfMakePromise = null;

function muatSkrip(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error(`Gagal memuatkan ${src}`));
    document.head.appendChild(s);
  });
}

/** Muat pdfmake + fon secara malas (sekali sahaja). */
export function muatPdfMake() {
  if (!pdfMakePromise) {
    const asas = new URL('./vendor/', import.meta.url).href;
    pdfMakePromise = muatSkrip(asas + 'pdfmake.min.js')
      .then(() => muatSkrip(asas + 'vfs_fonts.js'))
      .then(() => globalThis.pdfMake)
      .catch((e) => { pdfMakePromise = null; throw e; });
  }
  return pdfMakePromise;
}

/** pdfmake hanya sokong PNG/JPEG — tukar format lain (svg, webp, gif) kepada PNG melalui canvas. */
async function imejUntukPdf(dataUrl) {
  if (!dataUrl) return null;
  if (/^data:image\/(png|jpe?g);base64,/i.test(dataUrl)) return dataUrl;
  try {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const skala = Math.min(1, 600 / Math.max(img.naturalWidth || 300, img.naturalHeight || 300));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round((img.naturalWidth || 300) * skala));
    c.height = Math.max(1, Math.round((img.naturalHeight || 300) * skala));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  } catch {
    return null; // imej rosak — abaikan logo daripada gagal terus
  }
}

/** Bina definisi dokumen pdfmake. */
export async function binaDokumen(inv, lh) {
  const k = kiraInvois(inv);
  const logo = await imejUntukPdf(lh.logo);

  const syarikat = [
    { text: lh.namaSyarikat || 'Nama Syarikat', style: 'syarikat' },
    lh.noPendaftaran ? { text: `(${lh.noPendaftaran})`, style: 'kecil' } : null,
    lh.alamat ? { text: lh.alamat, style: 'kecil', margin: [0, 2, 0, 0] } : null,
    { text: [lh.telefon && `Tel: ${lh.telefon}`, lh.emel, lh.laman].filter(Boolean).join('  ·  '), style: 'kecil' }
  ].filter(Boolean);

  const kepala = {
    columns: [
      logo ? { image: logo, fit: [70, 70], width: 78 } : { text: '', width: 0 },
      { stack: syarikat, width: '*', margin: [logo ? 8 : 0, 0, 0, 0] },
      {
        width: 'auto',
        stack: [
          { text: 'INVOIS', style: 'tajuk', alignment: 'right' },
          { text: inv.noInvois || 'DRAF', style: 'noInvois', alignment: 'right' }
        ]
      }
    ],
    columnGap: 6
  };

  const meta = (label, nilai, tebal) => [
    { text: label, style: 'label' },
    { text: nilai, bold: !!tebal, alignment: 'right' }
  ];

  const blokPelanggan = {
    columns: [
      {
        width: '*',
        stack: [
          { text: 'DIBILKAN KEPADA', style: 'label', margin: [0, 0, 0, 3] },
          { text: inv.pelanggan?.nama || '-', bold: true, fontSize: 11 },
          inv.pelanggan?.alamat ? { text: inv.pelanggan.alamat, color: KELABU } : null,
          inv.pelanggan?.telefon ? { text: `Tel: ${inv.pelanggan.telefon}`, color: KELABU } : null
        ].filter(Boolean)
      },
      {
        width: 190,
        table: {
          widths: ['*', 'auto'],
          body: [
            meta('Tarikh Invois', formatTarikh(inv.tarikh)),
            meta('Tarikh Akhir Bayaran', formatTarikh(inv.tarikhAkhir), true),
            meta('Tempoh Kredit', `${Number(inv.tempohKredit) || 0} hari`),
            meta('Status', STATUS[inv.status] || STATUS.belum)
          ]
        },
        layout: {
          hLineWidth: () => 0, vLineWidth: () => 0,
          paddingTop: () => 2, paddingBottom: () => 2, paddingLeft: () => 0, paddingRight: () => 0
        }
      }
    ],
    columnGap: 20,
    margin: [0, 18, 0, 16]
  };

  const sel = (text, opt = {}) => ({ text, ...opt });
  const badanItem = [[
    sel('Bil', { style: 'th', alignment: 'center' }),
    sel('Perkara / Perkhidmatan', { style: 'th' }),
    sel('Kuantiti', { style: 'th', alignment: 'right' }),
    sel('Harga Seunit (RM)', { style: 'th', alignment: 'right' }),
    sel('Jumlah (RM)', { style: 'th', alignment: 'right' })
  ]];
  (inv.item || []).forEach((it, i) => {
    badanItem.push([
      sel(String(i + 1), { alignment: 'center', color: KELABU }),
      sel(it.nama || '-'),
      sel(formatKuantiti(it.kuantiti), { alignment: 'right' }),
      sel(formatRM(it.harga), { alignment: 'right' }),
      sel(formatRM(k.jumlahBaris[i]), { alignment: 'right' })
    ]);
  });

  const jadualItem = {
    table: { headerRows: 1, widths: [26, '*', 52, 86, 86], body: badanItem },
    layout: {
      fillColor: (r) => (r === 0 ? WARNA : r % 2 === 0 ? '#faf6f4' : null),
      hLineWidth: (i, node) => (i === 0 || i === 1 || i === node.table.body.length ? 0 : 0.5),
      hLineColor: () => GARIS,
      vLineWidth: () => 0,
      paddingTop: () => 6, paddingBottom: () => 6, paddingLeft: () => 6, paddingRight: () => 6
    }
  };

  const labelDiskaun = inv.diskaun?.jenis === 'peratus' && Number(inv.diskaun?.nilai)
    ? `Diskaun (${Number(inv.diskaun.nilai)}%)` : 'Diskaun';
  const barisJumlah = [
    [{ text: 'Subjumlah', color: KELABU }, { text: formatRM(k.subjumlah), alignment: 'right' }]
  ];
  if (k.diskaun > 0) barisJumlah.push([{ text: labelDiskaun, color: KELABU }, { text: `- ${formatRM(k.diskaun)}`, alignment: 'right' }]);
  if (Number(inv.cukaiPeratus) > 0) {
    barisJumlah.push([{ text: `SST / Cukai (${Number(inv.cukaiPeratus)}%)`, color: KELABU }, { text: formatRM(k.cukai), alignment: 'right' }]);
  }
  barisJumlah.push([
    { text: 'JUMLAH BESAR', bold: true, color: '#fff', fontSize: 11, margin: [0, 3, 0, 3] },
    { text: `RM ${formatRM(k.jumlahBesar)}`, bold: true, color: '#fff', fontSize: 13, alignment: 'right', margin: [0, 2, 0, 2] }
  ]);
  const akhir = barisJumlah.length - 1;

  const blokJumlah = {
    columns: [
      { width: '*', text: '' },
      {
        width: 250,
        table: { widths: ['*', 'auto'], body: barisJumlah },
        layout: {
          fillColor: (r) => (r === akhir ? WARNA : null),
          hLineWidth: (i) => (i === akhir ? 0.8 : 0), hLineColor: () => WARNA, vLineWidth: () => 0,
          paddingTop: () => 4, paddingBottom: () => 4, paddingLeft: () => 8, paddingRight: () => 8
        }
      }
    ],
    margin: [0, 10, 0, 0]
  };

  const perkataan = {
    table: {
      widths: ['*'],
      body: [[{
        stack: [
          { text: 'JUMLAH DALAM PERKATAAN', style: 'label' },
          { text: `Ringgit Malaysia: ${ringgitKePerkataan(k.jumlahBesar)}`, bold: true, italics: true, margin: [0, 2, 0, 0] }
        ]
      }]]
    },
    layout: {
      fillColor: () => WARNA_LEMBUT, hLineWidth: () => 0, vLineWidth: (i) => (i === 0 ? 3 : 0), vLineColor: () => WARNA,
      paddingTop: () => 7, paddingBottom: () => 7, paddingLeft: () => 10, paddingRight: () => 10
    },
    margin: [0, 14, 0, 0]
  };

  const nota = inv.nota?.trim()
    ? { stack: [{ text: 'NOTA / TERMA BAYARAN', style: 'label', margin: [0, 0, 0, 3] }, { text: inv.nota.trim() }], margin: [0, 16, 0, 0] }
    : null;

  return {
    pageSize: 'A4',
    pageMargins: [40, 40, 40, 56],
    info: { title: `Invois ${inv.noInvois || ''}`.trim(), author: lh.namaSyarikat || 'KeraniPro', creator: 'KeraniPro' },
    defaultStyle: { font: 'Roboto', fontSize: 9.5, color: '#2a1a20', lineHeight: 1.2 },
    styles: {
      syarikat: { fontSize: 14, bold: true, color: WARNA },
      kecil: { fontSize: 8.5, color: KELABU },
      tajuk: { fontSize: 24, bold: true, color: WARNA, characterSpacing: 2 },
      noInvois: { fontSize: 10.5, bold: true, margin: [0, 2, 0, 0] },
      label: { fontSize: 7.5, bold: true, color: KELABU, characterSpacing: 0.6 },
      th: { bold: true, color: '#fff', fontSize: 8.5 }
    },
    content: [
      kepala,
      { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 2, lineColor: WARNA }], margin: [0, 10, 0, 0] },
      blokPelanggan,
      jadualItem,
      blokJumlah,
      perkataan,
      nota
    ].filter(Boolean),
    footer: (hlm, jumlahHlm) => ({
      columns: [
        { text: 'Invois ini dijana oleh komputer. Tandatangan tidak diperlukan.', color: KELABU, fontSize: 7.5 },
        { text: `Halaman ${hlm} / ${jumlahHlm}`, alignment: 'right', color: KELABU, fontSize: 7.5 }
      ],
      margin: [40, 20, 40, 0]
    })
  };
}

/** Nama fail selamat, cth "INV-2026-0001_Kedai_Ali.pdf". */
export function namaFailPdf(inv) {
  const nama = (inv.pelanggan?.nama || '').normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_').slice(0, 40);
  return `${inv.noInvois || 'Invois'}${nama ? '_' + nama : ''}.pdf`;
}

/** Jana PDF sebagai Blob. */
export async function janaPdfBlob(inv, lh) {
  const pdfMake = await muatPdfMake();
  const dd = await binaDokumen(inv, lh);
  return new Promise((resolve, reject) => {
    try { pdfMake.createPdf(dd).getBlob(resolve); } catch (e) { reject(e); }
  });
}

/** Jana dan muat turun PDF. */
export async function muatTurunPdf(inv, lh) {
  const blob = await janaPdfBlob(inv, lh);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = namaFailPdf(inv);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return blob;
}
