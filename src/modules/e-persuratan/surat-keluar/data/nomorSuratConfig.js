/** Konstanta halaman Penomoran Surat (NomorSurat.js purwarupa admin). */

// Tingkat kode surat (`surat_kode.tingkat` 0–3), sama dengan SuratForm
export const HIERARKI_KODE = ['KOP', 'Kode surat 1', 'Kode surat 2', 'Kode surat 3'];

/**
 * Awal nomor surat: KOP + "/" + Kode surat 1–3 digabung titik (mis. WIM.20.IMI.3/UM.02.01).
 * Sama dengan Function `terbitkanNomorSurat`.
 */
export const prefixKode = ([kop, ...lanjut] = []) =>
  [
    kop?.kode,
    lanjut
      .map((k) => k.kode)
      .filter(Boolean)
      .join('.'),
  ]
    .filter(Boolean)
    .join('/');

/**
 * Format nomor: prefix kode + "/" + nomor urut 4 digit + "/" + tahun surat
 * (mis. WIM.20.IMI.3/UM.02.01/0003/2026). Nomor urut mulai lagi dari 1 tiap tahun surat.
 */
export const formatNomorSurat = (kodeList, urut, tahun) =>
  `${prefixKode(kodeList)}/${String(urut).padStart(4, '0')}/${tahun || '…'}`;

/**
 * Label pilihan kode surat: "KODE - Nama". Nama yang hanya mengulang kodenya (mis. KOP hasil
 * Impor CSV tanpa kolom keterangan: "KOP WIM.20.IMI.3") tidak ditampilkan lagi.
 * @param {{ kode?: string, name?: string, nameAsli?: string }} n  node tampil useKodeSurat
 */
export function labelKode(n) {
  const kode = String(n?.kode || '').trim();
  const nama = String(n?.nameAsli ?? n?.name ?? '').trim();
  if (!kode) return nama;
  return !nama || nama === kode || nama === `KOP ${kode}` ? kode : `${kode} - ${nama}`;
}
