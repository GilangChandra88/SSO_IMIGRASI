/**
 * Pembantu riwayat perubahan MAK (`mak_perubahan`) dan penulisan node bertahap, dipakai mak.js dan
 * makVersi.js. Bukan Function, jadi tidak ikut diekspor index.js.
 */

const { Timestamp } = require('firebase-admin/firestore');
const { HttpsError, FieldValue, db, KOLEKSI, superadmin, waktuWita } = require('./umum');

const BATAS_BATCH = 450;
const BATAS_NODE = 5000;
const NODE_PER_SIMPANAN = 400; // node per dokumen mak_perubahan/{id}/simpanan (jauh di bawah 1 MB)

const potong = (daftar, n) =>
  Array.from({ length: Math.ceil(daftar.length / n) }, (_, i) => daftar.slice(i * n, i * n + n));

/** Jalankan daftar operasi `(batch) => void` per BATAS_BATCH. */
async function tulisBertahap(ops) {
  for (const kelompok of potong(ops, BATAS_BATCH)) {
    const batch = db.batch();
    kelompok.forEach((op) => op(batch));
    await batch.commit();
  }
}

/** Anggaran lebih dari setahun lalu hanya diubah Super Admin (sama dengan firestore.rules). */
function wajibTahunTerbuka(p, tahunAnggaran) {
  if (!(tahunAnggaran >= Number(waktuWita().tahun) - 1 || superadmin(p))) {
    throw new HttpsError(
      'permission-denied',
      'Anggaran lebih dari setahun lalu hanya bisa diubah Super Admin.',
    );
  }
}

const kolPerubahan = () => db.collection(KOLEKSI.makPerubahan);

/**
 * Cap waktu penulisan node oleh Function. Function mencatat riwayatnya sendiri dengan ID dari cap
 * ini; pemicu `diMakNodeDitulis` melewati perubahan yang capnya sudah punya catatan.
 */
function capFungsi(uid) {
  const pada = Timestamp.fromMillis(Date.now());
  return { pada, kunci: `fn_${pada.toMillis()}_${uid}` };
}
const kunciCap = (d) =>
  typeof d.diubahPada?.toMillis === 'function'
    ? `fn_${d.diubahPada.toMillis()}_${d.diubahOleh || ''}`
    : '';

/** Satu dokumen riwayat. `node` = data node (sesudah berubah, atau sebelum dihapus). */
function dataPerubahan({ jenis, nodeId, node, induk = null, oleh, pada, ...lain }) {
  return {
    tahunAnggaran: node.tahunAnggaran,
    versiId: node.versiId || '',
    jenis,
    nodeId,
    tingkat: node.tingkat,
    jumlahNode: 1,
    salinan: {
      kode: node.kode || '',
      nama: node.nama || '',
      indukKode: induk?.kode || '',
      indukNama: induk?.nama || '',
    },
    sebelum: null,
    sesudah: null,
    dariPerubahan: '',
    status: 'aktif',
    diurungkanPada: null,
    diurungkanOleh: '',
    dibuatPada: pada || FieldValue.serverTimestamp(),
    dibuatOleh: oleh,
    ...lain,
  };
}

module.exports = {
  BATAS_BATCH,
  BATAS_NODE,
  NODE_PER_SIMPANAN,
  potong,
  tulisBertahap,
  wajibTahunTerbuka,
  kolPerubahan,
  capFungsi,
  kunciCap,
  dataPerubahan,
};
