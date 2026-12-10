/** Konstanta halaman Penomoran Surat (NomorSurat.js purwarupa admin). */

// Tingkat kode surat (`surat_kode.tingkat` 0–3), sama dengan SuratForm
export const HIERARKI_KODE = ['KOP', 'Kode surat 1', 'Kode surat 2', 'Kode surat 3'];

/** Kode tiap tingkat yang terisi, digabung titik (awal nomor surat SuratForm). */
export const prefixKode = (kodeList) =>
  kodeList
    .map((k) => k.kode)
    .filter(Boolean)
    .join('.');

/** Format nomor sama dengan SuratForm: prefix kode + "-" + nomor urut 4 digit. */
export const formatNomorSurat = (kodeList, urut) =>
  `${prefixKode(kodeList)}-${String(urut).padStart(4, '0')}`;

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
