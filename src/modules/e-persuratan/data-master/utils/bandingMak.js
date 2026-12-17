/**
 * Bandingkan laporan SAKTI yang diunggah dengan isi satu versi MAK (rekapan perubahan sebelum
 * disimpan). Data dicocokkan lewat jalur kode baku, jadi 'A' lama = '0A' SAKTI.
 */
import { bagianKunci, indeksKunci, sisaItem } from '../../makPohon.js';

const rapi = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();

/** Angka satu Item (node versi maupun angka laporan) untuk dibandingkan. */
const angkaItem = (n) => ({
  pagu: n.pagu || 0,
  lock: n.lockPagu || 0,
  realisasi: (n.realisasiLalu || 0) + (n.realisasiIni || 0),
  sisa: sisaItem(n),
});
const NOL = { pagu: 0, lock: 0, realisasi: 0, sisa: 0 };

/** Jumlah angka Item di sekumpulan baris rekapan; `sisi` = 'lama' | 'baru'. */
export const jumlahkan = (baris, sisi) =>
  baris.reduce((t, { [sisi]: a }) => {
    if (!a) return t;
    return Object.fromEntries(Object.keys(NOL).map((k) => [k, t[k] + a[k]]));
  }, NOL);

/** Kelompok perubahan; satu baris rekapan bisa masuk beberapa kelompok sekaligus. */
export const KELOMPOK = ['baru', 'hilang', 'pagu', 'nama', 'realisasi', 'turun', 'manual', 'sama'];

/**
 * @param {{ simpul: object[] }} laporan  hasil uraiFaDetail
 * @param {object[]} nodes  node versi pembanding (termasuk akar & yang nonaktif); [] = belum ada versi
 * @returns {{ baris: object[], jumlah: Record<string, number>, saran: 'timpa'|'baru' }}
 *   baris (urut kode, induk sebelum anaknya): { kunci, tingkat, kode, jalur, nama, namaLama, kelompok:
 *   string[], lama, baru }. lama/baru = angka Item, atau null bila tidak ada di sisi itu/bukan Item.
 *   Semua Item ikut (yang tidak berubah berkelompok `sama`); tingkat di atasnya hanya bila berubah,
 *   jadi menjumlahkan `baris` = total seluruh versi. Realisasi yang sekadar pindah dari Periode Ini
 *   ke Periode Lalu tidak dihitung berubah. `turun` = realisasi s.d. periode berkurang; `manual` =
 *   hasil edit manual yang akan diganti unggahan.
 */
export function bandingkan({ simpul }, nodes) {
  const { kunci, cari } = indeksKunci(nodes);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  // Data di bawah induk nonaktif ikut nonaktif (sama dengan jumlah di MAK Setup)
  const aktif = (n) =>
    !n || n.tingkat === 'tahun' || (n.aktif !== false && aktif(byId.get(n.indukId)));
  const baris = [];
  const kunciBaru = [];
  const terpakai = new Set();
  const catat = (k, n, isi) =>
    baris.push({
      kunci: k,
      tingkat: n.tingkat,
      kode: n.kode || '',
      jalur: k.split('/').join('.'),
      nama: rapi(n.nama),
      namaLama: '',
      lama: null,
      baru: null,
      ...isi,
    });

  simpul.forEach((n) => {
    const k = (n.induk >= 0 ? `${kunciBaru[n.induk]}/` : '') + bagianKunci(n);
    kunciBaru.push(k);
    const item = n.tingkat === 'item';
    const baru = item ? angkaItem(n.angka) : null;
    const ada = cari(k);
    if (ada) terpakai.add(ada.id);
    if (!ada || !aktif(ada)) {
      catat(k, n, { baru, kelompok: ['baru'] });
      return;
    }
    const lama = item ? angkaItem(ada) : null;
    const gantiNama = rapi(ada.nama) !== rapi(n.nama);
    const kelompok = [];
    if (item && (lama.pagu !== baru.pagu || lama.lock !== baru.lock)) kelompok.push('pagu');
    if (gantiNama) kelompok.push('nama');
    if (item && lama.realisasi !== baru.realisasi) kelompok.push('realisasi');
    if (item && baru.realisasi < lama.realisasi) kelompok.push('turun');
    const geser = item && (ada.realisasiIni || 0) !== n.angka.realisasiIni;
    if (ada.diubahManual && (kelompok.length || geser)) kelompok.push('manual');
    if (!kelompok.length) {
      if (!item) return;
      kelompok.push('sama');
    }
    catat(k, n, { lama, baru, kelompok, namaLama: gantiNama ? rapi(ada.nama) : '' });
  });
  nodes.forEach((n) => {
    if (n.tingkat === 'tahun' || terpakai.has(n.id) || !aktif(n)) return;
    catat(kunci(n.id), n, {
      lama: n.tingkat === 'item' ? angkaItem(n) : null,
      kelompok: n.diubahManual ? ['hilang', 'manual'] : ['hilang'],
    });
  });
  // Urut kode supaya data yang hilang tampil di sebelah saudaranya, bukan di ujung daftar
  baris.sort((a, b) => (a.kunci < b.kunci ? -1 : a.kunci > b.kunci ? 1 : 0));
  const jumlah = Object.fromEntries(
    KELOMPOK.map((k) => [k, baris.filter((b) => b.kelompok.includes(k)).length]),
  );
  const strukturSama = !jumlah.baru && !jumlah.hilang && !jumlah.pagu && !jumlah.nama;
  return { baris, jumlah, saran: strukturSama ? 'timpa' : 'baru' };
}

/**
 * Peringatan bila laporan tidak sejenis atau lebih lama dari unggahan terakhir versi pembanding.
 * @param {{ laporan, periode, dicetak }} laporan
 * @param {{ laporan, periode, dicetak } | null} sumber  `sumber` akar versi
 * @returns {string[]}
 */
export function peringatanSumber(laporan, sumber) {
  if (!sumber) return [];
  const hasil = [];
  if (
    laporan.periode < sumber.periode ||
    (laporan.periode === sumber.periode &&
      laporan.dicetak &&
      sumber.dicetak &&
      laporan.dicetak < sumber.dicetak)
  ) {
    hasil.push('lama');
  }
  if (laporan.laporan !== sumber.laporan) hasil.push('jenis');
  return hasil;
}
