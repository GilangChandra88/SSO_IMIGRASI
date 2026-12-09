/**
 * Bagian = unit kerja tingkat 1 (subbagian/seksi) tempat seorang pegawai berada (docs/skema-database.md
 * §5.1 pegawai_unit). Urusan/subseksi ikut subbagian/seksi induknya; pegawai tingkat kantor tidak
 * punya bagian (''). Dipakai untuk:
 *   - pegawai_ringkas.bagianId (pemicu diPegawaiDitulis);
 *   - lpj_berkas/lpj_ringkas.bagianIds = bagian pembuat + bagian setiap pelaksana: rekan satu
 *     subbagian/seksi boleh MELIHAT berkas itu (rules), mengedit tetap hanya anggota berkas
 *     (keputusan pemilik 2026-12-09).
 */

const { db, KOLEKSI } = require('./umum');

const JENIS_BAGIAN = ['subbagian', 'seksi'];

/**
 * ID unit bagian dari unit kerja `unitId` (naik lewat indukId, maks. 3 tingkat).
 * `cache` (Map unitId → dokumen) menghemat baca saat banyak pegawai dihitung sekaligus.
 * @returns {Promise<string>} '' bila unit kosong, tingkat kantor, atau tidak ditemukan
 */
async function bagianDariUnit(unitId, cache = new Map()) {
  let id = typeof unitId === 'string' ? unitId : '';
  for (let i = 0; id && i < 3; i++) {
    if (!cache.has(id)) {
      const s = await db.collection(KOLEKSI.pegawaiUnit).doc(id).get();
      cache.set(id, s.exists ? s.data() : null);
    }
    const u = cache.get(id);
    if (!u || u.jenis === 'kantor') return '';
    if (JENIS_BAGIAN.includes(u.jenis)) return id;
    id = u.indukId || '';
  }
  return '';
}

/** Daftar bagian unik tanpa nilai kosong, terurut (agar perbandingan perubahan stabil). */
const bagianUnik = (daftar) => [...new Set(daftar.filter(Boolean))].sort();

module.exports = { JENIS_BAGIAN, bagianDariUnit, bagianUnik };
