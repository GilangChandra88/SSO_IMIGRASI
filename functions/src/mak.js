/**
 * MAK & realisasi anggaran (docs/skema-database.md §5.3 & §8). Pohon MAK ditulis Keuangan lewat
 * rules; Function di sini menangani yang tidak boleh dari browser: menghapus node (dicek dulu
 * terhadap realisasi), membatalkan/memulihkan realisasi (Super Admin), dan riwayat perubahan MAK
 * (`mak_perubahan`, History MAK) yang bisa diurungkan.
 */

const { onDocumentWritten } = require('firebase-functions/v2/firestore');
const {
  HttpsError,
  FieldValue,
  db,
  KOLEKSI,
  pemanggil,
  superadmin,
  wajibPeran,
  idSah,
  teksSah,
  catatLog,
  jejakUbah,
} = require('./umum');
const { callable } = require('./jejak');
const { ubahRekap } = require('./rekap');
const { nodeVersi } = require('./makPohon');
const {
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
} = require('./makPerubahan');

// ─── Riwayat perubahan (mak_perubahan) ──────────────────────────────────────

const isiBidang = {
  kode: (d) => d.kode || '',
  nama: (d) => d.nama || '',
  aktif: (d) => d.aktif !== false,
  pagu: (d) => d.pagu || 0,
  realisasiLalu: (d) => d.realisasiLalu || 0,
  realisasiIni: (d) => d.realisasiIni || 0,
};

/** Selisih dua keadaan node yang dicatat di riwayat (hanya bidang yang berubah; null bila tidak ada). */
function selisihNode(sebelum, sesudah) {
  const bidang = Object.keys(isiBidang).filter(
    (k) => isiBidang[k](sebelum) !== isiBidang[k](sesudah),
  );
  if (!bidang.length) return null;
  const ambil = (d) => Object.fromEntries(bidang.map((k) => [k, isiBidang[k](d)]));
  return { sebelum: ambil(sebelum), sesudah: ambil(sesudah) };
}

async function bacaInduk(node) {
  if (!node.indukId) return null;
  return (await db.collection(KOLEKSI.makNode).doc(node.indukId).get()).data() || null;
}

/**
 * Hapus node MAK beserta seluruh turunannya. Bila ada Item di dalamnya yang sudah dipakai
 * realisasi, node tidak dihapus tetapi dinonaktifkan (tidak bisa dipilih lagi, riwayat tetap utuh).
 * Isi semula disimpan di mak_perubahan/{id}/simpanan supaya bisa diurungkan dari History MAK.
 * Masukan: { nodeId }. Hasil: { dihapus } atau { dinonaktifkan } (jumlah node).
 */
exports.hapusNodeMak = callable('hapusNodeMak', async (req) => {
  const p = pemanggil(req);
  wajibPeran(p, 'keuangan');
  const nodeId = idSah(req.data?.nodeId, 'ID node');
  const akar = await db.collection(KOLEKSI.makNode).doc(nodeId).get();
  if (!akar.exists) throw new HttpsError('not-found', 'Node MAK tidak ditemukan.');
  wajibTahunTerbuka(p, akar.get('tahunAnggaran'));
  const versi = akar.get('tingkat') === 'tahun';
  if (versi && akar.get('berlakuMulai')) {
    throw new HttpsError('failed-precondition', 'Nonaktifkan versi MAK ini dulu sebelum dihapus.');
  }

  // Turunan dikumpulkan per tingkat lewat kueri anak (indukId unik per node)
  const semua = [akar];
  let lapis = [akar.id];
  while (lapis.length && semua.length <= BATAS_NODE) {
    const berikut = [];
    for (const ids of potong(lapis, 30)) {
      const snap = await db.collection(KOLEKSI.makNode).where('indukId', 'in', ids).get();
      snap.docs.forEach((d) => {
        semua.push(d);
        berikut.push(d.id);
      });
    }
    lapis = berikut;
  }

  const itemIds = semua.filter((d) => d.get('tingkat') === 'item').map((d) => d.id);
  let dipakai = false;
  for (const ids of potong(itemIds, 30)) {
    const q = await db
      .collection(KOLEKSI.makRealisasi)
      .where('itemNodeId', 'in', ids)
      .limit(1)
      .get();
    if (!q.empty) {
      dipakai = true;
      break;
    }
  }

  if (versi && dipakai) {
    throw new HttpsError(
      'failed-precondition',
      'Versi MAK ini sudah dipakai realisasi LPJ, jadi tidak bisa dihapus. Cukup dinonaktifkan.',
    );
  }

  // Simpanan ditulis SEBELUM node diubah: tidak pernah ada penghapusan tanpa cadangannya
  const cap = capFungsi(p.uid);
  const refPerubahan = kolPerubahan().doc(cap.kunci);
  const bagian = potong(semua, NODE_PER_SIMPANAN);
  const catatan = db.batch();
  catatan.create(
    refPerubahan,
    dataPerubahan({
      jenis: dipakai ? 'nonaktif' : 'hapus',
      nodeId: akar.id,
      node: akar.data(),
      induk: await bacaInduk(akar.data()),
      jumlahNode: semua.length,
      oleh: p.uid,
      pada: cap.pada,
    }),
  );
  bagian.forEach((isi, i) =>
    catatan.create(refPerubahan.collection('simpanan').doc(String(i)), {
      nodes: isi.map((d) => ({ id: d.id, data: d.data() })),
    }),
  );
  await catatan.commit();

  for (const kelompok of potong(semua, BATAS_BATCH)) {
    const batch = db.batch();
    kelompok.forEach((d) =>
      dipakai
        ? batch.update(d.ref, { aktif: false, diubahPada: cap.pada, diubahOleh: p.uid })
        : batch.delete(d.ref),
    );
    await batch.commit();
  }
  await catatLog(null, {
    modul: 'mak',
    aksi: dipakai ? 'nonaktifkanNode' : 'hapusNode',
    target: akar.ref.path,
    nilaiLama: {
      kode: akar.get('kode') || '',
      nama: akar.get('nama') || '',
      jumlahNode: semua.length,
    },
    oleh: p.uid,
  });
  return dipakai ? { dinonaktifkan: semua.length } : { dihapus: semua.length };
});

const gagalUrung = (pesan) => new HttpsError('failed-precondition', pesan);

/** Urungkan satu perubahan isi node: nilai lama dikembalikan bila nilainya belum berubah lagi. */
async function urungkanUbah(p, ref) {
  const cap = capFungsi(p.uid);
  await db.runTransaction(async (tx) => {
    const c = (await tx.get(ref)).data();
    if (c.status !== 'aktif') throw gagalUrung('Perubahan ini sudah diurungkan.');
    const refNode = db.collection(KOLEKSI.makNode).doc(c.nodeId);
    const node = (await tx.get(refNode)).data();
    if (!node) throw gagalUrung('Data MAK ini sudah dihapus. Urungkan penghapusannya dulu.');
    if (Object.entries(c.sesudah).some(([k, v]) => isiBidang[k](node) !== v)) {
      throw gagalUrung('Data ini sudah diubah lagi setelahnya. Urungkan perubahan terbaru dulu.');
    }
    tx.update(refNode, { ...c.sebelum, diubahPada: cap.pada, diubahOleh: p.uid });
    tx.create(kolPerubahan().doc(cap.kunci), {
      ...dataPerubahan({
        jenis: 'ubah',
        nodeId: c.nodeId,
        node: { ...node, ...c.sebelum },
        oleh: p.uid,
        pada: cap.pada,
        sebelum: c.sesudah,
        sesudah: c.sebelum,
        dariPerubahan: ref.id,
      }),
      salinan: {
        ...c.salinan,
        kode: c.sebelum.kode ?? node.kode,
        nama: c.sebelum.nama ?? node.nama,
      },
    });
    tx.update(ref, {
      status: 'diurungkan',
      diurungkanPada: cap.pada,
      diurungkanOleh: p.uid,
    });
    catatLog(tx, {
      modul: 'mak',
      aksi: 'urungkanPerubahan',
      target: refNode.path,
      nilaiLama: c.sesudah,
      nilaiBaru: c.sebelum,
      oleh: p.uid,
    });
  });
  return 1;
}

/**
 * Urungkan penghapusan/penonaktifan satu cabang dari simpanannya. Penulisan aman diulang: node yang
 * sudah ada tidak ditimpa, dan statusnya baru ditandai setelah semua node kembali.
 */
async function urungkanHapus(p, ref, c) {
  const kolNode = db.collection(KOLEKSI.makNode);
  const simpanan = (await ref.collection('simpanan').get()).docs.flatMap((d) => d.get('nodes'));
  const akar = simpanan.find((n) => n.id === c.nodeId);
  if (!akar) throw gagalUrung('Simpanan data ini tidak ditemukan.');
  if (c.jenis === 'hapus') {
    if (akar.data.indukId && !(await kolNode.doc(akar.data.indukId).get()).exists) {
      throw gagalUrung('Tingkat di atasnya sudah dihapus. Urungkan penghapusan itu dulu.');
    }
  }

  const cap = capFungsi(p.uid);
  const jejak = { diubahPada: cap.pada, diubahOleh: p.uid };
  const ops = [];
  for (const kelompok of potong(simpanan, 300)) {
    const kini = await db.getAll(...kelompok.map((n) => kolNode.doc(n.id)));
    kini.forEach((d, i) => {
      const { data } = kelompok[i];
      if (c.jenis === 'hapus') {
        if (!d.exists) ops.push((b) => b.create(d.ref, { ...data, ...jejak }));
      } else if (d.exists && data.aktif !== false && d.get('aktif') === false) {
        ops.push((b) => b.update(d.ref, { aktif: true, ...jejak }));
      }
    });
  }

  await kolPerubahan()
    .doc(cap.kunci)
    .create({
      ...dataPerubahan({
        jenis: 'pulih',
        nodeId: c.nodeId,
        node: akar.data,
        jumlahNode: ops.length,
        dariPerubahan: ref.id,
        oleh: p.uid,
        pada: cap.pada,
      }),
      salinan: c.salinan,
    });
  await tulisBertahap(ops);
  await ref.update({ status: 'diurungkan', diurungkanPada: cap.pada, diurungkanOleh: p.uid });
  await catatLog(null, {
    modul: 'mak',
    aksi: 'urungkanHapusNode',
    target: `${KOLEKSI.makNode}/${c.nodeId}`,
    nilaiBaru: { kode: c.salinan.kode, nama: c.salinan.nama, jumlahNode: ops.length },
    oleh: p.uid,
  });
  return ops.length;
}

/**
 * Urungkan "Timpa versi" dari unggahan SAKTI: isi node kembali seperti sebelum unggahan. Data yang
 * ditambahkan unggahan itu dihapus, atau dinonaktifkan bila sudah dipakai realisasi. Ditolak bila isi
 * versi sudah berubah lagi setelahnya (edit manual atau unggahan berikutnya).
 */
async function urungkanUnggah(p, ref, c) {
  const kolNode = db.collection(KOLEKSI.makNode);
  const dok = (await ref.collection('simpanan').get()).docs;
  const simpanan = dok.flatMap((d) => d.get('nodes') || []);
  const idBaru = dok.flatMap((d) => d.get('idBaru') || []);
  const akar = simpanan.find((n) => n.id === c.nodeId);
  if (!akar) throw gagalUrung('Simpanan data ini tidak ditemukan.');
  const kini = new Map((await nodeVersi(c.nodeId)).map((n) => [n.id, n]));
  if (!kini.has(c.nodeId)) {
    throw gagalUrung('Versi MAK ini sudah dihapus. Urungkan penghapusan itu dulu.');
  }
  const batas = c.dibuatPada.toMillis();
  if ([...kini.values()].some((n) => n.id !== c.nodeId && n.diubahPada?.toMillis?.() > batas)) {
    throw gagalUrung(
      'Isi versi ini sudah diubah lagi setelah unggahan itu. Urungkan perubahan terbaru dulu.',
    );
  }
  const dipakai = new Set();
  for (const ids of potong(idBaru, 30)) {
    const q = await db.collection(KOLEKSI.makRealisasi).where('itemNodeId', 'in', ids).get();
    q.docs.forEach((d) => {
      // Item terpakai beserta seluruh induknya tetap ada
      for (let n = kini.get(d.get('itemNodeId')); n; n = kini.get(n.indukId)) dipakai.add(n.id);
    });
  }

  const cap = capFungsi(p.uid);
  const jejak = { diubahPada: cap.pada, diubahOleh: p.uid };
  const ops = [];
  simpanan.forEach(({ id, data }) => {
    if (id === c.nodeId || !kini.has(id)) return;
    ops.push((b) => b.set(kolNode.doc(id), { ...data, ...jejak }));
  });
  idBaru.forEach((id) => {
    if (!kini.has(id)) return;
    ops.push((b) =>
      dipakai.has(id)
        ? b.update(kolNode.doc(id), { aktif: false, ...jejak })
        : b.delete(kolNode.doc(id)),
    );
  });
  ops.push((b) => b.update(kolNode.doc(c.nodeId), { sumber: akar.data.sumber ?? null, ...jejak }));

  await kolPerubahan()
    .doc(cap.kunci)
    .create({
      ...dataPerubahan({
        jenis: 'pulih',
        nodeId: c.nodeId,
        node: akar.data,
        jumlahNode: ops.length,
        dariPerubahan: ref.id,
        oleh: p.uid,
        pada: cap.pada,
      }),
      salinan: c.salinan,
    });
  await tulisBertahap(ops);
  await ref.update({ status: 'diurungkan', diurungkanPada: cap.pada, diurungkanOleh: p.uid });
  await catatLog(null, {
    modul: 'mak',
    aksi: 'urungkanTimpaVersi',
    target: `${KOLEKSI.makNode}/${c.nodeId}`,
    nilaiBaru: { nama: c.salinan.nama, jumlahNode: ops.length },
    oleh: p.uid,
  });
  return ops.length;
}

/**
 * Urungkan satu perubahan MAK Setup dari History MAK (Keuangan). Masukan: { perubahanId }.
 * Hasil: { jumlah } node yang dikembalikan.
 */
exports.urungkanPerubahanMak = callable('urungkanPerubahanMak', async (req) => {
  const p = pemanggil(req);
  wajibPeran(p, 'keuangan');
  const ref = kolPerubahan().doc(idSah(req.data?.perubahanId, 'ID perubahan'));
  const c = (await ref.get()).data();
  if (!c) throw new HttpsError('not-found', 'Riwayat perubahan tidak ditemukan.');
  wajibTahunTerbuka(p, c.tahunAnggaran);
  if (c.status !== 'aktif') throw gagalUrung('Perubahan ini sudah diurungkan.');
  if (c.jenis === 'pulih') {
    throw gagalUrung('Pemulihan tidak bisa diurungkan. Hapus lagi datanya lewat MAK Setup.');
  }
  const urungkan = { ubah: urungkanUbah, unggah: urungkanUnggah }[c.jenis] || urungkanHapus;
  return { jumlah: await urungkan(p, ref, c) };
});

/** Ubah status satu realisasi + rekapnya dalam satu transaksi. */
async function ubahStatusRealisasi(p, realisasiId, keStatus, alasan) {
  const ref = db.collection(KOLEKSI.makRealisasi).doc(realisasiId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'Realisasi tidak ditemukan.');
    const r = snap.data();
    if (r.status === keStatus) {
      throw new HttpsError(
        'failed-precondition',
        keStatus === 'batal' ? 'Realisasi ini sudah dibatalkan.' : 'Realisasi ini masih aktif.',
      );
    }
    if (keStatus === 'aktif' && r.batalKarena === 'ubahLpj') {
      // Baris transaksinya sudah dihapus dari berkas (edit LPJ/SPBy); memulihkan = hitung ganda
      throw new HttpsError(
        'failed-precondition',
        'Baris transaksi realisasi ini sudah dihapus dari berkas LPJ. Tambahkan lagi lewat edit berkas.',
      );
    }
    if (keStatus === 'aktif') {
      const berkas = await tx.get(db.collection(KOLEKSI.lpjBerkas).doc(r.berkasId));
      if (!berkas.exists || berkas.get('dihapus')) {
        throw new HttpsError(
          'failed-precondition',
          'Berkas LPJ realisasi ini sudah dihapus. Pulihkan berkasnya dari Daftar LPJ (tab Terhapus).',
        );
      }
    }
    tx.update(ref, {
      status: keStatus,
      alasanBatal: keStatus === 'batal' ? alasan : '',
      dibatalkanPada: keStatus === 'batal' ? FieldValue.serverTimestamp() : null,
      dibatalkanOleh: keStatus === 'batal' ? p.uid : '',
      ...jejakUbah(p.uid),
    });
    ubahRekap(tx, [
      {
        tahunAnggaran: r.tahunAnggaran,
        itemNodeId: r.itemNodeId,
        bulan: r.bulan,
        jumlah: keStatus === 'batal' ? -r.jumlah : r.jumlah,
      },
    ]);
    catatLog(tx, {
      modul: 'mak',
      aksi: keStatus === 'batal' ? 'batalkanRealisasi' : 'pulihkanRealisasi',
      target: ref.path,
      nilaiLama: { status: r.status },
      nilaiBaru: { status: keStatus },
      alasan,
      oleh: p.uid,
    });
  });
}

/** Batalkan realisasi (Super Admin, wajib alasan). Masukan: { realisasiId, alasan }. */
exports.batalkanRealisasi = callable('batalkanRealisasi', async (req) => {
  const p = pemanggil(req);
  if (!superadmin(p)) {
    throw new HttpsError('permission-denied', 'Hanya Super Admin yang bisa membatalkan realisasi.');
  }
  const id = idSah(req.data?.realisasiId, 'ID realisasi');
  await ubahStatusRealisasi(p, id, 'batal', teksSah(req.data?.alasan, 300, 'Alasan'));
  return { status: 'batal' };
});

/** Pulihkan realisasi yang dibatalkan (Super Admin). Masukan: { realisasiId, alasan? }. */
exports.pulihkanRealisasi = callable('pulihkanRealisasi', async (req) => {
  const p = pemanggil(req);
  if (!superadmin(p)) {
    throw new HttpsError('permission-denied', 'Hanya Super Admin yang bisa memulihkan realisasi.');
  }
  const id = idSah(req.data?.realisasiId, 'ID realisasi');
  await ubahStatusRealisasi(
    p,
    id,
    'aktif',
    teksSah(req.data?.alasan, 300, 'Alasan', { wajib: false }),
  );
  return { status: 'aktif' };
});

/**
 * Riwayat perubahan node (kode, nama, pagu, realisasi, aktif) ke mak_perubahan untuk History MAK,
 * serta jejak koreksi manual pagu & realisasi Item ke sistem_log. Penulisan oleh Function (unggahan
 * SAKTI, hapus, urungkan) dicatat Function-nya sendiri; pembuatan node tidak dicatat (bisa ribuan).
 */
exports.diMakNodeDitulis = onDocumentWritten(`${KOLEKSI.makNode}/{nodeId}`, async (event) => {
  const sebelum = event.data?.before?.exists ? event.data.before.data() : null;
  const sesudah = event.data?.after?.exists ? event.data.after.data() : null;
  if (!sebelum || !sesudah) return;
  if (!sebelum.versiId) return; // penyesuaian struktur oleh skrip pasangVersiMak, bukan perubahan isi

  const selisih = selisihNode(sebelum, sesudah);
  if (!selisih) return;
  const cap = kunciCap(sesudah);
  const catatanFungsi = cap ? await kolPerubahan().doc(cap).get() : null;
  if (catatanFungsi?.exists) {
    // Unggahan SAKTI mengubah ratusan node sekaligus: cukup satu catatan dari Function-nya
    if (catatanFungsi.get('jenis') !== 'ubah') return;
  } else {
    await kolPerubahan()
      .doc(event.id)
      .create(
        dataPerubahan({
          jenis: 'ubah',
          nodeId: event.params.nodeId,
          node: sesudah,
          induk: await bacaInduk(sesudah),
          oleh: sesudah.diubahOleh || '',
          pada: sesudah.diubahPada,
          ...selisih,
        }),
      )
      .catch((err) => {
        if (err?.code !== 6) throw err; // 6 = ALREADY_EXISTS (pemicu terkirim ulang)
      });
  }

  if (sesudah.tingkat !== 'item') return;
  const angka = (d) => ({
    pagu: d.pagu || 0,
    realisasiLalu: d.realisasiLalu || 0,
    realisasiIni: d.realisasiIni || 0,
  });
  const [lama, baru] = [angka(sebelum), angka(sesudah)];
  if (Object.keys(lama).every((k) => lama[k] === baru[k])) return;
  await catatLog(null, {
    id: event.id, // pemicu bisa terkirim ulang: ID tetap mencegah entri ganda
    modul: 'mak',
    aksi: lama.pagu !== baru.pagu ? 'ubahPagu' : 'ubahRealisasiMak',
    target: `${KOLEKSI.makNode}/${event.params.nodeId}`,
    nilaiLama: lama,
    nilaiBaru: baru,
    oleh: sesudah.diubahOleh || '',
  });
});
