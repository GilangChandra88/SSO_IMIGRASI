/**
 * Supplier (penyedia barang/jasa, koleksi `lpj_penyedia`, docs/skema-database.md §5.2) yang bisa
 * dipilih sebagai pelaksana LPJ. Di berkas, supplier disalin sebagai `Orang` dengan
 * `pegawaiId: 'sup_<id>'`, `nip` = nomor identitas, dan `jenisIdentitas` (NIP/NIK/NPWP), supaya
 * semua alur pelaksana (transaksi, bukti, pelaksana utama, Function) tetap berjalan tanpa diubah.
 */

/** Awalan `pegawaiId` supplier di berkas (tidak ada di pegawai_ringkas). */
export const AWALAN_SUPPLIER = 'sup_';

/** Jenis identitas: id = nilai tersimpan, digit = jumlah angka yang sah (sama dengan rules). */
export const JENIS_IDENTITAS = [
  { id: 'nik', label: 'NIK', digit: [16], ket: '16 digit' },
  { id: 'npwp', label: 'NPWP', digit: [15, 16], ket: '15 atau 16 digit' },
  { id: 'nip', label: 'NIP', digit: [18], ket: '18 digit' },
];
const JENIS_BY_ID = Object.fromEntries(JENIS_IDENTITAS.map((j) => [j.id, j]));

/** Batas panjang isian (sama dengan rules `penyediaSah`). */
export const BATAS_SUPPLIER = { nama: 120, jabatan: 120, pangkat: 80 };

/** true bila Orang/pelaksana berkas adalah supplier. */
export const adalahSupplier = (p) => String(p?.pegawaiId || '').startsWith(AWALAN_SUPPLIER);

/** Label identitas pelaksana: 'NIP' untuk pegawai, jenis identitas untuk supplier. */
export const labelIdentitas = (p) =>
  (adalahSupplier(p) && JENIS_BY_ID[p.jenisIdentitas]?.label) || 'NIP';

/**
 * Nomor identitas pelaksana untuk teks dokumen: NIP pegawai apa adanya, nomor supplier bertanda
 * ('NIK. 5101…') supaya template PDF mencetak label yang benar (lihat labelId di
 * SuratPreviewCanvas.jsx). Supplier ber-NIP tetap tanpa tanda.
 */
export function nomorBertanda(p) {
  const nomor = p?.nip || '-';
  const label = labelIdentitas(p);
  return label === 'NIP' ? nomor : `${label}. ${nomor}`;
}

/** Salinan beku Orang dari dokumen supplier. */
export const keOrangSupplier = (s) => ({
  pegawaiId: `${AWALAN_SUPPLIER}${s.id}`,
  nama: s.nama || '',
  nip: s.nomorIdentitas || '',
  pangkat: s.pangkat || '',
  jabatan: s.jabatan || '',
  jenisIdentitas: s.jenisIdentitas || 'nik',
});

/** Isian form supplier kosong. */
export const supplierKosong = () => ({
  nama: '',
  jenisIdentitas: 'nik',
  nomorIdentitas: '',
  jabatan: '',
  pangkat: '',
});

/** Rapikan isian form (nomor hanya angka) sebelum diperiksa & disimpan. */
export const rapikanSupplier = (d) => ({
  nama: String(d.nama || '')
    .replace(/\s+/g, ' ')
    .trim(),
  jenisIdentitas: JENIS_BY_ID[d.jenisIdentitas] ? d.jenisIdentitas : 'nik',
  nomorIdentitas: String(d.nomorIdentitas || '').replace(/\D/g, ''),
  jabatan: String(d.jabatan || '').trim(),
  pangkat: String(d.pangkat || '').trim(),
});

/**
 * Periksa isian (sudah dirapikan). @returns {Record<string, string>} pesan galat per isian
 */
export function galatSupplier(d) {
  const g = {};
  const jenis = JENIS_BY_ID[d.jenisIdentitas];
  if (!d.nama) g.nama = 'Nama wajib diisi.';
  else if (d.nama.length > BATAS_SUPPLIER.nama)
    g.nama = `Maksimal ${BATAS_SUPPLIER.nama} karakter.`;
  if (!d.nomorIdentitas) g.nomorIdentitas = `${jenis.label} wajib diisi.`;
  else if (!jenis.digit.includes(d.nomorIdentitas.length)) {
    g.nomorIdentitas = `${jenis.label} harus ${jenis.ket} angka (sekarang ${d.nomorIdentitas.length}).`;
  }
  if (d.jabatan.length > BATAS_SUPPLIER.jabatan)
    g.jabatan = `Maksimal ${BATAS_SUPPLIER.jabatan} karakter.`;
  if (d.pangkat.length > BATAS_SUPPLIER.pangkat)
    g.pangkat = `Maksimal ${BATAS_SUPPLIER.pangkat} karakter.`;
  return g;
}
