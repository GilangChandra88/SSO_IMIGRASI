/**
 * Ubah nomor LPJ format lama `LPJ-TAHUN-BULAN-NNNN` ke format pendek `NNNN` (keputusan pemilik
 * 2026-11-25; docs/skema-database.md `lpj_nomor`). Nomor urutnya tetap (diambil dari 4 digit
 * terakhir), jadi tidak ada nomor yang berubah urutan atau bentrok dengan nomor baru dari Function
 * `selesaikanSpby` (penghitung `sistem_penghitung/lpj_{tahun}` yang sama).
 *
 * Yang diperbarui per berkas, dalam satu batch:
 *   - `lpj_berkas/{id}.nomorLpj` (pemicu `diBerkasDitulis` lalu memperbarui `lpj_ringkas`)
 *   - `mak_realisasi.nomorLpj` milik berkas itu
 *   - `lpj_drpp/{id}.masuk.{berkasId}.nomorLpj` bila berkas sudah masuk DRPP
 *   - penjaga keunikan baru `lpj_nomor/{tahun}-{NNNN}` (penjaga lama dibiarkan)
 * Riwayat berkas & sistem_log (catatan sejarah) tidak diubah; dokumen yang sudah dicetak tetap
 * memuat nomor lama.
 *
 * Bawaan PRATINJAU (tidak menulis apa pun). Pakai --tulis untuk menyimpan.
 *   node functions/scripts/pendekkanNomorLpj.js --proyek=dev
 *   node functions/scripts/pendekkanNomorLpj.js --proyek=produksi
 *   node functions/scripts/pendekkanNomorLpj.js --proyek=produksi --tulis
 *   (uji: --proyek=emulator, butuh FIRESTORE_EMULATOR_HOST)
 *
 * Login: `gcloud auth application-default login` dengan akun pemilik proyek.
 * Aman diulang: berkas yang nomornya sudah format pendek dilewati.
 * Deploy Function `selesaikanSpby` versi format pendek lebih dulu, supaya tidak ada nomor lama
 * baru yang terbit sesudah skrip ini dijalankan.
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

const POLA_LAMA = /^LPJ-(\d{4})-\d{2}-(\d{4,})$/;

(async () => {
  const snap = await db.collection(KOLEKSI.lpjBerkas).where('nomorLpj', '!=', null).get();
  const ubah = [];
  const tidakDikenal = [];
  const terpakai = new Set(); // `${tahun}-${nomor}` format baru yang sudah ada / akan dibuat
  let sudahPendek = 0;

  snap.forEach((d) => {
    const nomor = d.get('nomorLpj');
    if (typeof nomor !== 'string' || !nomor) return;
    const m = POLA_LAMA.exec(nomor);
    if (!m) {
      if (/^\d{4,}$/.test(nomor)) sudahPendek += 1;
      else tidakDikenal.push(`${d.id}: ${nomor}`);
      return;
    }
    ubah.push({ id: d.id, ref: d.ref, lama: nomor, tahun: m[1], baru: m[2] });
  });

  // Penjaga format baru yang sudah ada (nomor yang terbit sesudah Function baru di-deploy)
  const penjaga = await db.collection(KOLEKSI.lpjNomor).get();
  penjaga.forEach((p) => {
    if (/^\d{4}-\d{4,}$/.test(p.id)) terpakai.add(p.id);
  });
  const bentrok = ubah.filter((u) => {
    const k = `${u.tahun}-${u.baru}`;
    if (terpakai.has(k)) return true;
    terpakai.add(k);
    return false;
  });

  console.log(`Proyek ${PROYEK}: ${snap.size} berkas bernomor`);
  console.log(`  akan diubah ke format pendek : ${ubah.length}`);
  console.log(`  sudah format pendek          : ${sudahPendek}`);
  ubah.slice(0, 20).forEach((u) => console.log(`    ${u.lama}  →  ${u.baru}`));
  if (ubah.length > 20) console.log(`    … dan ${ubah.length - 20} lainnya`);
  if (tidakDikenal.length) {
    console.log(`  format tidak dikenal (dilewati): ${tidakDikenal.length}`);
    tidakDikenal.forEach((x) => console.log(`    ${x}`));
  }
  if (bentrok.length) {
    console.error(`\nBERHENTI: ${bentrok.length} nomor bentrok dengan nomor format baru yang sudah ada:`);
    bentrok.forEach((u) => console.error(`    ${u.lama} → ${u.tahun}-${u.baru}`));
    process.exit(1);
  }

  if (!TULIS) {
    console.log('\nPRATINJAU saja. Jalankan lagi dengan --tulis untuk menyimpan.');
    process.exit(0);
  }

  let nReal = 0;
  let nDrpp = 0;
  for (const u of ubah) {
    const [real, drpp] = await Promise.all([
      db.collection(KOLEKSI.makRealisasi).where('berkasId', '==', u.id).get(),
      db.collection(KOLEKSI.lpjDrpp).where('berkasIds', 'array-contains', u.id).get(),
    ]);
    const batch = db.batch();
    batch.update(u.ref, { nomorLpj: u.baru });
    real.forEach((r) => batch.update(r.ref, { nomorLpj: u.baru }));
    drpp.forEach((x) => {
      if (x.get(`masuk.${u.id}`)) batch.update(x.ref, { [`masuk.${u.id}.nomorLpj`]: u.baru });
    });
    batch.set(db.collection(KOLEKSI.lpjNomor).doc(`${u.tahun}-${u.baru}`), {
      berkasId: u.id,
      dibuatPada: FieldValue.serverTimestamp(),
      dariNomorLama: u.lama,
    });
    await batch.commit();
    nReal += real.size;
    nDrpp += drpp.docs.filter((x) => x.get(`masuk.${u.id}`)).length;
  }
  console.log(
    `\nSelesai: ${ubah.length} berkas, ${nReal} realisasi MAK, ${nDrpp} entri DRPP diperbarui.`,
  );
  process.exit(0);
})().catch((e) => {
  console.error('Gagal:', e.message || e);
  process.exit(1);
});
