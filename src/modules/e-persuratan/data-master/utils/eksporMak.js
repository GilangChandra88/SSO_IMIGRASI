/**
 * Ekspor Rekap MAK ke Excel (tombol Export di MAK Setup): satu versi MAK dari Program sampai Item,
 * lengkap dengan pagu, realisasi, dan sisa. Angkanya dari `buatAgregat`, jadi sama dengan layar.
 * Semua tingkat selalu ikut walau cabangnya sedang ditutup; di Excel tiap tingkat bisa dilipat
 * lewat tombol angka di kiri atas.
 */
import { tanggalIso } from '@/utils/nilai';
import { TIPE_XLSX, buatXlsx, simpanBerkas } from '@/utils/xlsx';
import { LABEL_TINGKAT, TINGKAT_MAK, namaPeriode } from '../../makPohon';
import { formatTanggalID } from './makUtils';

const RUPIAH = '#,##0;[Red]-#,##0;"-"';
const PERSEN = '0.0%';
const GARIS = 'CBD3DE';
const TINGKAT = TINGKAT_MAK.slice(1).map((t) => LABEL_TINGKAT[t]); // Program … Item
const MAKS_LIPAT = 7; // batas tingkat lipatan Excel

// Tiga tingkat teratas berlatar (makin dalam makin muda), lalu tebal sampai Akun, Item biasa
const LATAR = ['C7D6EC', 'DCE6F4', 'EDF2FA'];

/** Gaya sel per tingkat: teks, kode, uraian (menjorok menurut tingkat), rupiah, dan persen. */
function gayaBaris() {
  const gaya = {};
  const tambah = (kunci, dasar, indent) => {
    gaya[`${kunci}-teks`] = { ...dasar, bungkus: true };
    gaya[`${kunci}-uraian`] = { ...dasar, bungkus: true, rata: 'left', indent };
    gaya[`${kunci}-rupiah`] = { ...dasar, bungkus: true, rata: 'right', format: RUPIAH };
    gaya[`${kunci}-persen`] = { ...dasar, bungkus: true, rata: 'right', format: PERSEN };
  };
  TINGKAT.forEach((label, i) =>
    tambah(label, { garis: GARIS, latar: LATAR[i], tebal: label !== LABEL_TINGKAT.item }, i),
  );
  tambah('jumlah', { garis: GARIS, latar: 'F6E7C8', tebal: true }, 0);
  return {
    ...gaya,
    judul: { tebal: true, ukuran: 14, warna: '0F2040' },
    sub: { ukuran: 10, warna: '51607A' },
    kepala: {
      tebal: true,
      warna: 'FFFFFF',
      latar: '0F2040',
      garis: GARIS,
      rata: 'center',
    },
    catatan: { miring: true, ukuran: 10, warna: '51607A' },
  };
}

/**
 * Susunan lembar Excel (tanpa mengunduh).
 * @param {{ versi: object, tahun: number, indeks: object, agregat: Function }} p
 *   indeks & agregat = `indeksHierarki` dan `buatAgregat` atas node tampilan MAK Setup
 */
export function lembarMak({ versi, tahun, indeks, agregat }) {
  const jumlah = agregat(versi.id);
  const kolom = [
    { judul: 'Tingkat', lebar: 14, isi: (n) => n.type, gaya: 'teks' },
    { judul: 'Kode', lebar: 12, isi: (n) => n.kode, gaya: 'teks' },
    { judul: 'Uraian', lebar: 62, isi: (n) => n.name, gaya: 'uraian' },
    { judul: 'Pagu', lebar: 18, isi: (n, a) => a.pagu, gaya: 'rupiah' },
    // Sama dengan layar: Lock Pagu hanya ada bila terisi
    ...(jumlah.lock !== 0
      ? [{ judul: 'Lock Pagu', lebar: 16, isi: (n, a) => a.lock, gaya: 'rupiah' }]
      : []),
    { judul: 'Realisasi Periode Lalu', lebar: 24, isi: (n, a) => a.lalu, gaya: 'rupiah' },
    { judul: 'Realisasi Periode Ini', lebar: 23, isi: (n, a) => a.ini, gaya: 'rupiah' },
    { judul: 'Total Realisasi', lebar: 18, isi: (n, a) => a.sampai, gaya: 'rupiah' },
    {
      judul: '% Realisasi',
      lebar: 12,
      isi: (n, a) => (a.pagu > 0 ? a.sampai / a.pagu : 0),
      gaya: 'persen',
    },
    { judul: 'Sisa Pagu', lebar: 18, isi: (n, a) => a.sisa, gaya: 'rupiah' },
  ];
  const baris = [];
  const tingkat = [];
  const gabung = [];
  const tulis = (sel, lipat = 0) => {
    baris.push(sel);
    tingkat.push(lipat);
  };
  const tulisLebar = (teks, gaya) => {
    tulis([{ v: teks, gaya }]);
    gabung.push(`A${baris.length}:${String.fromCharCode(64 + kolom.length)}${baris.length}`);
  };

  tulisLebar(`REKAP MAK TAHUN ANGGARAN ${tahun}`, 'judul');
  tulisLebar('Kantor Imigrasi Kelas II TPI Buleleng', 'sub');
  tulisLebar(
    [
      versi.nama,
      versi.sumber && `Data SAKTI periode ${namaPeriode(versi.sumber.periode)}`,
      `Diekspor ${formatTanggalID(tanggalIso())}`,
    ]
      .filter(Boolean)
      .join(' · '),
    'sub',
  );
  tulis([]);
  tulis(kolom.map((k) => ({ v: k.judul, gaya: 'kepala' })));
  const barisKepala = baris.length;
  tulis(
    kolom.map((k) => ({
      v: { Tingkat: 'JUMLAH', Kode: '', Uraian: 'Seluruh program' }[k.judul] ?? k.isi(null, jumlah),
      gaya: `jumlah-${k.gaya}`,
    })),
  );
  const barisBeku = baris.length;

  let adaNonaktif = false;
  const jalan = (n, dalam) => {
    if (n.aktif === false) adaNonaktif = true;
    const a = agregat(n.id);
    tulis(
      kolom.map((k) => ({ v: k.isi(n, a), gaya: `${n.type}-${k.gaya}` })),
      Math.min(dalam, MAKS_LIPAT),
    );
    indeks.anakDari(n.id).forEach((c) => jalan(c, dalam + 1));
  };
  indeks.anakDari(versi.id).forEach((n) => jalan(n, 0));
  const barisAkhir = baris.length;

  tulis([]);
  tulisLebar(
    `Total Realisasi = periode lalu + periode ini. Sisa Pagu = Pagu − ${
      jumlah.lock !== 0 ? 'Lock Pagu − ' : ''
    }Total Realisasi.${adaNonaktif ? ' Baris bertanda "nonaktif" tidak ikut dijumlahkan.' : ''}`,
    'catatan',
  );

  return {
    nama: `Rekap MAK ${tahun}`,
    lebar: kolom.map((k) => k.lebar),
    baris,
    gaya: gayaBaris(),
    beku: barisBeku,
    gabung,
    tingkat,
    tinggi: { 0: 22, [barisKepala - 1]: 24 },
    teksAngka: `B${barisBeku + 1}:B${barisAkhir}`,
    cetak: { mendatar: true, ulangBaris: [barisKepala, barisKepala] },
  };
}

/** Buat lalu unduh Excel Rekap MAK; mengembalikan nama berkasnya. */
export function eksporMak(data) {
  const nama = `Rekap MAK ${data.tahun} - ${data.versi.nama}`
    .replace(/[\\/:*?"<>|]+/g, '-')
    .slice(0, 120)
    .trim();
  simpanBerkas(new Blob([buatXlsx([lembarMak(data)])], { type: TIPE_XLSX }), `${nama}.xlsx`);
  return `${nama}.xlsx`;
}
