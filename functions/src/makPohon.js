/**
 * Pembantu pohon MAK per versi (docs/skema-database.md §5.3): kode baku, kunci antarversi, dan versi
 * yang berlaku pada suatu tanggal. Aturannya SAMA dengan src/modules/e-persuratan/makPohon.js.
 * Bukan Function, jadi tidak ikut diekspor index.js.
 */

const { db, KOLEKSI } = require('./umum');

/** Tingkat dari akar ke daun. `tahun` = akar Versi MAK (nama kode tingkat tetap sejak awal). */
const TINGKAT_MAK = [
  'tahun',
  'program',
  'kegiatan',
  'kro',
  'output',
  'komponen',
  'subkomponen',
  'akun',
  'item',
];
const TINGKAT_KODE = TINGKAT_MAK.slice(1, -1); // Program … Akun = isi kode MAK

const LABEL_TINGKAT = {
  program: 'Program',
  kegiatan: 'Kegiatan',
  kro: 'KRO',
  output: 'Output',
  komponen: 'Komponen',
  subkomponen: 'Sub Komponen',
  akun: 'Akun',
  item: 'Item',
};

/**
 * Kode dalam bentuk baku untuk membandingkan antarversi: bagian terakhir kode SAKTI ('BF.6161' →
 * '6161', '051.0A' → '0A'), Sub Komponen satu huruf 'A' = '0A', Item angka 6 digit.
 */
function kodeBaku(tingkat, kode) {
  const penuh = String(kode || '')
    .trim()
    .toUpperCase();
  const k = penuh.slice(penuh.lastIndexOf('.') + 1) || penuh;
  if (tingkat === 'subkomponen' && /^[A-Z]$/.test(k)) return `0${k}`;
  if (tingkat === 'item' && /^\d{1,5}$/.test(k)) return k.padStart(6, '0');
  return k;
}

/** Bagian kunci satu node: kode baku, atau namanya bila tanpa kode. */
const bagianKunci = ({ tingkat, kode, nama }) =>
  kodeBaku(tingkat, kode) || `~${String(nama || '').trim().toUpperCase()}`;

/**
 * Indeks node satu versi: `kunci(id)` = jalur kode baku dari Program sampai node itu, dan
 * `cari(kunci)` = node dengan kunci itu (yang aktif didahulukan bila kembar).
 * @param {{ id: string, tingkat: string, kode: string, nama: string, indukId: string|null }[]} nodes
 */
function indeksKunci(nodes) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const memo = new Map();
  const kunci = (id) => {
    if (memo.has(id)) return memo.get(id);
    const n = byId.get(id);
    if (!n || n.tingkat === 'tahun') return '';
    memo.set(id, ''); // penjaga lingkaran
    const induk = n.indukId ? kunci(n.indukId) : '';
    const hasil = (induk ? `${induk}/` : '') + bagianKunci(n);
    memo.set(id, hasil);
    return hasil;
  };
  const perKunci = new Map();
  nodes.forEach((n) => {
    if (n.tingkat === 'tahun') return;
    const k = kunci(n.id);
    const ada = perKunci.get(k);
    if (!ada || (ada.aktif === false && n.aktif !== false)) perKunci.set(k, n);
  });
  return { byId, kunci, cari: (k) => perKunci.get(k) || null };
}

/** Kode MAK tersimpan ('BF 6161 BAA 001 051 0A 521211') → kunci Akun; '' bila tidak lengkap. */
function kunciDariKodeMak(kodeMak) {
  const bagian = String(kodeMak || '')
    .trim()
    .split(/\s+/);
  if (bagian.length !== TINGKAT_KODE.length) return '';
  return bagian.map((k, i) => kodeBaku(TINGKAT_KODE[i], k)).join('/');
}

const milis = (t) => (typeof t?.toMillis === 'function' ? t.toMillis() : 0);

/**
 * Versi MAK yang berlaku pada `tanggal`: versi aktif dengan `berlakuMulai` terakhir yang tidak
 * melewati tanggal itu; sebelum versi pertama berlaku → versi aktif yang paling awal.
 * Versi aktif = `berlakuMulai` terisi. Tanggal sama → yang terakhir diaktifkan.
 */
function versiPada(daftar, tanggal) {
  const aktif = daftar
    .filter((v) => v.berlakuMulai && v.aktif !== false)
    .sort(
      (a, b) =>
        a.berlakuMulai.localeCompare(b.berlakuMulai) ||
        milis(a.diaktifkanPada) - milis(b.diaktifkanPada),
    );
  return aktif.filter((v) => v.berlakuMulai <= tanggal).at(-1) || aktif[0] || null;
}

const kolNode = () => db.collection(KOLEKSI.makNode);
const keNode = (d) => ({ id: d.id, ...d.data() });

/** Semua versi (node akar) satu tahun anggaran; `tx` opsional. */
async function daftarVersi(tahunAnggaran, tx = null) {
  const q = kolNode().where('tahunAnggaran', '==', tahunAnggaran).where('tingkat', '==', 'tahun');
  return (await (tx ? tx.get(q) : q.get())).docs.map(keNode);
}

/** Semua node satu versi (termasuk akarnya); `tx` opsional. */
async function nodeVersi(versiId, tx = null) {
  const q = kolNode().where('versiId', '==', versiId);
  return (await (tx ? tx.get(q) : q.get())).docs.map(keNode);
}

module.exports = {
  TINGKAT_MAK,
  TINGKAT_KODE,
  LABEL_TINGKAT,
  kodeBaku,
  bagianKunci,
  indeksKunci,
  kunciDariKodeMak,
  versiPada,
  daftarVersi,
  nodeVersi,
};
