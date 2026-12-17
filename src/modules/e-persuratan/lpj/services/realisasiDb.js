/**
 * Realisasi MAK (`mak_realisasi`, ditulis Function) untuk halaman Verifikasi. Hanya Keuangan yang
 * boleh membacanya (rules).
 */
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '@/config/firebase';
import { KOLEKSI } from '@/config/koleksi';
import { LIMIT_KUERI } from '@/utils/batas';
import { makOf } from '../utils/lpjLogic';
import { ambilRingkas } from './berkasDb';

const MAKS_BERKAS = 20; // LPJ lain yang diperiksa tahapnya

/** Kode tersimpan & bentuk lamanya: Sub Komponen '0A' = 'A', Item '000001' = '1'. */
const varianMak = (kode) => [...new Set([kode, kode.replace(/ 0([A-Z]) /, ' $1 ')])];
const varianItem = (kode) => [
  ...new Set([kode, kode.padStart(6, '0'), kode.replace(/^0+(?=\d)/, '')]),
];

/**
 * LPJ lain pada Item MAK yang sama yang pembayarannya belum selesai (tahap Transfer belum dilewati),
 * jadi kemungkinan belum ikut terhitung di realisasi SAKTI.
 * @param {object} berkas  berkas yang sedang diverifikasi
 * @param {string[]} kodeItem
 * @returns {Promise<{ id: string, nomorLpj: string, jumlah: number }[]>}  jumlah = total di Item itu
 */
export async function lpjLainBelumDibayar(berkas, kodeItem) {
  const makKode = makOf(berkas)?.kode;
  const daftarKode = [...new Set(kodeItem.filter(Boolean))];
  if (!makKode || !daftarKode.length) return [];
  const hasil = await Promise.all(
    daftarKode.map((kode) =>
      getDocs(
        query(
          collection(db, KOLEKSI.makRealisasi),
          where('tahunAnggaran', '==', berkas.tahunAnggaran),
          where('status', '==', 'aktif'),
          where('salinan.makKode', 'in', varianMak(makKode)),
          where('salinan.itemKode', 'in', varianItem(kode)),
          limit(LIMIT_KUERI.realisasi),
        ),
      ),
    ),
  );
  const perBerkas = new Map();
  hasil
    .flatMap((snap) => snap.docs)
    .forEach((d) => {
      const { berkasId, nomorLpj, jumlah } = d.data();
      if (berkasId === berkas.id) return;
      const ada = perBerkas.get(berkasId) || { id: berkasId, nomorLpj, jumlah: 0 };
      ada.jumlah += jumlah || 0;
      perBerkas.set(berkasId, ada);
    });
  // LPJ terbaru lebih mungkin belum dibayar
  const lain = [...perBerkas.values()]
    .sort((a, b) => String(b.nomorLpj).localeCompare(String(a.nomorLpj)))
    .slice(0, MAKS_BERKAS);
  const ringkas = await Promise.all(lain.map((l) => ambilRingkas(l.id)));
  return lain.filter((_, i) => ringkas[i] && ringkas[i].keuangan?.transfer !== true);
}
