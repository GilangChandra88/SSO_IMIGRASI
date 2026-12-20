/**
 * Hitungan Ringkasan Pagu (tanpa Firebase): angka SAKTI Item satu versi MAK dijumlahkan per KRO, lalu
 * per urusan/subseksi menurut pasangan `mak_kro_unit`. Item & induk yang nonaktif dilewati, sama
 * dengan Rekap MAK Setup. Realisasi LPJ di aplikasi (`mak_rekap`) ikut dijumlahkan ke KRO Item-nya,
 * termasuk Item yang tercatat di versi lain (dicocokkan lewat jalur kode KRO).
 */
import { tingkatUnit } from '@/utils/unitKerja';
import { indeksKunci, sisaItem, urutNode } from '../../makPohon';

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

/**
 * KRO aktif satu versi dalam urutan pohon, masing-masing dengan Program & Kegiatan-nya.
 * @returns {{ kunci: string, kro: object, program: object|null, kegiatan: object|null }[]}
 */
export function daftarKro(nodes) {
  const anak = new Map();
  nodes.forEach((n) => {
    if (!aktif(n)) return;
    const k = n.indukId || '';
    if (!anak.has(k)) anak.set(k, []);
    anak.get(k).push(n);
  });
  anak.forEach((d) => d.sort(urutNode));
  const { kunci } = indeksKunci(nodes);
  const hasil = [];
  const telusuri = (indukId, jalur, dalam) => {
    if (dalam > 3) return;
    (anak.get(indukId) || []).forEach((n) => {
      if (n.tingkat === 'kro') {
        hasil.push({
          kunci: kunci(n.id),
          kro: n,
          program: jalur.program,
          kegiatan: jalur.kegiatan,
        });
      } else if (n.tingkat !== 'item') {
        telusuri(n.id, { ...jalur, [n.tingkat]: n }, dalam + 1);
      }
    });
  };
  nodes
    .filter((n) => n.tingkat === 'tahun')
    .forEach((akar) => telusuri(akar.id, { program: null, kegiatan: null }, 0));
  return hasil;
}

/**
 * Unit yang bisa dipasangkan dengan KRO: urusan/subseksi, ditambah subbagian/seksi yang tidak punya
 * unit aktif di bawahnya. `aktifPohon` = `useUnitKerja().aktif` (urut pohon).
 * @returns {{ unit: object, induk: object|null }[]}
 */
export function unitPilihan(aktifPohon) {
  const byId = new Map(aktifPohon.map((u) => [u.id, u]));
  const punyaAnak = new Set(aktifPohon.map((u) => u.indukId).filter(Boolean));
  return aktifPohon
    .filter((u) => {
      const t = tingkatUnit(u.jenis);
      return t === 2 || (t === 1 && !punyaAnak.has(u.id));
    })
    .map((u) => {
      const induk = byId.get(u.indukId);
      return { unit: u, induk: induk && induk.jenis !== 'kantor' ? induk : null };
    });
}

/**
 * Susun Ringkasan Pagu.
 * @param {object} p
 * @param {object[]} p.nodes  isi versi MAK yang berlaku
 * @param {object[]} [p.nodesLain]  node versi lain untuk Item LPJ yang tidak ada di `nodes`
 * @param {Record<string, { total: number }>} [p.rekapItem]  `mak_rekap.item`
 * @param {Record<string, string>} [p.kroUnit]  kunciKro → unitId
 * @param {object[]} p.unitAktif  `useUnitKerja().aktif`
 * @returns {{ kelompok: { unit: object, induk: object|null, baris: object[], total: object }[],
 *   belum: { baris: object[], total: object }, total: object, lpjTakDikenal: number }}
 *   baris = { kunci, kode, nama, jalur, unitHilang, diluarVersi, ...angka }; `belum` = KRO tanpa
 *   pasangan (atau unitnya sudah nonaktif); lpjTakDikenal = LPJ yang Item-nya tidak ditemukan
 */
export function susunRingkasan({ nodes, nodesLain = [], rekapItem = {}, kroUnit = {}, unitAktif }) {
  const byId = new Map([...nodesLain, ...nodes].map((n) => [n.id, n]));
  const { kunci } = indeksKunci([...byId.values()]);
  const baris = new Map();
  const barisDari = (kro, info = {}) => {
    const k = kunci(kro.id);
    if (!baris.has(k)) {
      const kegiatan = byId.get(kro.indukId);
      const program = kegiatan ? byId.get(kegiatan.indukId) : null;
      baris.set(k, {
        kunci: k,
        kode: kro.kode || '',
        nama: kro.nama || '',
        jalur: [program?.kode, kegiatan?.kode].filter(Boolean).join(' · '),
        diluarVersi: false,
        ...angkaKosong(),
        ...info,
      });
    }
    return baris.get(k);
  };

  // KRO versi berlaku (termasuk yang belum punya Item) dalam urutan pohon
  daftarKro(nodes).forEach(({ kro }) => barisDari(kro));
  nodes.forEach((n) => {
    if (n.tingkat !== 'item' || !aktifBerantai(byId, n)) return;
    const kro = kroDari(byId, n.id);
    if (!kro) return;
    tambahkan(barisDari(kro), {
      pagu: n.pagu || 0,
      lock: n.lockPagu || 0,
      realisasi: (n.realisasiLalu || 0) + (n.realisasiIni || 0),
      sisa: sisaItem(n),
    });
  });

  let lpjTakDikenal = 0;
  Object.entries(rekapItem || {}).forEach(([itemId, r]) => {
    const total = r?.total || 0;
    if (!total) return;
    const kro = kroDari(byId, itemId);
    if (!kro) {
      lpjTakDikenal += total;
      return;
    }
    barisDari(kro, { diluarVersi: true }).lpj += total;
  });

  const unitById = new Map(unitAktif.map((u) => [u.id, u]));
  const perUnit = new Map();
  const belum = { baris: [], total: angkaKosong() };
  baris.forEach((b) => {
    const unitId = kroUnit[b.kunci];
    const unit = unitId ? unitById.get(unitId) : null;
    if (!unit) {
      belum.baris.push({ ...b, unitHilang: !!unitId });
      tambahkan(belum.total, b);
      return;
    }
    if (!perUnit.has(unit.id)) perUnit.set(unit.id, []);
    perUnit.get(unit.id).push(b);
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
