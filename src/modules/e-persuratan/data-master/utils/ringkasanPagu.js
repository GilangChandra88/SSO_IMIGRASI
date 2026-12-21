/**
 * Hitungan Ringkasan Pagu & Alokasi Pagu (tanpa Firebase). Angka SAKTI Item satu versi MAK dijumlahkan
 * ke **titik setelan** alokasinya: setelan pada Item itu atau leluhur terdekatnya (`setelanUntuk`),
 * lalu titik setelan dikelompokkan per urusan/subseksi. Item tanpa setelan masuk "Belum dialokasikan"
 * per KRO. Item & induk yang nonaktif dilewati, sama dengan Rekap MAK Setup. Realisasi LPJ di
 * aplikasi (`mak_rekap`) ikut dijumlahkan menurut Item-nya, termasuk Item yang tercatat di versi lain
 * (dicocokkan lewat jalur kode).
 */
import { setelanUntuk } from '../../alokasiPagu';
import { LABEL_TINGKAT, indeksKunci, sisaItem, urutNode } from '../../makPohon';

const aktif = (n) => n?.aktif !== false;

const FORMAT_ANGKA = new Intl.NumberFormat('id-ID'); // dibuat sekali, bukan tiap panggilan

/** Rupiah bertanda ('Rp 1.500.000', '−Rp 20.000'); sisa SAKTI bisa minus. */
export const rupiah = (n) =>
  `${n < 0 ? '−' : ''}Rp ${FORMAT_ANGKA.format(Math.abs(Math.round(n || 0)))}`;

const ANGKA = ['pagu', 'lock', 'realisasi', 'sisa', 'lpj'];

/** Angka kosong untuk dijumlahkan. */
export const angkaKosong = () => Object.fromEntries(ANGKA.map((k) => [k, 0]));

/** Tambahkan angka `dari` ke `ke` (hanya kolom angka; field teks baris tidak disentuh). */
const tambahkan = (ke, dari) => {
  ANGKA.forEach((k) => {
    ke[k] += dari[k] || 0;
  });
  return ke;
};

/** Angka SAKTI satu Item. */
const angkaItem = (n) => ({
  pagu: n.pagu || 0,
  lock: n.lockPagu || 0,
  realisasi: (n.realisasiLalu || 0) + (n.realisasiIni || 0),
  sisa: sisaItem(n),
});

/** Persen realisasi SAKTI terhadap pagu (0 bila pagu kosong). */
export const persenSerap = ({ pagu, realisasi }) => (pagu > 0 ? (realisasi / pagu) * 100 : 0);

/** Node KRO di atas `id` (atau node itu sendiri), null bila tidak ada. */
function kroDari(byId, id) {
  let n = byId.get(id);
  for (let i = 0; n && i < 9; i++) {
    if (n.tingkat === 'kro') return n;
    n = n.indukId ? byId.get(n.indukId) : null;
  }
  return null;
}

/** Node dan semua induknya sampai akar versi aktif. */
function aktifBerantai(byId, n) {
  for (let i = 0; n && i < 9; i++) {
    if (!aktif(n)) return false;
    n = n.indukId ? byId.get(n.indukId) : null;
  }
  return true;
}

/** Kode leluhur sebuah node (Program … induknya), mis. 'BF · 6161 · BAA'. */
export function jalurKode(byId, n) {
  const kode = [];
  let p = n?.indukId ? byId.get(n.indukId) : null;
  for (let i = 0; p && p.tingkat !== 'tahun' && i < 9; i++) {
    kode.unshift(p.kode || p.nama || '');
    p = p.indukId ? byId.get(p.indukId) : null;
  }
  return kode.filter(Boolean).join(' · ');
}

/**
 * Pohon satu versi: anak aktif per induk (urut), urutan DFS, dan jumlah pagu Item aktif per node.
 * @returns {{ anak: Map<string, object[]>, urutan: Map<string, number>, pagu: Map<string, number> }}
 */
export function pohonVersi(nodes) {
  const anak = new Map();
  nodes.forEach((n) => {
    if (!aktif(n)) return;
    const k = n.indukId || '';
    if (!anak.has(k)) anak.set(k, []);
    anak.get(k).push(n);
  });
  anak.forEach((d) => d.sort(urutNode));
  const urutan = new Map();
  const pagu = new Map();
  const jalan = (n, dalam) => {
    urutan.set(n.id, urutan.size);
    let jumlah = n.tingkat === 'item' ? n.pagu || 0 : 0;
    if (dalam < 9) {
      (anak.get(n.id) || []).forEach((c) => {
        jumlah += jalan(c, dalam + 1);
      });
    }
    pagu.set(n.id, jumlah);
    return jumlah;
  };
  nodes.filter((n) => n.tingkat === 'tahun' && aktif(n)).forEach((n) => jalan(n, 0));
  return { anak, urutan, pagu };
}

export { unitPilihan } from '../../alokasiPagu';

/**
 * Susun Ringkasan Pagu.
 * @param {object} p
 * @param {object[]} p.nodes  isi versi MAK yang berlaku
 * @param {object[]} [p.nodesLain]  node versi lain untuk Item LPJ yang tidak ada di `nodes`
 * @param {Record<string, { total: number }>} [p.rekapItem]  `mak_rekap.item`
 * @param {Record<string, string>} [p.alokasi]  jalur kode → unitId (`mak_alokasi_pagu`)
 * @param {object[]} p.unitAktif  `useUnitKerja().aktif`
 * @returns {{ kelompok: { unit: object, induk: object|null, baris: object[], total: object }[],
 *   belum: { baris: object[], total: object }, total: object, lpjTakDikenal: number }}
 *   baris = { kunci, tingkat, kode, nama, jalur, pengecualian[], unitHilang, diluarVersi, ...angka }:
 *   satu baris per titik setelan (atau per KRO untuk yang belum dialokasikan); pengecualian =
 *   setelan lebih dalam di bawahnya { kunci, tingkat, kode, nama, unitNama } yang angkanya tidak
 *   ikut di baris ini; lpjTakDikenal = LPJ yang Item-nya tidak ditemukan
 */
export function susunRingkasan({ nodes, nodesLain = [], rekapItem = {}, alokasi = {}, unitAktif }) {
  const byId = new Map([...nodesLain, ...nodes].map((n) => [n.id, n]));
  const { kunci } = indeksKunci([...byId.values()]);
  const { cari } = indeksKunci(nodes); // titik setelan dicari di versi berlaku saja
  const { urutan } = pohonVersi(nodes);
  const unitById = new Map(unitAktif.map((u) => [u.id, u]));
  const baris = new Map(); // kunci baris → baris ('belum:<kunci KRO>' untuk yang belum dialokasikan)

  const barisDari = (kunciBaris, node, info) => {
    if (!baris.has(kunciBaris)) {
      baris.set(kunciBaris, {
        kunci: kunciBaris,
        nodeId: node.id,
        tingkat: LABEL_TINGKAT[node.tingkat] || '',
        kode: node.kode || '',
        nama: node.nama || '',
        jalur: jalurKode(byId, node),
        urut: urutan.get(node.id) ?? Number.MAX_SAFE_INTEGER,
        pengecualian: [],
        unitHilang: false,
        diluarVersi: false,
        ...angkaKosong(),
        ...info,
      });
    }
    return baris.get(kunciBaris);
  };

  // Baris tujuan sebuah Item: titik setelannya, atau KRO-nya di kelompok "Belum dialokasikan"
  const tujuan = (itemId) => {
    const s = setelanUntuk(alokasi, byId, kunci, itemId);
    if (s && unitById.has(s.unitId)) {
      return barisDari(s.kunci, byId.get(s.nodeId), { unitId: s.unitId });
    }
    const kro = kroDari(byId, itemId);
    if (!kro) return null;
    const b = barisDari(`belum:${kunci(kro.id)}`, kro, { unitId: '' });
    if (s) b.unitHilang = true;
    return b;
  };

  // Titik setelan yang ada di versi berlaku (juga yang belum punya Item), urut pohon
  const titik = Object.entries(alokasi)
    .map(([k, unitId]) => ({ k, unitId, node: cari(k) }))
    .filter((t) => t.node && urutan.has(t.node.id));
  titik.forEach(({ k, unitId, node }) => {
    if (unitById.has(unitId)) barisDari(k, node, { unitId });
  });
  // KRO yang sama sekali belum tersentuh setelan (di atas, di dalam, atau di bawahnya) tetap tampil
  const tersentuh = new Set();
  titik.forEach(({ node }) => {
    const kro = kroDari(byId, node.id);
    if (kro) tersentuh.add(kro.id);
  });
  nodes.forEach((n) => {
    if (n.tingkat !== 'kro' || !urutan.has(n.id) || tersentuh.has(n.id)) return;
    if (setelanUntuk(alokasi, byId, kunci, n.id)) return;
    barisDari(`belum:${kunci(n.id)}`, n, { unitId: '' });
  });

  nodes.forEach((n) => {
    if (n.tingkat !== 'item' || !aktifBerantai(byId, n)) return;
    const b = tujuan(n.id);
    if (b) tambahkan(b, angkaItem(n));
  });

  let lpjTakDikenal = 0;
  Object.entries(rekapItem || {}).forEach(([itemId, r]) => {
    const total = r?.total || 0;
    if (!total) return;
    const b = byId.has(itemId) ? tujuan(itemId) : null;
    if (!b) {
      lpjTakDikenal += total;
      return;
    }
    b.lpj += total;
    if (!urutan.has(itemId)) b.diluarVersi = true;
  });

  // Pengecualian: setelan lebih dalam yang setelan induk terdekatnya adalah titik ini
  titik.forEach(({ k, unitId, node }) => {
    const induk = node.indukId ? setelanUntuk(alokasi, byId, kunci, node.indukId) : null;
    const b = induk && baris.get(induk.kunci);
    if (!b) return;
    b.pengecualian.push({
      kunci: k,
      tingkat: LABEL_TINGKAT[node.tingkat] || '',
      kode: node.kode || '',
      nama: node.nama || '',
      unitNama: unitById.get(unitId)?.nama || 'unit nonaktif',
    });
  });

  const perUnit = new Map();
  const belum = { baris: [], total: angkaKosong() };
  [...baris.values()]
    .sort((a, b) => a.urut - b.urut)
    .forEach((b) => {
      if (!b.unitId) {
        belum.baris.push(b);
        tambahkan(belum.total, b);
        return;
      }
      if (!perUnit.has(b.unitId)) perUnit.set(b.unitId, []);
      perUnit.get(b.unitId).push(b);
    });

  const kelompok = unitAktif
    .filter((u) => perUnit.has(u.id))
    .map((unit) => {
      const isi = perUnit.get(unit.id);
      const induk = unitById.get(unit.indukId);
      return {
        unit,
        induk: induk && induk.jenis !== 'kantor' ? induk : null,
        baris: isi,
        total: isi.reduce((t, b) => tambahkan(t, b), angkaKosong()),
      };
    });

  const total = kelompok.reduce((t, k) => tambahkan(t, k.total), angkaKosong());
  tambahkan(total, belum.total);
  return { kelompok, belum, total, lpjTakDikenal };
}
