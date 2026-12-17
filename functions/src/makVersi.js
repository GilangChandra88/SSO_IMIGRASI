/**
 * Versi MAK (docs/skema-database.md §5.3 & §8). Satu versi = satu pohon `mak_node` ber-`versiId`
 * yang akarnya (`tingkat: 'tahun'`) memuat nama, tanggal berlaku, dan asal datanya. SAKTI adalah
 * acuan: pagu dan realisasi Item disalin apa adanya dari laporan FA Detail yang diunggah Keuangan.
 */

const { FieldValue } = require('firebase-admin/firestore');
const {
  HttpsError,
  db,
  KOLEKSI,
  pemanggil,
  wajibPeran,
  idSah,
  teksSah,
  tanggalSah,
  catatLog,
} = require('./umum');
const { callable } = require('./jejak');
const { TINGKAT_MAK, bagianKunci, indeksKunci, nodeVersi } = require('./makPohon');
const {
  BATAS_NODE,
  NODE_PER_SIMPANAN,
  potong,
  capFungsi,
  dataPerubahan,
  kolPerubahan,
  tulisBertahap,
  wajibTahunTerbuka,
} = require('./makPerubahan');

const MAKS_RUPIAH = 1e12;
const JENIS_LAPORAN = ['ketersediaan', 'realisasi', 'lain'];
const kolNode = () => db.collection(KOLEKSI.makNode);

const tolak = (pesan) => new HttpsError('invalid-argument', pesan);

function rupiahSah(v, label, { minus = false } = {}) {
  const n = v ?? 0;
  if (!Number.isInteger(n) || Math.abs(n) > MAKS_RUPIAH || (!minus && n < 0)) {
    throw tolak(`${label} harus rupiah bulat.`);
  }
  return n;
}

/**
 * Isi versi dari klien: daftar node urut induk → anak, `induk` = nomor urut induknya (-1 = akar).
 * Diperiksa ulang di sini: tingkat, panjang teks, angka, dan kode kembar dalam satu induk.
 */
function isiSah(mentah) {
  if (!Array.isArray(mentah) || mentah.length >= BATAS_NODE) {
    throw tolak(`Isi versi tidak sah (maks. ${BATAS_NODE - 1} data).`);
  }
  const hasil = [];
  const kunciAda = new Set();
  mentah.forEach((m, i) => {
    const no = `Data ke-${i + 1}`;
    const t = TINGKAT_MAK.indexOf(m?.tingkat);
    if (t < 1) throw tolak(`${no}: tingkat tidak sah.`);
    const iInduk = m.induk;
    if (!Number.isInteger(iInduk) || iInduk < -1 || iInduk >= i) {
      throw tolak(`${no}: induk tidak sah.`);
    }
    const induk = iInduk === -1 ? null : hasil[iInduk];
    if (induk && TINGKAT_MAK.indexOf(induk.tingkat) >= t) {
      throw tolak(`${no}: tingkat tidak sesuai induknya.`);
    }
    const n = {
      tingkat: m.tingkat,
      kode: teksSah(m.kode, 40, `${no}: kode`, { wajib: false }),
      nama: teksSah(m.nama, 300, `${no}: nama`),
      iInduk,
    };
    n.kunci = `${induk ? `${induk.kunci}/` : ''}${bagianKunci(n)}`;
    if (kunciAda.has(n.kunci)) throw tolak(`${no}: kode ${n.kode || n.nama} kembar.`);
    kunciAda.add(n.kunci);
    const item = n.tingkat === 'item';
    n.angka = {
      pagu: item ? rupiahSah(m.pagu, `${no}: pagu`) : 0,
      lockPagu: item ? rupiahSah(m.lockPagu, `${no}: lock pagu`) : 0,
      realisasiLalu: item ? rupiahSah(m.realisasiLalu, `${no}: realisasi`, { minus: true }) : 0,
      realisasiIni: item ? rupiahSah(m.realisasiIni, `${no}: realisasi`, { minus: true }) : 0,
    };
    hasil.push(n);
  });
  return hasil;
}

/** Asal data unggahan SAKTI yang disimpan di akar versi (null = bukan dari SAKTI). */
function sumberSah(s, uid, pada) {
  if (!s) return null;
  if (!JENIS_LAPORAN.includes(s.laporan)) throw tolak('Jenis laporan tidak dikenal.');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(s.periode || '')) throw tolak('Periode laporan tidak sah.');
  if (s.dicetak && !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(s.dicetak)) {
    throw tolak('Waktu cetak laporan tidak sah.');
  }
  return {
    laporan: s.laporan,
    judul: teksSah(s.judul, 160, 'Judul laporan'),
    periode: s.periode,
    dicetak: s.dicetak || '',
    namaBerkas: teksSah(s.namaBerkas, 200, 'Nama berkas'),
    diunggahPada: pada,
    diunggahOleh: uid,
  };
}

const namaSah = (v) => teksSah(v, 80, 'Nama versi');

function berlakuSah(v, tahunAnggaran) {
  if (!v) return '';
  if (!tanggalSah(v) || Number(v.slice(0, 4)) !== tahunAnggaran) {
    throw tolak(`Tanggal berlaku harus di tahun ${tahunAnggaran}.`);
  }
  return v;
}

/** Field angka Item yang disimpan (tingkat lain hanya `pagu: 0`). */
const angkaNode = (n) => (n.tingkat === 'item' ? n.angka : { pagu: 0 });

async function buatVersi(p, { tahunAnggaran, nama, berlakuMulai, sumber, isi }) {
  const cap = capFungsi(p.uid);
  const jejak = {
    dibuatPada: cap.pada,
    dibuatOleh: p.uid,
    diubahPada: cap.pada,
    diubahOleh: p.uid,
  };
  const akar = kolNode().doc();
  const refs = isi.map(() => kolNode().doc());
  // Akar ditulis TERAKHIR: versi yang penulisannya terputus tidak pernah tampil di mana pun
  await tulisBertahap(
    isi.map(
      (n, i) => (b) =>
        b.create(refs[i], {
          tahunAnggaran,
          versiId: akar.id,
          tingkat: n.tingkat,
          kode: n.kode,
          nama: n.nama,
          indukId: n.iInduk === -1 ? akar.id : refs[n.iInduk].id,
          ...angkaNode(n),
          diubahManual: false,
          aktif: true,
          urutan: 0,
          ...jejak,
        }),
    ),
  );
  await akar.create({
    tahunAnggaran,
    versiId: akar.id,
    tingkat: 'tahun',
    kode: '',
    nama,
    indukId: null,
    pagu: 0,
    aktif: true,
    urutan: 0,
    berlakuMulai,
    diaktifkanPada: berlakuMulai ? cap.pada : null,
    sumber: sumberSah(sumber, p.uid, cap.pada),
    ...jejak,
  });
  await catatLog(null, {
    modul: 'mak',
    aksi: 'buatVersiMak',
    target: akar.path,
    nilaiBaru: { tahunAnggaran, nama, berlakuMulai, jumlahNode: isi.length },
    oleh: p.uid,
  });
  return { versiId: akar.id, dibuat: isi.length };
}

/**
 * Timpa isi versi yang ada: node dicocokkan lewat kunci (jalur kode), jadi ID Item dan realisasi
 * LPJ-nya tetap tersambung. Data yang tidak ada lagi di unggahan dinonaktifkan, bukan dihapus.
 * Keadaan semula disimpan di `mak_perubahan` supaya bisa diurungkan dari History MAK.
 */
async function timpaVersi(p, { versiId, tahunAnggaran, sumber, isi }) {
  if (!isi.length) throw tolak('Unggahan tidak berisi data MAK.');
  const lama = await nodeVersi(versiId);
  const akar = lama.find((n) => n.id === versiId && n.tingkat === 'tahun');
  if (!akar) throw new HttpsError('not-found', 'Versi MAK tidak ditemukan.');
  if (akar.tahunAnggaran !== tahunAnggaran) {
    throw tolak(`Versi ini bukan tahun anggaran ${tahunAnggaran}.`);
  }
  const { cari } = indeksKunci(lama);
  const cap = capFungsi(p.uid);
  const jejak = { diubahPada: cap.pada, diubahOleh: p.uid };

  const ops = [];
  const semula = [];
  const idBaru = [];
  const terpakai = new Set([versiId]);
  const ids = [];
  const jumlah = { baru: 0, ubah: 0, nonaktif: 0 };
  isi.forEach((n) => {
    const indukId = n.iInduk === -1 ? versiId : ids[n.iInduk];
    const ada = cari(n.kunci);
    if (!ada) {
      const ref = kolNode().doc();
      ids.push(ref.id);
      idBaru.push(ref.id);
      jumlah.baru += 1;
      ops.push((b) =>
        b.create(ref, {
          tahunAnggaran,
          versiId,
          tingkat: n.tingkat,
          kode: n.kode,
          nama: n.nama,
          indukId,
          ...angkaNode(n),
          diubahManual: false,
          aktif: true,
          urutan: 0,
          dibuatPada: cap.pada,
          dibuatOleh: p.uid,
          ...jejak,
        }),
      );
      return;
    }
    ids.push(ada.id);
    terpakai.add(ada.id);
    const isiBaru = {
      kode: n.kode,
      nama: n.nama,
      ...angkaNode(n),
      diubahManual: false,
      aktif: true,
    };
    const setara = (k) => ada[k] ?? (typeof isiBaru[k] === 'number' ? 0 : k === 'aktif');
    if (Object.keys(isiBaru).every((k) => setara(k) === isiBaru[k])) return;
    semula.push(ada);
    jumlah.ubah += 1;
    ops.push((b) => b.update(kolNode().doc(ada.id), { ...isiBaru, ...jejak }));
  });
  lama.forEach((n) => {
    if (terpakai.has(n.id) || n.aktif === false) return;
    semula.push(n);
    jumlah.nonaktif += 1;
    ops.push((b) => b.update(kolNode().doc(n.id), { aktif: false, ...jejak }));
  });

  // Simpanan ditulis SEBELUM node diubah: tidak pernah ada penimpaan tanpa cadangannya
  const refPerubahan = kolPerubahan().doc(cap.kunci);
  const nodeSimpanan = [akar, ...semula].map(({ id, ...data }) => ({ id, data }));
  const catatan = db.batch();
  catatan.create(refPerubahan, {
    ...dataPerubahan({
      jenis: 'unggah',
      nodeId: versiId,
      node: akar,
      jumlahNode: ops.length,
      oleh: p.uid,
      pada: cap.pada,
    }),
    rincian: jumlah,
  });
  potong(nodeSimpanan, NODE_PER_SIMPANAN).forEach((nodes, i) =>
    catatan.create(refPerubahan.collection('simpanan').doc(String(i)), { nodes }),
  );
  catatan.create(refPerubahan.collection('simpanan').doc('baru'), { nodes: [], idBaru });
  await catatan.commit();

  await tulisBertahap(ops);
  await kolNode()
    .doc(versiId)
    .update({ sumber: sumberSah(sumber, p.uid, cap.pada), ...jejak });
  await catatLog(null, {
    modul: 'mak',
    aksi: 'timpaVersiMak',
    target: `${KOLEKSI.makNode}/${versiId}`,
    nilaiBaru: { nama: akar.nama, ...jumlah },
    oleh: p.uid,
  });
  return { versiId, ...jumlah };
}

/**
 * Simpan satu versi MAK (Keuangan) dari unggahan SAKTI, Copy Tahun, atau kosong.
 * Masukan: { mode: 'baru', tahunAnggaran, nama, berlakuMulai?, sumber?, nodes } atau
 *          { mode: 'timpa', tahunAnggaran, versiId, sumber?, nodes }.
 */
exports.simpanVersiMak = callable('simpanVersiMak', async (req) => {
  const p = pemanggil(req);
  wajibPeran(p, 'keuangan');
  const { mode, sumber = null } = req.data || {};
  const tahunAnggaran = Number(req.data?.tahunAnggaran);
  if (!Number.isInteger(tahunAnggaran) || tahunAnggaran < 2024 || tahunAnggaran > 2100) {
    throw tolak('Tahun anggaran tidak sah.');
  }
  wajibTahunTerbuka(p, tahunAnggaran);
  sumberSah(sumber, p.uid, null); // diperiksa sebelum ada yang ditulis
  const isi = isiSah(req.data?.nodes);
  if (mode === 'baru') {
    return buatVersi(p, {
      tahunAnggaran,
      nama: namaSah(req.data?.nama),
      berlakuMulai: berlakuSah(req.data?.berlakuMulai, tahunAnggaran),
      sumber,
      isi,
    });
  }
  if (mode === 'timpa') {
    const versiId = idSah(req.data?.versiId, 'ID versi');
    return timpaVersi(p, { versiId, tahunAnggaran, sumber, isi });
  }
  throw tolak('Cara menyimpan tidak sah.');
});

/**
 * Ganti nama versi dan/atau tanggal berlakunya (Keuangan). `berlakuMulai: ''` = nonaktif: versi itu
 * tidak dipakai memilih MAK lagi, isinya tetap tersimpan. Masukan: { versiId, nama, berlakuMulai }.
 */
exports.aturVersiMak = callable('aturVersiMak', async (req) => {
  const p = pemanggil(req);
  wajibPeran(p, 'keuangan');
  const ref = kolNode().doc(idSah(req.data?.versiId, 'ID versi'));
  const nama = namaSah(req.data?.nama);
  return db.runTransaction(async (tx) => {
    const v = (await tx.get(ref)).data();
    if (!v || v.tingkat !== 'tahun') {
      throw new HttpsError('not-found', 'Versi MAK tidak ditemukan.');
    }
    wajibTahunTerbuka(p, v.tahunAnggaran);
    const berlakuMulai = berlakuSah(req.data?.berlakuMulai, v.tahunAnggaran);
    const lama = { nama: v.nama, berlakuMulai: v.berlakuMulai || '' };
    const gantiTanggal = berlakuMulai !== lama.berlakuMulai;
    if (!gantiTanggal && nama === lama.nama) return { berubah: false };
    tx.update(ref, {
      nama,
      berlakuMulai,
      ...(gantiTanggal
        ? { diaktifkanPada: berlakuMulai ? FieldValue.serverTimestamp() : null }
        : {}),
      diubahPada: FieldValue.serverTimestamp(),
      diubahOleh: p.uid,
    });
    catatLog(tx, {
      modul: 'mak',
      aksi: 'aturVersiMak',
      target: ref.path,
      nilaiLama: lama,
      nilaiBaru: { nama, berlakuMulai },
      oleh: p.uid,
    });
    return { berubah: true };
  });
});
