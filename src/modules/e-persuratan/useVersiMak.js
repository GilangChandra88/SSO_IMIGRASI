/**
 * Versi MAK (`mak_node`, docs/skema-database.md §5.3) untuk MAK Setup, form LPJ, dan verifikasi:
 * daftar versi satu tahun anggaran (node akar saja) dan pohon satu versi (≤5.000 node). Keduanya
 * dibaca SATU kali per sesi lewat listener bersama, dan baru dianggap selesai dimuat setelah jawaban
 * server tiba (`utuh`): baris akar versi sudah ada di cache dari kueri daftar versi.
 */
import { useMemo } from 'react';
import { collection, limit, query, where } from 'firebase/firestore';
import { db } from '@/config/firebase';
import { KOLEKSI } from '@/config/koleksi';
import { LIMIT_KUERI } from '@/utils/batas';
import { usePantauBersama } from '@/utils/usePantauBersama';
import { versiPada } from './makPohon';

const milis = (t) => (typeof t?.toMillis === 'function' ? t.toMillis() : Infinity);

/**
 * @param {number} [tahunAnggaran]  kosong = belum dipilih (tidak membaca apa pun)
 * @returns {{ daftar: object[], memuat: boolean, galat: Error|null }}  versi terbaru dibuat lebih dulu
 */
export function useDaftarVersiMak(tahunAnggaran) {
  const tahun = Number.isInteger(tahunAnggaran) ? tahunAnggaran : null;
  const { data, memuat, galat } = usePantauBersama(
    tahun ? `mak_versi:${tahun}` : null,
    () =>
      query(
        collection(db, KOLEKSI.makNode),
        where('tahunAnggaran', '==', tahun),
        where('tingkat', '==', 'tahun'),
        limit(LIMIT_KUERI.makVersi),
      ),
    { tahanMs: Infinity, pesan: 'Gagal memuat versi MAK.', utuh: true },
  );
  return useMemo(() => {
    // Versi tanpa versiId = data lama yang belum disesuaikan skrip pasangVersiMak
    const daftar = (data || [])
      .filter((v) => v.versiId)
      .sort((a, b) => milis(b.dibuatPada) - milis(a.dibuatPada));
    return { daftar, memuat, galat };
  }, [data, memuat, galat]);
}

/**
 * Semua node satu versi MAK, termasuk akarnya.
 * @param {string|null} versiId  kosong = tidak membaca apa pun
 * @returns {{ nodes: object[], byId: Record<string, object>, memuat: boolean, galat: Error|null }}
 */
export function useNodeVersi(versiId) {
  const id = versiId || null;
  const { data, memuat, galat } = usePantauBersama(
    id ? `mak_node:${id}` : null,
    () =>
      query(
        collection(db, KOLEKSI.makNode),
        where('versiId', '==', id),
        limit(LIMIT_KUERI.makNode),
      ),
    { tahanMs: Infinity, pesan: 'Gagal memuat data MAK.', utuh: true },
  );
  return useMemo(() => {
    const nodes = data || [];
    return { nodes, byId: Object.fromEntries(nodes.map((n) => [n.id, n])), memuat, galat };
  }, [data, memuat, galat]);
}

/**
 * Pohon versi MAK yang berlaku pada `tanggal` di satu tahun anggaran.
 * @param {number|null} tahunAnggaran  null = tidak membaca apa pun
 * @param {string} tanggal  'YYYY-MM-DD'
 * @param {string} [versiTetap]  ID versi yang dipaksakan (berkas bernomor tetap di versinya)
 * @returns {{ versi: object|null, nodes: object[], byId: object, memuat: boolean, galat: Error|null }}
 */
export function useMakBerlaku(tahunAnggaran, tanggal, versiTetap = '') {
  const { daftar, memuat, galat } = useDaftarVersiMak(tahunAnggaran);
  const versi = useMemo(
    () => daftar.find((v) => v.id === versiTetap) || versiPada(daftar, tanggal),
    [daftar, tanggal, versiTetap],
  );
  const isi = useNodeVersi(versi?.id);
  return { ...isi, versi, memuat: memuat || isi.memuat, galat: galat || isi.galat };
}
