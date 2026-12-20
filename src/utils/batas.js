/**
 * Batas panjang teks, jumlah daftar, ukuran berkas, dan limit kueri.
 * Angkanya SAMA dengan firestore.rules / storage.rules (docs/skema-database.md). Form memakai
 * konstanta ini supaya pengguna melihat pesan yang jelas sebelum ditolak server; mengubah angka
 * di sini wajib diikuti perubahan rules + uji (scripts/uji-rules.mjs) di PR yang sama.
 */

/** Panjang maksimum teks (karakter). */
export const PANJANG = Object.freeze({
  namaPegawai: 120,
  gelar: 60, // gelarDepan & gelarBelakang pegawai (sama dengan rules)
  namaMaster: 160, // pangkat, jabatan, unit kerja
  kodeUnit: 20,
  singkatanUnit: 30, // label pendek unit (dipakai sebagai seksi di modul lain)
  alamat: 300,
  emailPribadi: 120,
  uraianBerkas: 220,
  teksLaporan: 5000, // tiap bagian Laporan Kegiatan
  judulLaporan: 300, // judul Laporan Kegiatan
  tempatTerbit: 60, // "Dikeluarkan di" Laporan Kegiatan
  labelBukti: 120,
  pesanUcapan: 200,
  namaKegiatan: 120, // pegawai_kegiatan: nama & tempat
  keteranganKegiatan: 300,
  keteranganHadir: 150, // per pegawai di peta kehadiran (dijaga klien; rules tidak bisa memeriksa isi peta)
  namaAbsensi: 120, // pegawai_absensi: nama rekapan
  keteranganAbsensi: 300,
  namaMesinAbsen: 120, // nama pegawai di mesin absensi (kolom Nama CSV)
  alasanKoreksiAbsen: 200, // alasan penyesuaian jam rekap absensi
  alasanBatal: 300,
  kodeMak: 40,
  namaMak: 300,
  namaVersiMak: 80,
  nomorDipa: 120,
  nomorKwitansi: 60, // no. kwitansi SAKTI (keuangan/status.sakti)
  kodeSurat: 20,
  namaKodeSurat: 200,
  perihalSurat: 300, // surat_nomor.perihal (Function terbitkanNomorSurat)
  tujuanSurat: 200,
  namaBarang: 200,
  satuanBarang: 30,
  namaPemasok: 200,
  namaBerkas: 200,
  namaAnggota: 100,
  keteranganKoperasi: 200,
  pemasok: 100,
  namaPembayaran: 40,
  namaAkun: 100,
  namaKategoriKantin: 80,
  barkode: 64,
  keteranganKas: 200, // transfer kas koperasi
});

/** Jumlah maksimum isi daftar. */
export const JUMLAH = Object.freeze({
  transaksi: 100,
  fotoLaporan: 10,
  lampiranPerJenis: 10, // foto & nota Non-Perjadin
  fotoPegawai: 9,
  pesertaKegiatan: 500, // isi peta kehadiran satu kegiatan
  noAbsenPerImpor: 300, // No. mesin dalam satu impor absensi (peta pindaian)
  imporAbsensi: 100, // impor dalam satu rekapan absensi
  barangKeluar: 50,
  berkasDrpp: 100, // LPJ pada satu DRPP (Function buatDrpp/ubahDaftarDrpp)
});

const KB = 1024;
const MB = 1024 * KB;

/** Ukuran maksimum berkas per folder Storage (byte). */
export const UKURAN_BERKAS = Object.freeze({
  lpjTte: 5 * MB,
  lpjLaporan: 300 * KB,
  lpjLampiran: 1 * MB,
  lpjBukti: 5 * MB,
  lpjKeuangan: 10 * MB,
  drpp: 10 * MB,
  pegawaiThumb: 60 * KB,
  pegawaiFoto: 300 * KB,
});

/** Batas limit() kueri daftar yang diterima rules (skema §9). */
export const LIMIT_KUERI = Object.freeze({
  halaman: 50, // daftar berhalaman umum: lpj_ringkas, lpj_drpp
  realisasi: 100,
  perubahanMak: 100, // mak_perubahan per tahun anggaran (History MAK)
  nomorSurat: 100,
  kodeSurat: 2000,
  makNode: 5000, // node satu versi MAK
  makVersi: 100, // versi MAK per tahun anggaran
  pegawaiRingkas: 500,
  masterPegawai: 200, // pangkat, jabatan, unit kerja, pejabat
  kontakPegawai: 500,
  kegiatanPegawai: 200, // pegawai_kegiatan per tahun/semester
  rekapHadir: 10, // pegawai_rekap_hadir per tahun (2 dokumen)
  rekapAbsensi: 200, // pegawai_absensi (daftar rekapan)
  imporAbsensi: 100, // pegawai_absensi/{id}/impor (= JUMLAH.imporAbsensi)
  noAbsen: 500, // pegawai_no_absen (pemetaan No. mesin → pegawai)
  koreksiAbsensi: 2000, // pegawai_absensi/{id}/koreksi per bulan (±60 pegawai × 31 hari)
  transaksiInventory: 200,
  kategoriInventory: 500,
  barangInventory: 2000,
  pemasokInventory: 1000,
  saldoInventory: 20, // inventory_saldo: satu dokumen per tahun
  ucapan: 200,
  buktiBerkas: 200, // lpj_berkas/{id}/bukti
  riwayatBerkas: 100, // lpj_berkas/{id}/riwayat
  jurnalKoperasi: 50, // koperasi_jurnal per halaman
  rekapKoperasi: 20,
  anggotaKoperasi: 1000,
  simpananKoperasi: 50, // koperasi_simpanan per halaman
  bukuAnggota: 200, // koperasi_simpanan satu anggota
  transaksiUmum: 50,
  pembelianKantin: 50,
  utangKantin: 100,
  opnameKantin: 50,
  pembayaranKantin: 50,
  akunKoperasi: 300,
  kategoriKantin: 200,
  barangKantin: 1000,
  historyKasir: 50, // koperasi_kantin_transaksi per halaman
  flowKas: 50, // koperasi_kas_mutasi per halaman
});
