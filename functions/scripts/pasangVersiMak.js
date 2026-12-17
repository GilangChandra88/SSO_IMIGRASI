/**
 * Pasang struktur Versi MAK (docs/skema-database.md §5.3) pada data MAK yang sudah ada: pohon MAK
 * tiap tahun anggaran menjadi "Versi 1" yang berlaku mulai 1 Januari tahun itu. ID node tidak
 * berubah, jadi MAK di berkas LPJ, realisasi, dan DIPA tetap tersambung.
 *
 * Yang diperbarui:
 *   - semua `mak_node`: `versiId` (ID akar pohonnya) dan `diubahManual: false`
 *   - akar (`tingkat: 'tahun'`): nama "Versi 1", `berlakuMulai`, `diaktifkanPada`, `sumber: null`
 *   - Item: `realisasiLalu` = Sisa Awal terpakai (`realisasiAwal`) + realisasi LPJ di `mak_rekap`,
 *     `realisasiIni: 0`, `lockPagu: 0`; field `realisasiAwal` dihapus. Sisa setiap Item SAMA dengan
 *     sebelum skrip dijalankan; unggahan SAKTI pertama lalu menggantinya dengan angka SAKTI.
 *   - `mak_perubahan` + `simpanan` lama: `versiId` dan `realisasiAwal` → `realisasiLalu`, supaya
 *     tombol Urungkan di History MAK tetap bisa dipakai
 *
 * Bawaan PRATINJAU (tidak menulis apa pun). Pakai --tulis untuk menyimpan.
 *   node functions/scripts/pasangVersiMak.js --proyek=dev
 *   node functions/scripts/pasangVersiMak.js --proyek=produksi
 *   node functions/scripts/pasangVersiMak.js --proyek=produksi --tulis
 *   (uji: --proyek=emulator, butuh FIRESTORE_EMULATOR_HOST)
 *
 * Login: `gcloud auth application-default login` dengan akun pemilik proyek.
 * Aman diulang: node yang sudah punya `versiId` dilewati, dan akar ditulis paling akhir.
 * Jalankan SETELAH deploy rules + Function versi ini dan SEBELUM PR digabung (web barunya hanya
 * membaca MAK ber-`versiId`).
 */

const PROYEK_PETA = {
  dev: 'imigrasi-database',
  produksi: 'imigrasi-database-v2',
  emulator: 'demo-imigrasi',
};
const argv = (nama) => process.argv.find((a) => a.startsWith(`--${nama}=`))?.split('=')[1];
const PILIHAN = argv('proyek');
const PROYEK = PROYEK_PETA[PILIHAN];
if (!PROYEK) {
  console.error('Pilih proyek: --proyek=dev atau --proyek=produksi');
  process.exit(1);
}
const TULIS = process.argv.includes('--tulis');
if (PILIHAN === 'emulator') {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    console.error('--proyek=emulator butuh FIRESTORE_EMULATOR_HOST');
    process.exit(1);
  }
} else {
  delete process.env.FIRESTORE_EMULATOR_HOST;
}
process.env.GCLOUD_PROJECT = PROYEK;
process.env.GOOGLE_CLOUD_PROJECT = PROYEK;
process.env.GOOGLE_CLOUD_QUOTA_PROJECT = PROYEK;

const { FieldValue, db, KOLEKSI } = require('../src/umum');
const { tulisBertahap } = require('../src/makPerubahan');

const rupiah = (n) => `Rp ${Number(n).toLocaleString('id-ID')}`;

(async () => {
  const semua = (await db.collection(KOLEKSI.makNode).get()).docs;
  const byId = new Map(semua.map((d) => [d.id, d]));
  /** ID akar pohon satu node; '' bila rantainya putus. */
  const akarDari = (d) => {
    let n = d;
    for (let i = 0; n && i < 12; i++) {
      if (n.get('tingkat') === 'tahun') return n.id;
      n = byId.get(n.get('indukId'));
    }
    return '';
  };

  // Realisasi LPJ per Item dari mak_rekap (semua bulan)
  const terpakai = new Map();
  (await db.collection(KOLEKSI.makRekap).get()).forEach((r) => {
    Object.entries(r.get('item') || {}).forEach(([id, v]) => {
      terpakai.set(id, (terpakai.get(id) || 0) + (Number(v?.total) || 0));
    });
  });
  const realisasiLalu = (id, awal) => (Number(awal) || 0) + (terpakai.get(id) || 0);

  const ops = [];
  const opsAkar = [];
  const putus = [];
  const ringkas = new Map(); // versiId → { tahun, node, item, pagu, realisasi }
  semua.forEach((d) => {
    const versiId = akarDari(d);
    if (!versiId) {
      putus.push(d.id);
      return;
    }
    if (d.get('versiId')) return;
    const tahun = d.get('tahunAnggaran');
    const r = ringkas.get(versiId) || { tahun, node: 0, item: 0, pagu: 0, realisasi: 0 };
    ringkas.set(versiId, r);
    r.node += 1;
    if (d.id === versiId) {
      opsAkar.push((b) =>
        b.update(d.ref, {
          versiId,
          kode: '',
          nama: 'Versi 1',
          berlakuMulai: `${tahun}-01-01`,
          diaktifkanPada: FieldValue.serverTimestamp(),
          sumber: null,
          realisasiAwal: FieldValue.delete(),
        }),
      );
      return;
    }
    const isi = { versiId, diubahManual: false, realisasiAwal: FieldValue.delete() };
    if (d.get('tingkat') === 'item') {
      isi.realisasiLalu = realisasiLalu(d.id, d.get('realisasiAwal'));
      isi.realisasiIni = 0;
      isi.lockPagu = 0;
      r.item += 1;
      r.pagu += d.get('pagu') || 0;
      r.realisasi += isi.realisasiLalu;
    }
    ops.push((b) => b.update(d.ref, isi));
  });

  // Riwayat lama: nama field dan versiId-nya disamakan supaya masih bisa diurungkan
  const riwayat = (await db.collection(KOLEKSI.makPerubahan).get()).docs;
  const opsRiwayat = [];
  const bidangBaru = (id, o) => {
    if (!o || o.realisasiAwal === undefined) return o;
    const { realisasiAwal, ...lain } = o;
    return { ...lain, realisasiLalu: realisasiLalu(id, realisasiAwal) };
  };
  for (const c of riwayat) {
    if (c.get('versiId') !== undefined) continue;
    const simpanan = (await c.ref.collection('simpanan').get()).docs;
    const isiSimpanan = new Map(
      simpanan.flatMap((s) => (s.get('nodes') || []).map((n) => [n.id, n.data])),
    );
    let versiId = '';
    for (let id = c.get('nodeId'), i = 0; id && i < 12; i++) {
      const data = byId.get(id)?.data() || isiSimpanan.get(id);
      if (!data) break;
      if (data.tingkat === 'tahun') versiId = id;
      id = data.indukId;
    }
    simpanan.forEach((s) =>
      opsRiwayat.push((b) =>
        b.update(s.ref, {
          nodes: (s.get('nodes') || []).map(({ id, data }) => {
            const { realisasiAwal, ...lain } = data;
            return {
              id,
              data: {
                ...lain,
                versiId,
                ...(data.tingkat === 'tahun'
                  ? { berlakuMulai: '', diaktifkanPada: null, sumber: null }
                  : { diubahManual: false }),
                ...(data.tingkat === 'item'
                  ? {
                      realisasiLalu: realisasiLalu(id, realisasiAwal),
                      realisasiIni: 0,
                      lockPagu: 0,
                    }
                  : {}),
              },
            };
          }),
        }),
      ),
    );
    const id = c.get('nodeId');
    opsRiwayat.push((b) =>
      b.update(c.ref, {
        versiId,
        sebelum: bidangBaru(id, c.get('sebelum')) ?? null,
        sesudah: bidangBaru(id, c.get('sesudah')) ?? null,
      }),
    );
  }

  console.log(`Proyek ${PROYEK}: ${semua.length} data MAK, ${ops.length + opsAkar.length} disesuaikan`);
  ringkas.forEach((r) =>
    console.log(
      `  TA ${r.tahun} → Versi 1: ${r.node} data, ${r.item} Item, pagu ${rupiah(r.pagu)}, ` +
        `realisasi ${rupiah(r.realisasi)}, sisa ${rupiah(r.pagu - r.realisasi)}`,
    ),
  );
  console.log(`  riwayat perubahan MAK disesuaikan: ${opsRiwayat.length} dokumen`);
  if (putus.length) {
    console.log(`  tanpa induk yang sah (dilewati, tidak tampil di web): ${putus.length}`);
    putus.slice(0, 20).forEach((id) => console.log(`    ${id}`));
  }

  if (!TULIS) {
    console.log('\nPRATINJAU saja. Jalankan lagi dengan --tulis untuk menyimpan.');
    process.exit(0);
  }
  await tulisBertahap(ops);
  await tulisBertahap(opsRiwayat);
  await tulisBertahap(opsAkar);
  console.log('\nSelesai.');
  process.exit(0);
})().catch((e) => {
  console.error('Gagal:', e.message || e);
  process.exit(1);
});
