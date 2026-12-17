/**
 * Uji pembaca Excel "Laporan FA Detail (16 Segmen)" SAKTI dan pembanding versi MAK (MAK Setup).
 * Berkas Excel-nya dibuat di sini dengan data PALSU; tidak butuh Emulator.
 *   node scripts/uji-fa-detail.mjs
 */
/* global Buffer, TextEncoder, console, process */
import { deflateRawSync } from 'node:zlib';
import {
  bacaFaDetail,
  nodesUntukSimpan,
} from '../src/modules/e-persuratan/data-master/utils/faDetail.js';
import {
  bandingkan,
  jumlahkan,
  peringatanSumber,
} from '../src/modules/e-persuratan/data-master/utils/bandingMak.js';
import { pindahVersi, versiPada } from '../src/modules/e-persuratan/makPohon.js';

let lulus = 0;
let gagal = 0;
function cek(nama, ok, info = '') {
  if (ok) lulus += 1;
  else gagal += 1;
  console.log(`${ok ? 'LULUS' : 'GAGAL'}  ${nama}${ok ? '' : `  → ${info}`}`);
}

// ─── Pembuat .xlsx palsu ─────────────────────────────────────────────────────

/** ZIP minimal (CRC dikosongkan: pembaca tidak memeriksanya). */
function buatZip(isi, { kompres = true } = {}) {
  const lokal = [];
  const pusat = [];
  let posisi = 0;
  for (const [nama, teks] of Object.entries(isi)) {
    const n = Buffer.from(nama);
    const asli = Buffer.from(teks);
    const data = kompres ? deflateRawSync(asli) : asli;
    const kepala = Buffer.alloc(30);
    kepala.writeUInt32LE(0x04034b50, 0);
    kepala.writeUInt16LE(kompres ? 8 : 0, 8);
    kepala.writeUInt32LE(data.length, 18);
    kepala.writeUInt32LE(asli.length, 22);
    kepala.writeUInt16LE(n.length, 26);
    const p = Buffer.alloc(46);
    p.writeUInt32LE(0x02014b50, 0);
    p.writeUInt16LE(kompres ? 8 : 0, 10);
    p.writeUInt16LE((9 << 11) | (30 << 5), 12); // 09:30
    p.writeUInt16LE(((2026 - 1980) << 9) | (12 << 5) | 5, 14); // 5 Des 2026
    p.writeUInt32LE(data.length, 20);
    p.writeUInt32LE(asli.length, 24);
    p.writeUInt16LE(n.length, 28);
    p.writeUInt32LE(posisi, 42);
    lokal.push(kepala, n, data);
    pusat.push(p, n);
    posisi += 30 + n.length + data.length;
  }
  const akhir = Buffer.alloc(22);
  akhir.writeUInt32LE(0x06054b50, 0);
  akhir.writeUInt16LE(Object.keys(isi).length, 10);
  akhir.writeUInt32LE(posisi, 16);
  const b = Buffer.concat([...lokal, ...pusat, akhir]);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
}

const aman = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
/** Baris = daftar sel (teks/angka; null = sel kosong). `bersama` = teks lewat sharedStrings. */
function buatXlsx(baris, { bersama = false, kompres = true } = {}) {
  const teks = [];
  const sel = (v, i, r) => {
    const ref = `${String.fromCharCode(65 + i)}${r}`;
    if (v === null) return `<c r="${ref}" s="1"/>`;
    if (typeof v === 'number') return `<c r="${ref}"><v>${v}</v></c>`;
    if (!bersama) return `<c r="${ref}" t="inlineStr"><is><t>${aman(v)}</t></is></c>`;
    teks.push(v);
    return `<c r="${ref}" t="s"><v>${teks.length - 1}</v></c>`;
  };
  const lembar = `<worksheet><sheetData>${baris
    .map((b, i) => `<row r="${i + 1}">${b.map((v, j) => sel(v, j, i + 1)).join('')}</row>`)
    .join('')}</sheetData></worksheet>`;
  return buatZip(
    {
      'xl/worksheets/sheet1.xml': lembar,
      ...(bersama
        ? {
            'xl/sharedStrings.xml': `<sst>${teks.map((t) => `<si><t>${aman(t)}</t></si>`).join('')}</sst>`,
          }
        : {}),
    },
    { kompres },
  );
}

/** 7 angka satu baris dari pagu, lalu, ini, lock. */
const angka = (pagu, lalu, ini = 0, lock = 0) => [
  pagu,
  lock,
  lalu,
  ini,
  lalu + ini,
  pagu ? (lalu + ini) / pagu : 0,
  pagu - lock - lalu - ini,
];
const jumlah = (...daftar) => {
  const [p, k, l, i] = [0, 1, 2, 3].map((n) => daftar.reduce((t, a) => t + a[n], 0));
  return angka(p, l, i, k);
};

const I1 = angka(1000000, 250000, 50000);
const I2 = angka(2000000, 0, -5000);
const I3 = angka(500000, 0);
function laporan({
  satker = '692951',
  judul = 'LAPORAN KETERSEDIAAN DANA DETAIL TA 2026',
  periode = 'Periode Desember 2026',
  i1 = I1,
  akun = null,
  tambahan = [],
} = {}) {
  const a1 = akun || jumlah(i1, I2);
  const semua = jumlah(i1, I2, I3);
  return [
    [judul],
    [periode],
    ['Satuan Kerja', ':', satker, 'KANTOR CONTOH'],
    ['Uraian', 'Pagu Revisi', 'Lock Pagu', 'Realisasi', 'Sisa'],
    ['JUMLAH SELURUHNYA', ...semua],
    ['BF', 'Program Contoh', ...semua],
    ['BF.6161', 'Kegiatan Contoh', ...semua],
    ['BAA', 'Pelayanan Publik', ...semua],
    ['BAA.001', 'Output Contoh', ...semua],
    ['051', 'Komponen Contoh', ...semua],
    ['051.0A', 'Sub Komponen Contoh', ...semua],
    ['521211', 'Belanja Bahan', ...a1],
    ['000001. Bahan rapat & konsumsi', null, ...i1],
    ['000002. Jasa contoh yang namanya terpotong di', null, ...I2],
    ['*Lock Pagu adalah jumlah pagu yang sedang diproses'],
    ['Hal 2 dari 2'],
    ['Uraian', 'Pagu Revisi', 'Lock Pagu', 'Realisasi', 'Sisa'],
    ['halaman berikutnya TPI', null, I2[0], I2[1], I2[2], I2[3], I2[6]],
    ...tambahan,
    ['524111', 'Belanja Perjalanan', ...I3],
    ['000001. Uang harian', null, ...I3],
  ];
}
const baca = (opsi, xlsx) => bacaFaDetail(buatXlsx(laporan(opsi), xlsx));
const pesanGalat = async (janji) => {
  try {
    await janji;
    return '';
  } catch (e) {
    return e.pesan || `(tanpa pesan) ${e.stack}`;
  }
};

// ─── Membaca ─────────────────────────────────────────────────────────────────

const r = await baca();
cek(
  'kepala: jenis, tahun anggaran, periode, waktu cetak',
  r.laporan === 'ketersediaan' &&
    r.tahunAnggaran === 2026 &&
    r.periode === '2026-12' &&
    r.dicetak === '2026-12-05 09:30',
  JSON.stringify({ ...r, simpul: 0 }),
);
cek('semua tingkat terbaca (8 tingkat di atas + 3 Item)', r.simpul.length === 11);
cek(
  'Sub Komponen tersimpan 0A beserta keterangannya',
  r.simpul.some((n) => n.kode === '0A' && n.nama === 'Sub Komponen Contoh'),
);
cek(
  'nama yang terpotong halaman disambung',
  r.simpul.find((n) => n.kode === '000002')?.nama ===
    'Jasa contoh yang namanya terpotong di halaman berikutnya TPI',
  JSON.stringify(r.simpul.find((n) => n.kode === '000002')),
);
cek(
  'Item berkode sama di Akun lain bukan kode kembar',
  r.simpul.filter((n) => n.kode === '000001').length === 2,
);
cek(
  'karakter khusus terbaca',
  r.simpul.some((n) => n.nama === 'Bahan rapat & konsumsi'),
);
cek(
  'laporan yang benar: tidak ada salah hitung',
  r.periksa.salah.length === 0,
  JSON.stringify(r.periksa.salah),
);
const simpan = nodesUntukSimpan(r);
cek(
  'isi simpanan: angka hanya di Item, induk menunjuk baris sebelumnya',
  simpan.every((n, i) => n.induk < i && (n.tingkat === 'item') === 'pagu' in n) &&
    simpan.find((n) => n.kode === '000002').realisasiIni === -5000,
);
for (const [nama, xlsx] of [
  ['teks bersama (sharedStrings)', { bersama: true }],
  ['tanpa kompresi', { kompres: false }],
]) {
  const x = await baca({}, xlsx);
  cek(`hasil sama untuk ${nama}`, JSON.stringify(x.simpul) === JSON.stringify(r.simpul));
}
const sp2d = await baca({ judul: 'LAPORAN REALISASI SP2D DETAIL TA 2026' });
cek('laporan Realisasi SP2D dikenali', sp2d.laporan === 'realisasi');

// ─── Pemeriksaan hitungan ────────────────────────────────────────────────────

const salahAkun = await baca({ akun: angka(3100000, 250000, 45000) });
cek(
  'jumlah Akun ≠ jumlah Item terdeteksi dengan baris & angkanya',
  salahAkun.periksa.salah.some(
    (s) =>
      s.kode === '521211' && s.baris === 12 && s.tertulis === 3100000 && s.seharusnya === 3000000,
  ),
  JSON.stringify(salahAkun.periksa.salah),
);
const sisaSalah = [...I1];
sisaSalah[6] += 1000;
cek(
  'sisa yang tidak sama dengan pagu − realisasi terdeteksi',
  (await baca({ i1: sisaSalah })).periksa.salah.some(
    (s) => s.kode === '000001' && /Sisa/.test(s.kolom),
  ),
);
const lewat = await baca({ i1: angka(1000000, 1200000) });
cek(
  'realisasi melebihi pagu = catatan, bukan salah hitung',
  lewat.periksa.lewatPagu.length === 1 && lewat.periksa.salah.length === 0,
);
const berkunci = await baca({ i1: angka(1000000, 0, 0, 100000) });
cek('Lock Pagu dicatat', berkunci.periksa.berkunci.length === 1 && !berkunci.periksa.salah.length);

// ─── Penolakan ───────────────────────────────────────────────────────────────

const tolak = async (nama, janji, pola) => {
  const p = await pesanGalat(janji);
  cek(nama, pola.test(p), p || 'tidak ditolak');
};
await tolak('satker lain ditolak', baca({ satker: '123456' }), /123456/);
await tolak(
  'kode kembar ditolak',
  baca({ tambahan: [['000001. Kembar', null, ...I3]] }),
  /Kode kembar: 000001/,
);
await tolak(
  'baris tak dikenali ditolak dengan nomor barisnya',
  baca({ tambahan: [['XYZ-1', 'Baris aneh', ...I3]] }),
  /Baris 19 tidak dikenali/,
);
await tolak(
  'periode beda tahun ditolak',
  baca({ periode: 'Periode Desember 2025' }),
  /berbeda dengan tahun anggaran/,
);
await tolak('Excel lain ditolak', bacaFaDetail(buatXlsx([['Nama'], ['Contoh']])), /FA Detail/);
await tolak(
  '.csv ditolak',
  bacaFaDetail(new TextEncoder().encode('a;b;c\n'.repeat(9)).buffer),
  /bukan Excel/,
);
const xls = new Uint8Array(64);
xls.set([0xd0, 0xcf, 0x11, 0xe0]);
await tolak('.xls lama ditolak', bacaFaDetail(xls.buffer), /format lama/);

// ─── Pembanding versi ────────────────────────────────────────────────────────

/** Simpul laporan → node versi seperti di Firestore; kode lama 'A' dan '1' ikut diuji. */
const keNodes = (lap, kodeLama = false) => [
  { id: 'V', tingkat: 'tahun', nama: 'Versi 1' },
  ...lap.simpul.map((n, i) => ({
    id: `n${i}`,
    indukId: n.induk < 0 ? 'V' : `n${n.induk}`,
    tingkat: n.tingkat,
    kode: kodeLama ? n.kode.replace(/^0A$/, 'A').replace(/^00000/, '') : n.kode,
    nama: n.nama,
    aktif: true,
    ...(n.tingkat === 'item'
      ? {
          pagu: n.angka.pagu,
          realisasiLalu: n.angka.realisasiLalu,
          realisasiIni: n.angka.realisasiIni,
        }
      : {}),
  })),
];
const ringkas = (h) => JSON.stringify({ ...h.jumlah, saran: h.saran });
const sama = bandingkan(r, keNodes(r, true));
cek(
  'isi sama (kode lama A = 0A, 1 = 000001) → tidak ada perubahan, saran timpa',
  sama.saran === 'timpa' && sama.jumlah.sama === 3 && sama.baris.length === 3,
  ringkas(sama),
);
const naik = await baca({ i1: angka(1000000, 300000, 100000) });
const hanyaReal = bandingkan(naik, keNodes(r));
cek(
  'hanya realisasi berubah → saran timpa',
  hanyaReal.saran === 'timpa' && hanyaReal.jumlah.realisasi === 1 && !hanyaReal.jumlah.turun,
  ringkas(hanyaReal),
);
cek('realisasi berkurang ditandai', bandingkan(r, keNodes(naik)).jumlah.turun === 1);
const revisi = await baca({ i1: angka(1500000, 250000, 50000) });
const nodesManual = keNodes(r).map((n) =>
  n.tingkat === 'item' && n.pagu === 1000000 ? { ...n, diubahManual: true } : n,
);
nodesManual.push({ ...nodesManual.at(-1), id: 'x', kode: '000009', nama: 'Sudah dicabut' });
const beda = bandingkan(revisi, nodesManual);
cek(
  'pagu berubah & Item hilang → saran versi baru; hasil edit manual disebut',
  beda.saran === 'baru' &&
    beda.jumlah.pagu === 1 &&
    beda.jumlah.hilang === 1 &&
    beda.jumlah.manual === 1,
  ringkas(beda),
);
const totalNode = (nodes, f) => nodes.reduce((t, n) => t + (f(n) || 0), 0);
const totalLama = jumlahkan(beda.baris, 'lama');
const totalBaru = jumlahkan(beda.baris, 'baru');
cek(
  'jumlah baris rekapan = jumlah seluruh Item versi lama & berkas',
  totalLama.pagu === totalNode(nodesManual, (n) => n.pagu) &&
    totalBaru.pagu === totalNode(revisi.simpul, (n) => n.tingkat === 'item' && n.angka.pagu) &&
    totalBaru.sisa === totalNode(revisi.simpul, (n) => n.tingkat === 'item' && n.angka.sisa),
  JSON.stringify({ totalLama, totalBaru }),
);
const lockLama = keNodes(r).map((n) => (n.tingkat === 'item' ? { ...n, lockPagu: 7 } : n));
const bedaLock = bandingkan(r, lockLama).baris.filter((b) => b.kelompok.includes('pagu'));
cek(
  'hanya Lock Pagu berubah → ikut tercatat dengan angka lama & baru',
  bedaLock.length > 0 && bedaLock.every((b) => b.lama.lock === 7 && b.baru.lock !== 7),
  JSON.stringify(bedaLock),
);
const akunMati = keNodes(r).map((n) => (n.tingkat === 'akun' ? { ...n, aktif: false } : n));
const hidupLagi = bandingkan(r, akunMati);
cek(
  'Item di bawah Akun nonaktif tidak dihitung sebagai isi lama',
  jumlahkan(hidupLagi.baris, 'lama').pagu === 0 && hidupLagi.jumlah.sama === 0,
  ringkas(hidupLagi),
);
const pertama = bandingkan(r, []);
cek(
  'belum ada versi → semua data baru, saran versi baru',
  pertama.saran === 'baru' && pertama.jumlah.baru === r.simpul.length,
  ringkas(pertama),
);
cek(
  'data hilang tampil di sebelah saudaranya (urut kode)',
  beda.baris.every((b, i) => !i || beda.baris[i - 1].kunci <= b.kunci),
);
cek(
  'peringatan laporan lebih lama & beda jenis',
  peringatanSumber({ ...sp2d, periode: '2026-10' }, r).join() === 'lama,jenis' &&
    peringatanSumber(r, r).length === 0,
);

// ─── Versi berlaku & pindah versi (form LPJ) ─────────────────────────────────

const daftarVersi = [
  { id: 'a', berlakuMulai: '2026-01-01' },
  { id: 'b', berlakuMulai: '2026-06-01' },
  { id: 'c', berlakuMulai: '' },
];
cek(
  'versi berlaku mengikuti tanggal; sebelum versi pertama → versi pertama; nonaktif dilewati',
  versiPada(daftarVersi, '2026-05-31')?.id === 'a' &&
    versiPada(daftarVersi, '2026-06-01')?.id === 'b' &&
    versiPada(daftarVersi, '2025-12-31')?.id === 'a' &&
    versiPada([daftarVersi[2]], '2026-06-01') === null,
);
const tujuan = keNodes(r);
const makLama = { kode: 'BF 6161 BAA 001 051 A 521211', akunNodeId: 'lama', tahunNodeId: 'L' };
const pindah = pindahVersi(tujuan, makLama, [
  { barisId: '1', itemNodeId: 'x1', salinan: { itemKode: '1' } },
  { barisId: '2', itemNodeId: 'x2', salinan: { itemKode: '000099' } },
]);
const itemPindah = tujuan.find((n) => n.id === pindah.transaksi[0].itemNodeId);
cek(
  'MAK & Item dipindah ke kode yang sama; Item yang tidak ada dikosongkan',
  pindah.mak?.kode === 'BF 6161 BAA 001 051 0A 521211' &&
    itemPindah?.nama === 'Bahan rapat & konsumsi' &&
    pindah.transaksi[1].itemNodeId === '' &&
    pindah.hilang === 1,
  JSON.stringify(pindah),
);
cek(
  'kode MAK yang tidak ada di versi tujuan → harus dipilih ulang',
  pindahVersi(tujuan, { ...makLama, kode: 'BF 6161 BAA 001 051 0A 999999' }).mak === null,
);

console.log(`\n${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
