/**
 * Helper MAK Setup & History (06-data-mak.js purwarupa admin): label tingkat, nama bulan, format
 * tanggal, status versi, dan agregat Pagu/Realisasi (angka SAKTI di tiap Item).
 */

import { LABEL_TINGKAT, TINGKAT_MAK, namaPeriode, sisaItem } from '../../makPohon';

/** Label tingkat dari Versi MAK sampai Item (urutan StrukturHierarki). */
export const HIERARKI_MAK = TINGKAT_MAK.map((t) => LABEL_TINGKAT[t]);
export const TINGKAT_DARI_LABEL = Object.fromEntries(TINGKAT_MAK.map((t) => [LABEL_TINGKAT[t], t]));

export const BULAN_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

/** '2026-09-03' → '03/09/2026' (format baku tampilan). */
export function formatTanggalID(str) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '-';
}

export { namaPeriode };

/** Keterangan status versi; `berlakuId` = ID versi yang dipakai hari ini. */
export function statusVersi(v, berlakuId) {
  if (!v?.berlakuMulai) return { kode: 'nonaktif', teks: 'Nonaktif' };
  if (v.id === berlakuId) return { kode: 'dipakai', teks: 'Dipakai sekarang' };
  return { kode: 'berlaku', teks: `Berlaku mulai ${formatTanggalID(v.berlakuMulai)}` };
}

/**
 * Angka SAKTI per node: Item memakai angkanya sendiri, tingkat di atasnya menjumlahkan anaknya.
 * Data nonaktif tidak ikut dijumlahkan ke atas.
 * @param {{ byId: Map, anakDari: (id) => object[] }} indeks  indeks node tampilan
 * @returns {(id: string) => { pagu, lock, lalu, ini, sampai, sisa }}
 */
export function buatAgregat(indeks) {
  const memo = new Map();
  const hitung = (id) => {
    if (memo.has(id)) return memo.get(id);
    const node = indeks.byId.get(id);
    const hasil = { pagu: 0, lock: 0, lalu: 0, ini: 0, sampai: 0, sisa: 0 };
    memo.set(id, hasil);
    if (node?.type === LABEL_TINGKAT.item) {
      hasil.pagu = node.pagu || 0;
      hasil.lock = node.lockPagu || 0;
      hasil.lalu = node.realisasiLalu || 0;
      hasil.ini = node.realisasiIni || 0;
      hasil.sampai = hasil.lalu + hasil.ini;
      hasil.sisa = sisaItem(node);
      return hasil;
    }
    indeks.anakDari(id).forEach((c) => {
      if (c.aktif === false && node?.aktif !== false) return;
      const a = hitung(c.id);
      Object.keys(hasil).forEach((k) => {
        hasil[k] += a[k];
      });
    });
    return hasil;
  };
  return hitung;
}

/** Isian rupiah jendela Item ('' = 0, boleh minus) → bilangan bulat; null bila tidak sah. */
export function bacaRealisasi(isian, lama = 0) {
  if (isian == null) return lama; // tidak disentuh
  const teks = String(isian).trim();
  const n = teks === '' ? 0 : Number(teks);
  return Number.isInteger(n) && Math.abs(n) <= 1e12 ? n : null;
}

const BIDANG_UANG = [
  ['pagu', 'Pagu'],
  ['realisasiLalu', 'Realisasi periode lalu'],
  ['realisasiIni', 'Realisasi periode ini'],
];

/**
 * Baris "lama → baru" satu catatan `mak_perubahan` jenis `ubah` untuk History MAK.
 * @returns {{ label: string, lama: string|number, baru: string|number, uang?: boolean }[]}
 */
export function rincianPerubahan({ sebelum, sesudah }) {
  const a = sebelum || {};
  const b = sesudah || {};
  const hasil = BIDANG_UANG.filter(([k]) => k in b && a[k] !== b[k]).map(([k, label]) => ({
    label,
    lama: a[k] || 0,
    baru: b[k] || 0,
    uang: true,
  }));
  if ('kode' in b) hasil.push({ label: 'Kode', lama: a.kode, baru: b.kode });
  if ('nama' in b) hasil.push({ label: 'Nama', lama: a.nama, baru: b.nama });
  if ('aktif' in b) {
    const teks = (v) => (v ? 'Aktif' : 'Nonaktif');
    hasil.push({ label: 'Status', lama: teks(a.aktif), baru: teks(b.aktif) });
  }
  return hasil;
}
