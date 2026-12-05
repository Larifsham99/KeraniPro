// Ujian logik tulen modul invois. Jalankan: node --test tools/invois/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  nomborKePerkataan, ringgitKePerkataan, kiraInvois, formatNoInvois,
  formatRM, tambahHari, normalisasiTelefon, statusBerkesan
} from '../kira.js';

test('nomborKePerkataan — asas', () => {
  assert.equal(nomborKePerkataan(0), 'kosong');
  assert.equal(nomborKePerkataan(1), 'satu');
  assert.equal(nomborKePerkataan(10), 'sepuluh');
  assert.equal(nomborKePerkataan(11), 'sebelas');
  assert.equal(nomborKePerkataan(12), 'dua belas');
  assert.equal(nomborKePerkataan(19), 'sembilan belas');
  assert.equal(nomborKePerkataan(20), 'dua puluh');
  assert.equal(nomborKePerkataan(21), 'dua puluh satu');
  assert.equal(nomborKePerkataan(100), 'seratus');
  assert.equal(nomborKePerkataan(115), 'seratus lima belas');
  assert.equal(nomborKePerkataan(300), 'tiga ratus');
  assert.equal(nomborKePerkataan(1000), 'seribu');
  assert.equal(nomborKePerkataan(1100), 'seribu seratus');
  assert.equal(nomborKePerkataan(2019), 'dua ribu sembilan belas');
  assert.equal(nomborKePerkataan(10000), 'sepuluh ribu');
  assert.equal(nomborKePerkataan(111111), 'seratus sebelas ribu seratus sebelas');
  assert.equal(nomborKePerkataan(1000000), 'satu juta');
  assert.equal(nomborKePerkataan(2500000), 'dua juta lima ratus ribu');
  assert.equal(nomborKePerkataan(1000000000), 'satu bilion');
});

test('ringgitKePerkataan', () => {
  assert.equal(ringgitKePerkataan(300), 'Tiga Ratus Ringgit Sahaja');
  assert.equal(ringgitKePerkataan(0), 'Kosong Ringgit Sahaja');
  assert.equal(ringgitKePerkataan(1250.5), 'Seribu Dua Ratus Lima Puluh Ringgit Dan Lima Puluh Sen Sahaja');
  assert.equal(ringgitKePerkataan(0.05), 'Lima Sen Sahaja');
  assert.equal(ringgitKePerkataan(12.99), 'Dua Belas Ringgit Dan Sembilan Puluh Sembilan Sen Sahaja');
  assert.equal(ringgitKePerkataan(0.1 + 0.2), 'Tiga Puluh Sen Sahaja');
});

test('kiraInvois — diskaun peratus + SST', () => {
  const r = kiraInvois({
    item: [{ kuantiti: 2, harga: 50 }, { kuantiti: 1, harga: 100 }],
    diskaun: { jenis: 'peratus', nilai: 10 },
    cukaiPeratus: 8
  });
  assert.equal(r.subjumlah, 200);
  assert.equal(r.diskaun, 20);
  assert.equal(r.selepasDiskaun, 180);
  assert.equal(r.cukai, 14.4);
  assert.equal(r.jumlahBesar, 194.4);
  assert.deepEqual(r.jumlahBaris, [100, 100]);
});

test('kiraInvois — diskaun tetap dihadkan kepada subjumlah, cukai 0', () => {
  const r = kiraInvois({ item: [{ kuantiti: 1, harga: 30 }], diskaun: { jenis: 'tetap', nilai: 50 }, cukaiPeratus: 0 });
  assert.equal(r.diskaun, 30);
  assert.equal(r.jumlahBesar, 0);
});

test('kiraInvois — tiada ralat titik terapung & input kosong', () => {
  const r = kiraInvois({ item: [{ kuantiti: 3, harga: 0.1 }, { kuantiti: '', harga: '' }], diskaun: { jenis: 'tetap', nilai: '' }, cukaiPeratus: '' });
  assert.equal(r.subjumlah, 0.3);
  assert.equal(r.jumlahBesar, 0.3);
  const s = kiraInvois({ item: [{ kuantiti: 1.5, harga: 33.33 }], diskaun: { jenis: 'peratus', nilai: 0 }, cukaiPeratus: 6 });
  assert.equal(s.subjumlah, 50); // 49.995 → 50.00
  assert.equal(s.cukai, 3);
  assert.equal(s.jumlahBesar, 53);
});

test('formatNoInvois / formatRM / tambahHari', () => {
  assert.equal(formatNoInvois(2026, 1), 'INV-2026-0001');
  assert.equal(formatNoInvois(2026, 12345), 'INV-2026-12345');
  assert.equal(formatRM(1234.5), '1,234.50');
  assert.equal(formatRM(0), '0.00');
  assert.equal(tambahHari('2026-12-25', 14), '2027-01-08');
  assert.equal(tambahHari('2026-02-28', 1), '2026-03-01');
});

test('normalisasiTelefon (Malaysia)', () => {
  assert.equal(normalisasiTelefon('012-345 6789'), '60123456789');
  assert.equal(normalisasiTelefon('+60 12-345 6789'), '60123456789');
  assert.equal(normalisasiTelefon('60123456789'), '60123456789');
  assert.equal(normalisasiTelefon('03-1234 5678'), '60312345678');
  assert.equal(normalisasiTelefon('+65 9123 4567'), '6591234567');
  assert.equal(normalisasiTelefon(''), '');
});

test('statusBerkesan — belum bayar & lewat dicadang tertunggak', () => {
  assert.equal(statusBerkesan({ status: 'belum', tarikhAkhir: '2026-01-01' }, '2026-02-01'), 'lewat');
  assert.equal(statusBerkesan({ status: 'belum', tarikhAkhir: '2026-03-01' }, '2026-02-01'), 'belum');
  assert.equal(statusBerkesan({ status: 'sudah', tarikhAkhir: '2026-01-01' }, '2026-02-01'), 'sudah');
});
