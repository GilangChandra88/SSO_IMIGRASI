/**
 * Laporan Kegiatan Perjadin (bagian `laporan` berkas): isi otomatis A.4 Dasar & B.2 Waktu dan
 * Tempat, pilihan penanda tangan, dan perpindahan isian lama (teks biasa) ke teks bertanda.
 *
 * `laporan.format === 2` = isian sudah berupa teks bertanda (`@/utils/teksBerformat`) dari editor
 * di atas kertas. Berkas lama tanpa `format` tetap dicetak dengan aturan lama sampai disunting.
 */
import { dariTeksBiasa, teksKosong, tulisTeks } from '@/utils/teksBerformat';

export const FORMAT_LAPORAN = 2;

/** Pilihan penanda tangan Laporan Kegiatan: [kode, label, keterangan]. */
export const TTD_LAPORAN = [
  ['pelaksana', 'Semua pelaksana', 'Setiap pelaksana yang tercantum di SPBy menandatangani'],
  ['utama', 'Penanggung jawab', 'Hanya penanggung jawab yang Anda pilih'],
  ['keduanya', 'Keduanya', 'Semua pelaksana dan penanggung jawab yang Anda pilih'],
];

/**
 * Penanggung jawab (Orang) yang menandatangani Laporan Kegiatan, dipilih pengguna untuk laporan
 * itu sendiri; null = belum dipilih. Laporan yang selesai sebelum pilihan ini ada tidak punya
 * field `penanggungJawab`, jadi tetap dicetak dengan pelaksana utama seperti semula.
 */
export const penanggungJawabLaporan = (lap, utama) =>
  lap?.penanggungJawab ||
  (lap?.terkunci && lap.penanggungJawab === undefined ? utama : null) ||
  null;

// Ukuran kertas PDF Laporan Kegiatan (pt): A4, F4/Folio 21,5 × 33 cm
export const UKURAN_KERTAS = {
  A4: { label: 'A4', keterangan: 'A4 (21 × 29,7 cm)', pt: 'A4' },
  F4: { label: 'F4', keterangan: 'F4 / Folio (21,5 × 33 cm)', pt: [609.45, 935.43] },
};

const BULAN = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

/** "2026-03-02" → "02 Maret 2026" (format tanggal Laporan Kegiatan). */
export function tanggalPanjang(iso) {
  const [y, m, d] = String(iso || '')
    .split('-')
    .map(Number);
  return y && m && d ? `${String(d).padStart(2, '0')} ${BULAN[m - 1]} ${y}` : '';
}

/** A.4 Dasar otomatis: dasar Surat Perintah + teks DIPA sebagai daftar a., b., c. */
export function dasarOtomatis(dasar) {
  return tulisTeks(
    (dasar || [])
      .filter((d) => String(d || '').trim())
      .map((d) => ({
        jenis: 'li',
        tingkat: 0,
        penanda: 'huruf',
        isi: [{ teks: String(d).trim() }],
      })),
  );
}

/** B.2 Waktu dan Tempat otomatis dari tanggal berangkat–kembali & tujuan SPD. */
export function waktuTempatOtomatis(spd) {
  const berangkat = tanggalPanjang(spd?.berangkat);
  const kembali = tanggalPanjang(spd?.kembali);
  const waktu = berangkat
    ? `${berangkat}${kembali && spd.kembali !== spd.berangkat ? ` s.d. ${kembali}` : ''}`
    : '[tanggal kegiatan]';
  const teks = `Kegiatan dilaksanakan pada tanggal ${waktu} bertempat di ${spd?.tujuan || '[tempat kegiatan]'}.`;
  return dariTeksBiasa(teks);
}

/** Isi A.4/B.2 yang dicetak: isian sendiri, atau isi otomatis bila dikosongkan. */
export const isiAtauOtomatis = (isi, otomatis) => (teksKosong(isi) ? otomatis : isi);

/**
 * Isian laporan lama (teks biasa) → teks bertanda, tampilannya sama dengan cetakan lama:
 * setiap baris satu paragraf, "Hasil yang dicapai" bernomor bila lebih dari satu baris, dan
 * Rekomendasi (berkas lama) digabung ke Simpulan dan Saran.
 */
export function laporanFormatBaru(lap, { judul = '' } = {}) {
  if (lap?.format === FORMAT_LAPORAN) return { ...lap, judul: lap.judul || judul };
  const biasa = (t) => dariTeksBiasa(t);
  return {
    ...lap,
    format: FORMAT_LAPORAN,
    judul: lap?.judul || judul,
    pendahuluan: biasa(lap?.pendahuluan),
    maksud: biasa(lap?.maksud),
    ruangLingkup: biasa(lap?.ruangLingkup),
    pelaksanaan: biasa(lap?.pelaksanaan),
    hasil: dariTeksBiasa(lap?.hasil, { daftar: 'angka' }),
    kesimpulan: biasa([lap?.kesimpulan, lap?.rekomendasi].filter(Boolean).join('\n')),
    penutup: biasa(lap?.penutup),
  };
}
