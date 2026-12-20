/**
 * Foto dokumentasi Laporan Kegiatan (`laporan.foto`) untuk halaman lampiran PDF. resolveDokumen
 * hanya menyalin daftar Meta-nya (`data.lap_foto_berkas`); isi gambarnya diambil di sini lewat
 * getBlob() (tanpa link publik) tepat sebelum PDF disusun, sehingga cetakan selalu mengikuti
 * foto yang tersimpan saat itu — juga foto yang ditambah dari Detail LPJ setelah laporan selesai.
 */
import { ambilBlob } from '@/utils/berkasStorage';

const TIPE_PDF = ['image/jpeg', 'image/png']; // @react-pdf hanya menerima JPG/PNG

const keDataUrl = (blob) =>
  new Promise((ok, gagal) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => gagal(r.error);
    r.readAsDataURL(blob);
  });

/** true bila dokumen ini Laporan Kegiatan yang punya foto tetapi gambarnya belum dimuat. */
export const perluFotoLaporan = (dok) =>
  dok?.kind === 'pdf' && !dok.data?.lap_foto && (dok.data?.lap_foto_berkas || []).length > 0;

/**
 * Lengkapi data Laporan Kegiatan dengan gambar fotonya (`data.lap_foto`: data URL per foto, urut
 * sesuai unggahan; `null` = foto gagal dimuat, dicetak sebagai kotak keterangan). Dokumen lain
 * dikembalikan apa adanya.
 */
export async function lengkapiFotoLaporan(dok) {
  if (!perluFotoLaporan(dok)) return dok;
  const lap_foto = await Promise.all(
    dok.data.lap_foto_berkas.map(async (meta) => {
      try {
        const blob = await ambilBlob(meta.path);
        return TIPE_PDF.includes(blob.type) ? await keDataUrl(blob) : null;
      } catch {
        return null;
      }
    }),
  );
  return { ...dok, data: { ...dok.data, lap_foto } };
}
