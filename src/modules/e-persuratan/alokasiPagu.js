/**
 * Alokasi Pagu (docs/skema-database.md §5.3): unit kerja (urusan/subseksi) pemilik anggaran per
 * bagian MAK, satu dokumen per tahun anggaran `mak_alokasi_pagu/{tahun}` berisi peta
 * `alokasi: { [jalur kode baku (indeksKunci)]: unitId }`. Setelan boleh di tingkat mana pun (Program
 * s.d. Item) dan **turun ke bawah**: unit sebuah node = setelan pada node itu, atau pada leluhur
 * terdekat yang punya setelan. Karena kuncinya jalur kode, setelan berlaku untuk semua versi MAK
 * tahun itu. Dipakai MAK Setup (halaman Alokasi Pagu), Ringkasan Pagu, dan Lembar Verifikasi LPJ
 * (bagian bila pelaksana utamanya supplier).
 */
import { useMemo } from 'react';
import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '@/config/firebase';
import { KOLEKSI } from '@/config/koleksi';
import { tingkatUnit } from '@/utils/unitKerja';
import { usePantauBersama } from '@/utils/usePantauBersama';
import { indeksKunci } from './makPohon';

/** Batas jumlah setelan per tahun (sama dengan rules `alokasiPaguSah`). */
export const MAKS_ALOKASI = 1000;

export const refAlokasiPagu = (tahun) => doc(db, KOLEKSI.makAlokasiPagu, String(tahun));

/**
 * Setelan yang berlaku untuk node `id`: setelan node itu atau leluhur terdekatnya.
 * @param {Record<string, string>} alokasi  jalur kode → unitId
 * @param {Map<string, object>} byId  node MAK (boleh gabungan beberapa versi)
 * @param {(id: string) => string} kunci  `indeksKunci(...).kunci`
 * @param {string} id
 * @returns {{ kunci: string, nodeId: string, unitId: string } | null}
 */
export function setelanUntuk(alokasi, byId, kunci, id) {
  let n = byId.get(id);
  for (let i = 0; n && n.tingkat !== 'tahun' && i < 9; i++) {
    const k = kunci(n.id);
    if (k && alokasi[k]) return { kunci: k, nodeId: n.id, unitId: alokasi[k] };
    n = n.indukId ? byId.get(n.indukId) : null;
  }
  return null;
}

/**
 * Unit yang bisa dipilih untuk alokasi: urusan/subseksi, ditambah subbagian/seksi yang tidak punya
 * unit aktif di bawahnya. `aktifPohon` = `useUnitKerja().aktif` (urut pohon).
 * @returns {{ unit: object, induk: object|null }[]}
 */
export function unitPilihan(aktifPohon) {
  const byId = new Map(aktifPohon.map((u) => [u.id, u]));
  const punyaAnak = new Set(aktifPohon.map((u) => u.indukId).filter(Boolean));
  return aktifPohon
    .filter((u) => {
      const t = tingkatUnit(u.jenis);
      return t === 2 || (t === 1 && !punyaAnak.has(u.id));
    })
    .map((u) => {
      const induk = byId.get(u.indukId);
      return { unit: u, induk: induk && induk.jenis !== 'kantor' ? induk : null };
    });
}

/**
 * Unit alokasi untuk sekumpulan baris transaksi berkas: setelan yang berlaku untuk Item dengan
 * jumlah terbesar (dipakai "Bagian" Lembar Verifikasi bila pelaksana utamanya supplier).
 * @param {{ itemNodeId: string, jumlah: number }[]} transaksi
 * @param {object[]} nodes  isi versi MAK berkas
 * @param {Record<string, string>} alokasi
 * @param {Record<string, object>} unitById  unit kerja aktif
 * @returns {object|null}  unit kerja, atau null bila Item-nya belum dialokasikan
 */
export function unitAlokasiTransaksi(transaksi, nodes, alokasi, unitById) {
  const perItem = new Map();
  (transaksi || []).forEach((t) => {
    if (t?.itemNodeId)
      perItem.set(t.itemNodeId, (perItem.get(t.itemNodeId) || 0) + (t.jumlah || 0));
  });
  const itemId = [...perItem.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!itemId || !nodes.length) return null;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const s = setelanUntuk(alokasi, byId, indeksKunci(nodes).kunci, itemId);
  return (s && unitById[s.unitId]) || null;
}

/**
 * Setelan alokasi satu tahun anggaran (listener bersama).
 * @param {number|null} tahun  null = tidak membaca apa pun
 * @returns {{ ada: boolean, alokasi: Record<string, string>, memuat: boolean, galat: any }}
 */
export function useAlokasiPagu(tahun) {
  const { data, memuat, galat } = usePantauBersama(
    Number.isInteger(tahun) ? `mak_alokasi_pagu:${tahun}` : null,
    () => refAlokasiPagu(tahun),
    { tahanMs: Infinity, pesan: 'Gagal memuat alokasi pagu.' },
  );
  return useMemo(
    () => ({ ada: !!data, alokasi: data?.alokasi || {}, memuat, galat }),
    [data, memuat, galat],
  );
}

/**
 * Simpan perubahan setelan di atas isi terbaru server (bukan menimpa seluruh peta), supaya dua orang
 * yang menyimpan bersamaan tidak saling menghapus setelan yang tidak mereka sentuh.
 * @param {number} tahun
 * @param {Record<string, string>} ubahan  jalur kode → unitId ('' = hapus setelan, ikut induk)
 * @param {string} uid
 * @returns {Promise<number>}  jumlah setelan sesudah disimpan
 */
export function simpanAlokasiPagu(tahun, ubahan, uid) {
  const ref = refAlokasiPagu(tahun);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const peta = { ...(snap.exists() ? snap.data().alokasi || {} : {}) };
    Object.entries(ubahan).forEach(([k, unitId]) => {
      if (unitId) peta[k] = unitId;
      else delete peta[k];
    });
    const jumlah = Object.keys(peta).length;
    if (jumlah > MAKS_ALOKASI) {
      throw Object.assign(new Error('terlalu banyak'), {
        pesan: `Setelan alokasi maksimal ${MAKS_ALOKASI} per tahun anggaran.`,
      });
    }
    const jejak = { diubahPada: serverTimestamp(), diubahOleh: uid };
    if (snap.exists()) tx.update(ref, { alokasi: peta, ...jejak });
    else {
      tx.set(ref, {
        tahunAnggaran: tahun,
        alokasi: peta,
        dibuatPada: serverTimestamp(),
        dibuatOleh: uid,
        ...jejak,
      });
    }
    return jumlah;
  });
}
