/**
 * Isi data bagian untuk data lama (keputusan pemilik 2026-12-09: rekan satu subbagian/seksi boleh
 * MELIHAT berkas LPJ satu sama lain; docs/skema-database.md §5.1 & §5.2).
 *   1. pegawai_ringkas.bagianId  dari pegawai.unitId (sama dengan pemicu diPegawaiDitulis)
 *   2. lpj_berkas.bagianIds + lpj_ringkas.bagianIds = bagian pembuat + setiap pelaksana
 *      (sama dengan pemicu diBerkasDitulis)
 * Berkas & pegawai baru/diubah sesudah Function terpasang sudah terisi otomatis; skrip ini hanya
 * untuk data yang ada sebelumnya. Aman diulang (nilai yang sudah sama dilewati).
 *
 * Bawaan PRATINJAU (tidak menulis apa pun). Pakai --tulis untuk menyimpan.
 *   node functions/scripts/isiBagianLpj.js --proyek=dev
 *   node functions/scripts/isiBagianLpj.js --proyek=produksi --tulis
 * Login: `gcloud auth application-default login` dengan akun pemilik proyek.
 * Deploy Function diPegawaiDitulis & diBerkasDitulis versi baru dulu, baru jalankan skrip ini.
 */

const PROYEK_PETA = { dev: 'imigrasi-database', produksi: 'imigrasi-database-v2' };
const argv = (nama) => process.argv.find((a) => a.startsWith(`--${nama}=`))?.split('=')[1];
const PROYEK = PROYEK_PETA[argv('proyek')];
if (!PROYEK) {
  console.error('Pilih proyek: --proyek=dev atau --proyek=produksi');
  process.exit(1);
}
const TULIS = process.argv.includes('--tulis');
delete process.env.FIRESTORE_EMULATOR_HOST;
process.env.GCLOUD_PROJECT = PROYEK;
process.env.GOOGLE_CLOUD_PROJECT = PROYEK;
process.env.GOOGLE_CLOUD_QUOTA_PROJECT = PROYEK;

const { db, KOLEKSI } = require('../src/umum');
const { bagianDariUnit, bagianUnik } = require('../src/bagian');
const { perjadin } = require('../src/hitungBerkas');

const MAKS_BATCH = 400;
const sama = (a = [], b = []) => a.length === b.length && a.every((x, i) => x === b[i]);

async function tulisBertahap(ubah) {
  for (let i = 0; i < ubah.length; i += MAKS_BATCH) {
    const batch = db.batch();
    ubah.slice(i, i + MAKS_BATCH).forEach(({ ref, data }) => batch.update(ref, data));
    await batch.commit();
  }
}

(async () => {
  // 1. Bagian tiap pegawai
  const cache = new Map();
  const pegawai = await db.collection(KOLEKSI.pegawai).get();
  const bagianPegawai = new Map(); // pegawaiId → bagianId
  const bagianAkun = new Map(); // authUid → bagianId
  const ubahRingkas = [];
  for (const d of pegawai.docs) {
    const bagianId = await bagianDariUnit(d.get('unitId'), cache);
    bagianPegawai.set(d.id, bagianId);
    if (d.get('authUid')) bagianAkun.set(d.get('authUid'), bagianId);
    const r = await db.collection(KOLEKSI.pegawaiRingkas).doc(d.id).get();
    if (r.exists && (r.get('bagianId') ?? null) !== bagianId) {
      ubahRingkas.push({ ref: r.ref, data: { bagianId } });
    }
  }
  const tanpaBagian = [...bagianPegawai.values()].filter((b) => !b).length;

  // 2. Bagian tiap berkas LPJ
  const berkas = await db.collection(KOLEKSI.lpjBerkas).get();
  const ubahBerkas = [];
  berkas.forEach((d) => {
    const x = d.data();
    const pelaksana = (perjadin(x) ? x.sp?.kepada : x.spby?.pelaksana) || [];
    const bagianIds = bagianUnik([
      bagianAkun.get(x.dibuatOleh) || '',
      ...pelaksana.map((o) => bagianPegawai.get(o?.pegawaiId) || ''),
    ]);
    if (sama(x.bagianIds, bagianIds)) return;
    ubahBerkas.push({ ref: d.ref, data: { bagianIds } });
    ubahBerkas.push({
      ref: db.collection(KOLEKSI.lpjRingkas).doc(d.id),
      data: { bagianIds },
      ringkas: true,
    });
  });

  console.log(`Proyek ${PROYEK}`);
  console.log(`  pegawai                       : ${pegawai.size} (${tanpaBagian} tanpa bagian/tingkat kantor)`);
  console.log(`  pegawai_ringkas diperbarui    : ${ubahRingkas.length}`);
  console.log(`  berkas LPJ                    : ${berkas.size}`);
  console.log(`  berkas & ringkas diperbarui   : ${ubahBerkas.length / 2}`);
  if (!TULIS) {
    console.log('\nPRATINJAU saja. Jalankan lagi dengan --tulis untuk menyimpan.');
    process.exit(0);
  }
  await tulisBertahap(ubahRingkas);
  // Ringkasan yang belum ada (berkas tanpa ringkas) dilewati agar tidak membuat dokumen setengah
  const ringkasAda = new Set(
    (
      await Promise.all(
        ubahBerkas.filter((u) => u.ringkas).map((u) => u.ref.get().then((s) => (s.exists ? s.id : ''))),
      )
    ).filter(Boolean),
  );
  await tulisBertahap(ubahBerkas.filter((u) => !u.ringkas || ringkasAda.has(u.ref.id)));
  console.log('\nSelesai.');
  process.exit(0);
})().catch((e) => {
  console.error('GAGAL:', e.message);
  process.exit(1);
});
