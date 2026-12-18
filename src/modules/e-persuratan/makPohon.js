/**
 * Pembantu pohon MAK (`mak_node`, docs/skema-database.md §5.3) untuk seluruh e-Persuratan:
 * MAK Setup, pilihan MAK di form LPJ, dan verifikasi. Satu tahun anggaran bisa punya beberapa VERSI;
 * tiap versi = satu pohon ber-`versiId` yang akarnya (`tingkat: 'tahun'`) memuat nama & tanggal berlaku.
 * Node: { id, tahunAnggaran, versiId, tingkat, kode, nama, indukId, pagu, lockPagu?, realisasiLalu?,
 *   realisasiIni?, diubahManual?, aktif, urutan }; akar versi + { berlakuMulai, diaktifkanPada, sumber }.
 * Aturan kode baku & versi berlaku SAMA dengan functions/src/makPohon.js.
 */

/** Tingkat dari akar ke daun (kode di field `tingkat`; `tahun` = akar Versi MAK). */
export const TINGKAT_MAK = Object.freeze([
  'tahun',
  'program',
  'kegiatan',
  'kro',
  'output',
  'komponen',
  'subkomponen',
  'akun',
  'item',
]);

export const LABEL_TINGKAT = Object.freeze({
  tahun: 'Versi MAK',
  program: 'Program',
  kegiatan: 'Kegiatan',
  kro: 'KRO',
  output: 'Output',
  komponen: 'Komponen',
  subkomponen: 'Sub Komponen',
  akun: 'Akun',
  item: 'Item',
});

/**
 * Tingkat yang dipilih lewat dropdown bertingkat: Program … Akun. Versi MAK-nya otomatis (versiPada),
 * dan Item dipilih per baris transaksi.
 */
export const TINGKAT_PILIHAN = Object.freeze(TINGKAT_MAK.slice(1, -1));

export const urutNode = (a, b) =>
  (a.urutan ?? 0) - (b.urutan ?? 0) ||
  String(a.kode || a.nama || '').localeCompare(String(b.kode || b.nama || ''), 'id', {
    numeric: true,
  });

const aktif = (n) => n.aktif !== false;

/** Pilihan di bawah `indukId` (akar versi atau pilihan tingkat sebelumnya): anak aktif selain Item. */
export function pilihanTingkat(nodes, indukId) {
  if (!indukId) return [];
  return nodes
    .filter((n) => n.indukId === indukId && n.tingkat !== 'item' && aktif(n))
    .sort(urutNode);
}

/** Label pilihan: "KODE — Nama" (atau nama saja bila tanpa kode). */
export const labelNode = (n) => (n?.kode ? `${n.kode} — ${n.nama || ''}` : n?.nama || '');

/** Rantai node dari akar sampai `nodeId` (akar pertama). */
export function rantaiNode(byId, nodeId) {
  const rantai = [];
  let n = byId[nodeId];
  for (let jaga = 0; n && jaga < TINGKAT_MAK.length; jaga++) {
    rantai.unshift(n);
    n = n.indukId ? byId[n.indukId] : null;
  }
  return rantai;
}

/** Kode MAK dari Akun ke atas, digabung spasi; kode kosong (akar versi) dilewati. */
export const kodeMakDari = (byId, akunNodeId) =>
  rantaiNode(byId, akunNodeId)
    .map((n) => n.kode)
    .filter(Boolean)
    .join(' ');

/** Item aktif di bawah Akun (untuk baris Detail Transaksi). */
export const itemDiAkun = (nodes, akunNodeId) =>
  akunNodeId
    ? nodes
        .filter((n) => n.indukId === akunNodeId && n.tingkat === 'item' && aktif(n))
        .sort(urutNode)
    : [];

/**
 * Pilihan MAK (`Mak`, skema §3) dari node Akun terpilih: kode lengkap + id tiap tingkat.
 * @returns {{ kode, akunNodeId, tahunNodeId, pilihan: Record<string, string> }}
 */
export function makDariAkun(byId, akunNodeId) {
  const rantai = rantaiNode(byId, akunNodeId);
  return {
    kode: kodeMakDari(byId, akunNodeId),
    akunNodeId: rantai.at(-1)?.tingkat === 'akun' ? akunNodeId : '',
    tahunNodeId: rantai[0]?.tingkat === 'tahun' ? rantai[0].id : '',
    pilihan: Object.fromEntries(rantai.map((n) => [n.tingkat, n.id])),
  };
}

// ─── Versi MAK ───────────────────────────────────────────────────────────────

/** Periode data SAKTI '2026-12' → 'Desember 2026' ('-' bila kosong). */
export function namaPeriode(periode) {
  const [tahun, bulan] = String(periode || '')
    .split('-')
    .map(Number);
  if (!tahun || !(bulan >= 1 && bulan <= 12)) return '-';
  return new Date(tahun, bulan - 1, 1).toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });
}

/** Sisa Item per SAKTI = pagu − lock pagu − realisasi s.d. periode. */
export const sisaItem = (n) =>
  (n?.pagu || 0) - (n?.lockPagu || 0) - (n?.realisasiLalu || 0) - (n?.realisasiIni || 0);

/**
 * Kode dalam bentuk baku untuk membandingkan antarversi: bagian terakhir kode SAKTI ('BF.6161' →
 * '6161', '051.0A' → '0A'), Sub Komponen satu huruf 'A' = '0A', Item angka 6 digit.
 */
export function kodeBaku(tingkat, kode) {
  const penuh = String(kode || '')
    .trim()
    .toUpperCase();
  const k = penuh.slice(penuh.lastIndexOf('.') + 1) || penuh;
  if (tingkat === 'subkomponen' && /^[A-Z]$/.test(k)) return `0${k}`;
  if (tingkat === 'item' && /^\d{1,5}$/.test(k)) return k.padStart(6, '0');
  return k;
}

/** Bagian kunci satu node: kode baku, atau namanya bila tanpa kode. */
export const bagianKunci = ({ tingkat, kode, nama }) =>
  kodeBaku(tingkat, kode) ||
  `~${String(nama || '')
    .trim()
    .toUpperCase()}`;

/**
 * Indeks node satu versi: `kunci(id)` = jalur kode baku dari Program sampai node itu ('' untuk akar),
 * dan `cari(kunci)` = node dengan kunci itu (yang aktif didahulukan bila kembar).
 */
export function indeksKunci(nodes) {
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
    if (!ada || (!aktif(ada) && aktif(n))) perKunci.set(k, n);
  });
  return { kunci, cari: (k) => perKunci.get(k) || null };
}

/**
 * Pencari Item berkode sama di versi lain: `cari(itemNodeId)` → node Item aktif di versi `tujuan`,
 * atau null.
 * @param {object[]} nodesAsal  versi tempat itemNodeId dipilih
 * @param {{ nodes: object[], byId: Record<string, object> }} tujuan
 */
export function pencariSetara(nodesAsal, tujuan) {
  const asal = indeksKunci(nodesAsal);
  const { cari } = indeksKunci(tujuan.nodes);
  return (nodeId) => {
    const node = tujuan.byId[nodeId] || cari(asal.kunci(nodeId));
    return node?.tingkat === 'item' && aktif(node) ? node : null;
  };
}

/** Kode MAK tersimpan ('BF 6161 BAA 001 051 0A 521211') → kunci Akun; '' bila tidak lengkap. */
export function kunciDariKodeMak(kodeMak) {
  const bagian = String(kodeMak || '')
    .trim()
    .split(/\s+/);
  if (bagian.length !== TINGKAT_PILIHAN.length) return '';
  return bagian.map((k, i) => kodeBaku(TINGKAT_PILIHAN[i], k)).join('/');
}

const milis = (t) => (typeof t?.toMillis === 'function' ? t.toMillis() : 0);

/**
 * Versi MAK yang berlaku pada `tanggal` ('YYYY-MM-DD'): versi aktif (`berlakuMulai` terisi) dengan
 * tanggal berlaku terakhir yang tidak melewati tanggal itu; sebelum versi pertama berlaku → versi
 * aktif yang paling awal. Tanggal sama → yang terakhir diaktifkan.
 */
export function versiPada(daftar, tanggal) {
  const berlaku = daftar
    .filter((v) => v.berlakuMulai && aktif(v))
    .sort(
      (a, b) =>
        a.berlakuMulai.localeCompare(b.berlakuMulai) ||
        milis(a.diaktifkanPada) - milis(b.diaktifkanPada),
    );
  return berlaku.filter((v) => v.berlakuMulai <= tanggal).at(-1) || berlaku[0] || null;
}

/**
 * Pindahkan pilihan MAK & baris transaksi ke Akun/Item berkode sama di versi `nodes`. Dipakai form
 * LPJ bila versi yang berlaku sudah berganti sejak MAK dipilih.
 * @param {object} mak  { kode, akunNodeId, … } pilihan lama
 * @param {object[]} transaksi  baris dengan salinan.itemKode/itemNama
 * @returns {{ mak: object|null, transaksi: object[], hilang: number }}  mak null = kode tidak ada di
 *   versi ini; `hilang` = baris yang Item-nya tidak ada (itemNodeId dikosongkan)
 */
export function pindahVersi(nodes, mak, transaksi = []) {
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const { kunci, cari } = indeksKunci(nodes);
  const akunKunci = byId[mak?.akunNodeId] ? kunci(mak.akunNodeId) : kunciDariKodeMak(mak?.kode);
  const akun = akunKunci ? cari(akunKunci) : null;
  const sah = !!akun && aktif(akun);
  let hilang = 0;
  const baris = transaksi.map((t) => {
    if (!t?.itemNodeId || byId[t.itemNodeId]) return t; // kosong, atau sudah di versi ini
    const item = sah
      ? cari(
          `${akunKunci}/${bagianKunci({
            tingkat: 'item',
            kode: t.salinan?.itemKode,
            nama: t.salinan?.itemNama,
          })}`,
        )
      : null;
    if (item && aktif(item)) return { ...t, itemNodeId: item.id };
    hilang += 1;
    return { ...t, itemNodeId: '' };
  });
  return { mak: sah ? makDariAkun(byId, akun.id) : null, transaksi: baris, hilang };
}
