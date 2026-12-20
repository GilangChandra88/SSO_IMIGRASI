/**
 * Pasangan KRO → urusan/subseksi per tahun anggaran (`mak_kro_unit/{tahun}`, docs/skema-database.md
 * §5.3), ditulis Keuangan lewat rules dan dibaca semua pegawai di Ringkasan Pagu. Kunci peta = jalur
 * kode baku KRO (`indeksKunci`), sehingga berlaku untuk semua versi MAK tahun itu.
 */
import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '@/config/firebase';
import { KOLEKSI } from '@/config/koleksi';

/** Batas jumlah pasangan per tahun (sama dengan rules `kroUnitSah`). */
export const MAKS_KRO_UNIT = 500;

export const refKroUnit = (tahun) => doc(db, KOLEKSI.makKroUnit, String(tahun));

/**
 * Simpan perubahan pasangan di atas isi terbaru server (bukan menimpa seluruh peta), supaya dua
 * orang yang menyimpan bersamaan tidak saling menghapus pasangan yang tidak mereka sentuh.
 * @param {number} tahun
 * @param {Record<string, string>} ubahan  kunciKro → unitId ('' = lepaskan pasangan)
 * @param {string} uid
 * @returns {Promise<number>}  jumlah pasangan sesudah disimpan
 */
export function simpanKroUnit(tahun, ubahan, uid) {
  const ref = refKroUnit(tahun);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const peta = { ...(snap.exists() ? snap.data().kroUnit || {} : {}) };
    Object.entries(ubahan).forEach(([kunci, unitId]) => {
      if (unitId) peta[kunci] = unitId;
      else delete peta[kunci];
    });
    const jumlah = Object.keys(peta).length;
    if (jumlah > MAKS_KRO_UNIT) {
      throw Object.assign(new Error('terlalu banyak'), {
        pesan: `Pasangan KRO maksimal ${MAKS_KRO_UNIT} per tahun anggaran.`,
      });
    }
    const jejak = { diubahPada: serverTimestamp(), diubahOleh: uid };
    if (snap.exists()) tx.update(ref, { kroUnit: peta, ...jejak });
    else {
      tx.set(ref, {
        tahunAnggaran: tahun,
        kroUnit: peta,
        dibuatPada: serverTimestamp(),
        dibuatOleh: uid,
        ...jejak,
      });
    }
    return jumlah;
  });
}
