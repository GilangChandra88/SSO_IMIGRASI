/**
 * Helper MAK Setup & History (06-data-mak.js purwarupa admin): label tingkat, nama bulan, format
 * tanggal, status versi, agregat Pagu/Realisasi (angka SAKTI di tiap Item), dan rencana impor CSV.
 */

import { PANJANG } from '@/utils/batas';
import { LABEL_TINGKAT, TINGKAT_MAK, bagianKunci, namaPeriode, sisaItem } from '../../makPohon';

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

/** Pengurai CSV sederhana (tanda kutip ganda, koma, CRLF). */
export function parseCSV(text) {
  const result = [];
  let row = [];
  let inQuotes = false;
  let val = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          val += '"';
          i++;
        } else inQuotes = false;
      } else val += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') {
      row.push(val);
      val = '';
    } else if (ch === '\n' || ch === '\r') {
      row.push(val);
      result.push(row);
      row = [];
      val = '';
      if (ch === '\r' && text[i + 1] === '\n') i++;
    } else val += ch;
  }
  if (row.length > 0 || val !== '') {
    row.push(val);
    result.push(row);
  }
  return result;
}

/**
 * Rupiah CSV → bilangan bulat ('5000000', '5.000.000', 'Rp 5,000,000'); kosong = null, desimal
 * ditolak. Dengan `bolehMinus`: '-634', '−634', '-Rp 634', 'Rp -634', atau format akuntansi
 * Excel '(634)'; tanda '-' saja (nol pada format akuntansi) = 0.
 */
function bacaRupiah(raw, baris, kolom, { bolehMinus = false } = {}) {
  const tanpaRp = (t) => t.replace(/^rp\.?\s*/i, '');
  let s = String(raw ?? '').trim();
  let minus = false;
  const kurung = /^\((.*)\)$/.exec(s);
  if (kurung) [minus, s] = [true, kurung[1].trim()];
  s = tanpaRp(s);
  if (/^[-−]/.test(s)) [minus, s] = [true, tanpaRp(s.slice(1).trim())];
  if (!s) return minus ? 0 : null;
  if ((!minus || bolehMinus) && /^\d+$|^\d{1,3}([.,]\d{3})+$/.test(s)) {
    const n = Number(s.replace(/[.,]/g, ''));
    return minus && n ? -n : n;
  }
  throw new Error(
    `Baris ${baris}: ${kolom} "${raw}" tidak sah (isi rupiah bulat${bolehMinus ? ', boleh minus' : ''}, mis. 5000000).`,
  );
}

/**
 * Rencana Import CSV MAK ke SATU versi: node baru (Program → Item, format "KODE - NAMA") dan
 * perubahan pagu/realisasi Item yang sudah ada. Node yang cocok (tingkat + induk + kode baku/nama
 * sama) dipakai ulang. Kolom Tahun (bila ada) wajib sama dengan tahun anggaran versi itu; Pagu dan
 * Realisasi hanya di tingkat Item. Pagu kosong/0 dan Realisasi kosong berarti tidak diubah.
 * Realisasi = realisasi s.d. periode, disimpan sebagai Periode Lalu.
 * Tidak mengubah `nodes`.
 * @param {object[]} nodes  node versi itu
 * @param {string} text  isi berkas CSV
 * @param {() => string} buatId  pembuat id dokumen baru
 * @param {{ id: string, tahunAnggaran: number }} versi  akar versi tujuan
 * @returns {{ baru: object[], ubah: [string, object][] }}
 */
export function rencanaImportCsv(nodes, text, buatId, { id: versiId, tahunAnggaran }) {
  const parsed = parseCSV(text);
  if (parsed.length < 2) throw new Error('File kosong atau hanya berisi header.');
  // trim() juga membuang BOM dari CSV hasil Excel
  const headers = parsed[0].map((h) => h.trim().toLowerCase());
  const tingkatIsi = TINGKAT_MAK.slice(1);
  const indices = tingkatIsi.map((t) => headers.indexOf(LABEL_TINGKAT[t].toLowerCase()));
  const idxTahun = headers.indexOf('tahun');
  const idxPagu = headers.indexOf('pagu');
  const idxReal = headers.indexOf('realisasi');
  if (idxReal === -1 && headers.includes('sisa awal')) {
    throw new Error('Kolom Sisa Awal sudah diganti Realisasi. Unduh template CSV terbaru.');
  }
  if (indices[0] === -1 || indices[indices.length - 1] === -1) {
    throw new Error('Format kolom tidak sesuai template.');
  }

  const kerja = [...nodes];
  const baru = new Map();
  const ubah = new Map();
  parsed.slice(1).forEach((row, i) => {
    const baris = i + 2;
    if (!row.some((c) => c.trim())) return;
    const sel = idxTahun === -1 ? '' : (row[idxTahun] || '').trim();
    if (sel && Number(sel.split(' - ')[0]) !== tahunAnggaran) {
      throw new Error(
        `Baris ${baris}: kolom Tahun harus ${tahunAnggaran} (tahun anggaran terpilih).`,
      );
    }
    let indukId = versiId;
    let terdalam = null;
    tingkatIsi.forEach((tingkat, t) => {
      const raw = (row[indices[t]] || '').trim();
      if (!raw) return;
      let kode = '';
      let nama = raw;
      if (raw.includes(' - ')) {
        const parts = raw.split(' - ');
        kode = parts[0].trim();
        nama = parts.slice(1).join(' - ').trim();
      }
      const kunci = bagianKunci({ tingkat, kode, nama });
      terdalam = kerja.find(
        (n) => n.tingkat === tingkat && n.indukId === indukId && bagianKunci(n) === kunci,
      );
      if (!terdalam) {
        if (!nama || nama.length > PANJANG.namaMak || kode.length > PANJANG.kodeMak) {
          throw new Error(
            `Baris ${baris}: kode/nama ${LABEL_TINGKAT[tingkat]} kosong atau terlalu panjang.`,
          );
        }
        terdalam = { id: buatId(), tahunAnggaran, versiId, tingkat, kode, nama, indukId, pagu: 0 };
        kerja.push(terdalam);
        baru.set(terdalam.id, terdalam);
      }
      indukId = terdalam.id;
    });
    const pagu = idxPagu !== -1 ? bacaRupiah(row[idxPagu], baris, 'Pagu') : null;
    const realisasi =
      idxReal !== -1 ? bacaRupiah(row[idxReal], baris, 'Realisasi', { bolehMinus: true }) : null;
    if (!terdalam || (!(pagu > 0) && realisasi === null)) return;
    if (terdalam.tingkat !== 'item') {
      throw new Error(`Baris ${baris}: Pagu dan Realisasi hanya boleh diisi pada tingkat Item.`);
    }

    // Nilai sekarang = node + perubahan dari baris sebelumnya (Item yang sama bisa muncul lagi)
    const { id } = terdalam;
    const sekarang = { ...terdalam, ...ubah.get(id) };
    const isi = { pagu: pagu > 0 ? pagu : Number(sekarang.pagu) || 0 };
    const total = (sekarang.realisasiLalu || 0) + (sekarang.realisasiIni || 0);
    if (realisasi !== null && realisasi !== total) {
      Object.assign(isi, { realisasiLalu: realisasi, realisasiIni: 0 });
    }
    if (baru.has(id)) {
      Object.assign(terdalam, isi);
      return;
    }
    const gabung = { ...ubah.get(id), ...isi };
    const perubahan = Object.fromEntries(
      Object.entries(gabung).filter(([k, v]) => v !== (Number(terdalam[k]) || 0)),
    );
    if (Object.keys(perubahan).length) ubah.set(id, perubahan);
    else ubah.delete(id);
  });
  return { baru: [...baru.values()], ubah: [...ubah] };
}

/** Isi berkas Template_Import_MAK.csv (contoh kode anggaran umum, bukan data pribadi). */
export function templateCsvMak(tahun) {
  const header = ['Tahun', ...HIERARKI_MAK.slice(1), 'Pagu', 'Realisasi'];
  const contoh = [
    String(tahun),
    'WA - Program Dukungan Manajemen',
    '1048 - Pembinaan Keimigrasian',
    'EBA - Laporan Pelaksanaan Tugas',
    '994 - Layanan Umum',
    '002 - Dukungan Operasional',
    '0A - Operasional',
    '524111 - Belanja Perjalanan Dinas Biasa',
    '000001 - Perjalanan Dinas Dalam Kota',
    '5000000',
    '1500000',
  ];
  return [header.join(','), `"${contoh.join('","')}"`].join('\n');
}
