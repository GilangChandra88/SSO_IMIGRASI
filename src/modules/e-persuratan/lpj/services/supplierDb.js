/**
 * Supplier LPJ (`lpj_penyedia`): dibuat semua pegawai, diubah pembuatnya atau Keuangan/Super Admin
 * (ditegakkan rules), tidak dihapus melainkan dinonaktifkan.
 */
import {
  addDoc,
  collection,
  doc,
  limit,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db } from '@/config/firebase';
import { KOLEKSI } from '@/config/koleksi';

/** Batas daftar supplier (sama dengan rules `batasDaftar(500)`). */
export const MAKS_SUPPLIER = 500;

/** Semua supplier (aktif & nonaktif); disaring & diurutkan di klien. */
export const kueriSupplier = () => query(collection(db, KOLEKSI.lpjPenyedia), limit(MAKS_SUPPLIER));

/** Tambah supplier. @returns {Promise<string>} id dokumen baru */
export async function tambahSupplier(isian, uid) {
  const ref = await addDoc(collection(db, KOLEKSI.lpjPenyedia), {
    ...isian,
    aktif: true,
    dibuatPada: serverTimestamp(),
    dibuatOleh: uid,
    diubahPada: serverTimestamp(),
    diubahOleh: uid,
  });
  return ref.id;
}

/** Ubah isian supplier (nama, identitas, jabatan, pangkat). */
export const ubahSupplier = (id, isian, uid) =>
  updateDoc(doc(db, KOLEKSI.lpjPenyedia, id), {
    ...isian,
    diubahPada: serverTimestamp(),
    diubahOleh: uid,
  });

/** Aktifkan / nonaktifkan supplier (nonaktif tidak muncul di pemilih pelaksana). */
export const aturAktifSupplier = (id, aktif, uid) =>
  updateDoc(doc(db, KOLEKSI.lpjPenyedia, id), {
    aktif,
    diubahPada: serverTimestamp(),
    diubahOleh: uid,
  });
