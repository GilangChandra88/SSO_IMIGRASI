/**
 * Akses Firestore & Cloud Functions MAK (docs/skema-database.md §5.3). Perubahan manual isi versi
 * (`mak_node`) dan DIPA ditulis Keuangan (rules memeriksa bentuk data dan tahun yang masih terbuka).
 * Versi MAK (buat, timpa, nama & tanggal berlaku), hapus node, Batal/Pulihkan realisasi, dan rekap
 * realisasi hanya lewat Function.
 */

import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '@/config/firebase';
import { KOLEKSI } from '@/config/koleksi';
import { LIMIT_KUERI } from '@/utils/batas';
import { keRupiah } from '@/utils/nilai';

const kolNode = () => collection(db, KOLEKSI.makNode);
export const idNodeBaru = () => doc(kolNode()).id;

const jejakBuat = (uid) => ({
  dibuatPada: serverTimestamp(),
  dibuatOleh: uid,
  diubahPada: serverTimestamp(),
  diubahOleh: uid,
});
const jejakUbah = (uid) => ({ diubahPada: serverTimestamp(), diubahOleh: uid });

/** Dokumen node baru dengan semua field yang diwajibkan rules (tulisan klien = `diubahManual`). */
function dataNodeBaru(
  { tahunAnggaran, versiId, tingkat, kode, nama, indukId, pagu, realisasiLalu, realisasiIni },
  uid,
) {
  return {
    tahunAnggaran,
    versiId,
    tingkat,
    kode: String(kode || '').trim(),
    nama: String(nama || '').trim(),
    indukId,
    pagu: tingkat === 'item' ? keRupiah(pagu) : 0,
    ...(tingkat === 'item'
      ? { realisasiLalu: realisasiLalu || 0, realisasiIni: realisasiIni || 0 }
      : {}),
    diubahManual: true,
    aktif: true,
    urutan: 0,
    ...jejakBuat(uid),
  };
}

export const tambahNode = (data, uid) => setDoc(doc(kolNode()), dataNodeBaru(data, uid));

/** Ubah kode/nama (+ pagu & realisasi untuk Item, + status aktif). Versi, tingkat, dan induk tetap. */
export const ubahNode = (
  id,
  { tingkat, kode, nama, pagu, realisasiLalu, realisasiIni, aktif },
  uid,
) =>
  updateDoc(doc(kolNode(), id), {
    kode: String(kode || '').trim(),
    nama: String(nama || '').trim(),
    ...(tingkat === 'item' ? { pagu: keRupiah(pagu), realisasiLalu, realisasiIni } : {}),
    ...(typeof aktif === 'boolean' ? { aktif } : {}),
    diubahManual: true,
    ...jejakUbah(uid),
  });

const BATAS_BATCH = 450;

async function tulisBertahap(ops) {
  for (let i = 0; i < ops.length; i += BATAS_BATCH) {
    const batch = writeBatch(db);
    ops.slice(i, i + BATAS_BATCH).forEach((op) => op(batch));
    await batch.commit();
  }
}

/** Simpan hasil rencanaImportCsv: node baru + perubahan pagu/realisasi Item lama. */
export function simpanImport({ baru, ubah }, uid) {
  return tulisBertahap([
    ...baru.map(
      ({ id, ...n }) =>
        (b) =>
          b.set(doc(kolNode(), id), dataNodeBaru(n, uid)),
    ),
    ...ubah.map(
      ([id, perubahan]) =>
        (b) =>
          b.update(doc(kolNode(), id), { ...perubahan, diubahManual: true, ...jejakUbah(uid) }),
    ),
  ]);
}

/**
 * Isi versi (node aktif, urut induk → anak) untuk `simpanVersiMak`, mis. Copy Versi. Cabang di bawah
 * node nonaktif tidak ikut. `denganRealisasi` = false → realisasi mulai dari 0 (tahun baru).
 */
export function isiVersi(nodes, versiId, { denganRealisasi }) {
  const anak = new Map();
  nodes
    .filter((n) => n.aktif !== false && n.tingkat !== 'tahun')
    .forEach((n) => {
      if (!anak.has(n.indukId)) anak.set(n.indukId, []);
      anak.get(n.indukId).push(n);
    });
  const hasil = [];
  const antre = [[versiId, -1]];
  while (antre.length) {
    const [id, induk] = antre.shift();
    (anak.get(id) || []).forEach((n) => {
      antre.push([n.id, hasil.length]);
      hasil.push({
        tingkat: n.tingkat,
        kode: n.kode || '',
        nama: n.nama,
        induk,
        ...(n.tingkat === 'item'
          ? {
              pagu: n.pagu || 0,
              lockPagu: denganRealisasi ? n.lockPagu || 0 : 0,
              realisasiLalu: denganRealisasi ? n.realisasiLalu || 0 : 0,
              realisasiIni: denganRealisasi ? n.realisasiIni || 0 : 0,
            }
          : {}),
      });
    });
  }
  return hasil;
}

/** Simpan DIPA tahun anggaran (dokumen `mak_dipa/{tahun}`). */
export function simpanDipa(tahun, { nomor, tanggal, tahunNodeId }, uid, sudahAda) {
  return setDoc(
    doc(db, KOLEKSI.makDipa, String(tahun)),
    {
      tahunAnggaran: tahun,
      nomor: nomor.trim(),
      tanggal,
      tahunNodeId,
      ...(sudahAda ? jejakUbah(uid) : jejakBuat(uid)),
    },
    { merge: true },
  );
}

// ─── Realisasi (ditulis Function; dibaca Keuangan/Super Admin) ───────────────

/** 100 realisasi terbaru per halaman untuk satu tahun anggaran (+ bulan). */
export function kueriRealisasi({ tahunAnggaran, bulan = 0, setelah = null }) {
  const syarat = [where('tahunAnggaran', '==', tahunAnggaran)];
  if (bulan) syarat.push(where('bulan', '==', bulan));
  return query(
    collection(db, KOLEKSI.makRealisasi),
    ...syarat,
    orderBy('dibuatPada', 'desc'),
    ...(setelah ? [startAfter(setelah)] : []),
    limit(LIMIT_KUERI.realisasi),
  );
}

/** 100 perubahan MAK Setup terbaru per halaman untuk satu tahun anggaran (`mak_perubahan`). */
export function kueriPerubahan({ tahunAnggaran, setelah = null }) {
  return query(
    collection(db, KOLEKSI.makPerubahan),
    where('tahunAnggaran', '==', tahunAnggaran),
    orderBy('dibuatPada', 'desc'),
    ...(setelah ? [startAfter(setelah)] : []),
    limit(LIMIT_KUERI.perubahanMak),
  );
}

/** Satu halaman berikutnya dari kueri daftar. */
export async function ambilHalaman(kueri) {
  const snap = await getDocs(kueri);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// ─── Cloud Functions ────────────────────────────────────────────────────────

const panggil = (nama, data) => httpsCallable(functions, nama)(data).then((hasil) => hasil.data);

/**
 * Simpan versi MAK: `{ mode: 'baru', tahunAnggaran, nama, berlakuMulai, sumber, nodes }` atau
 * `{ mode: 'timpa', tahunAnggaran, versiId, sumber, nodes }`.
 * @returns {Promise<{ versiId: string, dibuat?: number, baru?: number, ubah?: number, nonaktif?: number }>}
 */
export const simpanVersiMak = (data) => panggil('simpanVersiMak', data);
/** Ganti nama & tanggal berlaku versi ('' = nonaktif). */
export const aturVersiMak = (versiId, nama, berlakuMulai) =>
  panggil('aturVersiMak', { versiId, nama, berlakuMulai });

/**
 * Hapus node + turunannya (atau satu versi nonaktif); bila sudah dipakai realisasi, node dinonaktifkan oleh server.
 * @returns {Promise<{ dihapus?: number, dinonaktifkan?: number }>}
 */
export const hapusNodeMak = (nodeId) => panggil('hapusNodeMak', { nodeId });
export const batalkanRealisasi = (realisasiId, alasan) =>
  panggil('batalkanRealisasi', { realisasiId, alasan });
export const pulihkanRealisasi = (realisasiId) => panggil('pulihkanRealisasi', { realisasiId });
/** Urungkan satu perubahan MAK Setup (`mak_perubahan`). @returns {Promise<{ jumlah: number }>} */
export const urungkanPerubahan = (perubahanId) => panggil('urungkanPerubahanMak', { perubahanId });
