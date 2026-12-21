/**
 * Data halaman Ringkasan Pagu & Alokasi Pagu: node Item LPJ yang tercatat di versi MAK lain (beserta
 * induknya sampai Program), supaya realisasi LPJ dari versi sebelum revisi tetap masuk ke alokasinya,
 * dan pasangan KRO lama (`mak_kro_unit`, hanya-baca) untuk dimuat sekali ke Alokasi Pagu.
 */
import { useEffect, useMemo, useState } from 'react';
import { collection, doc, documentId, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '@/config/firebase';
import { KOLEKSI } from '@/config/koleksi';
import { showToast } from '@/utils/toastStore';
import { usePantauBersama } from '@/utils/usePantauBersama';

const PER_KUERI = 30; // batas operator `in` Firestore
const MAKS_PUTARAN = 9; // Item → … → Versi MAK

/**
 * Pasangan KRO → unit dari halaman Atur KRO lama (sebelum Alokasi Pagu), hanya untuk ditawarkan
 * sebagai setelan awal tahun yang belum punya alokasi.
 * @param {number|null} tahun  null = tidak membaca apa pun
 */
export function useKroUnitLama(tahun) {
  const { data, memuat } = usePantauBersama(
    Number.isInteger(tahun) ? `mak_kro_unit:${tahun}` : null,
    () => doc(db, KOLEKSI.makKroUnit, String(tahun)),
    { tahanMs: 0, pesan: 'Gagal memuat pasangan KRO lama.' },
  );
  return useMemo(() => ({ kroUnit: data?.kroUnit || {}, memuat }), [data, memuat]);
}

// Node MAK dari versi lain jarang berubah; disimpan selama halaman terbuka (logout memuat ulang).
const simpananNode = new Map();

async function ambilNode(ids) {
  const hasil = [];
  for (let i = 0; i < ids.length; i += PER_KUERI) {
    const potong = ids.slice(i, i + PER_KUERI);
    const snap = await getDocs(
      query(
        collection(db, KOLEKSI.makNode),
        where(documentId(), 'in', potong),
        limit(potong.length),
      ),
    );
    snap.docs.forEach((d) => hasil.push({ id: d.id, ...d.data() }));
  }
  return hasil;
}

/**
 * Node yang belum ada di `nodesDikenal` beserta induknya, dibaca bertahap per tingkat.
 * @param {string[]} ids  ID Item (mis. kunci `mak_rekap.item`)
 * @param {object[]} nodesDikenal  isi versi yang sudah dimuat
 * @returns {{ nodes: object[], memuat: boolean, memuatAwal: boolean }}  memuatAwal = belum pernah selesai
 */
export function useNodeLuarVersi(ids, nodesDikenal) {
  const dikenal = useMemo(() => new Set(nodesDikenal.map((n) => n.id)), [nodesDikenal]);
  const hilang = useMemo(
    () => [...new Set(ids)].filter((id) => !dikenal.has(id)).sort(),
    [ids, dikenal],
  );
  const kunci = hilang.join(',');
  const [keadaan, setKeadaan] = useState({ kunci: '', nodes: [] });

  useEffect(() => {
    if (!kunci) return undefined;
    let batal = false;
    (async () => {
      const kumpulan = new Map();
      let cari = kunci.split(',');
      try {
        for (let putaran = 0; cari.length && putaran < MAKS_PUTARAN; putaran++) {
          const belum = cari.filter((id) => !simpananNode.has(id));
          (await ambilNode(belum)).forEach((n) => simpananNode.set(n.id, n));
          belum.filter((id) => !simpananNode.has(id)).forEach((id) => simpananNode.set(id, null));
          const ketemu = cari.map((id) => simpananNode.get(id)).filter(Boolean);
          ketemu.forEach((n) => kumpulan.set(n.id, n));
          cari = [
            ...new Set(
              ketemu
                .filter((n) => n.tingkat !== 'tahun' && n.indukId)
                .map((n) => n.indukId)
                .filter((id) => !kumpulan.has(id) && !dikenal.has(id)),
            ),
          ];
        }
      } catch {
        showToast('Tidak punya akses atau gagal memuat sebagian data MAK.', 'error');
      }
      if (!batal) setKeadaan({ kunci, nodes: [...kumpulan.values()] });
    })();
    return () => {
      batal = true;
    };
  }, [kunci, dikenal]);

  if (!kunci) return { nodes: [], memuat: false, memuatAwal: false };
  // Selagi daftar baru dibaca, hasil sebelumnya tetap dipakai supaya halaman tidak berkedip
  const memuat = keadaan.kunci !== kunci;
  return { nodes: keadaan.nodes, memuat, memuatAwal: memuat && !keadaan.kunci };
}
