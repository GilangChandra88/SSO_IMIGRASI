/**
 * Impor CSV hierarki kode surat (`surat_kode`): urai berkas, cocokkan dengan kode yang sudah ada,
 * dan susun rencana tulis (kode baru + perubahan nama/status). Murni (tanpa Firestore) supaya
 * pratinjau cepat dan bisa diuji.
 *
 * Format kolom (judul baris pertama, huruf besar/kecil & spasi bebas):
 *   KOP, KODE 1, KETERANGAN KODE 1, KODE 2, KETERANGAN KODE 2, KODE 3, KETERANGAN KODE 3
 * Kolom KETERANGAN KOP opsional. Satu baris = satu jalur KOP → Kode 1 → Kode 2 → Kode 3; tingkat
 * yang kosong di ujung kanan berarti jalurnya berhenti di tingkat sebelumnya. Kode dicocokkan per
 * induk (induk + kode sama = kode yang sama), jadi berkas yang sama aman diimpor berulang kali.
 */

import { PANJANG, LIMIT_KUERI } from '@/utils/batas';
import { HIERARKI_KODE } from '../data/nomorSuratConfig';

const KODE_SAH = /^[A-Za-z0-9./-]+$/;
const BATAS_DAFTAR = 300; // peringatan/galat yang ditampilkan (sisanya hanya dihitung)

export const JUDUL_TEMPLATE = [
  'KOP',
  'KODE 1',
  'KETERANGAN KODE 1',
  'KODE 2',
  'KETERANGAN KODE 2',
  'KODE 3',
  'KETERANGAN KODE 3',
];

/** Isi berkas template (contoh kode klasifikasi umum, bukan data pribadi). */
export function templateCsvKodeSurat() {
  const baris = [
    JUDUL_TEMPLATE,
    ['IMI.CONTOH', 'UM', 'UMUM', '01', 'Kearsipan', '01', 'Penciptaan Arsip'],
    ['IMI.CONTOH', 'UM', 'UMUM', '01', 'Kearsipan', '02', 'Layanan Penggunaan Arsip'],
    ['IMI.CONTOH', 'KU', 'KEUANGAN', '01', 'Pelaksanaan Anggaran', '', ''],
  ];
  const sel = (s) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return `\uFEFF${baris.map((r) => r.map(sel).join(',')).join('\r\n')}\r\n`;
}

/** Pecah teks CSV menjadi baris sel: tanda kutip, pemisah koma/titik koma/tab (dari baris judul). */
export function uraiCsv(teks) {
  const isi = String(teks || '').replace(/^\uFEFF/, '');
  const judul = isi.split(/\r?\n/, 1)[0] || '';
  const pemisah = [',', ';', '\t']
    .map((p) => [p, judul.split(p).length])
    .sort((a, b) => b[1] - a[1])[0][0];
  const hasil = [];
  let baris = [];
  let sel = '';
  let kutip = false;
  for (let i = 0; i < isi.length; i += 1) {
    const c = isi[i];
    if (kutip) {
      if (c === '"' && isi[i + 1] === '"') {
        sel += '"';
        i += 1;
      } else if (c === '"') kutip = false;
      else sel += c;
    } else if (c === '"') kutip = true;
    else if (c === pemisah) {
      baris.push(sel);
      sel = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && isi[i + 1] === '\n') i += 1;
      baris.push(sel);
      hasil.push(baris);
      baris = [];
      sel = '';
    } else sel += c;
  }
  if (sel !== '' || baris.length) {
    baris.push(sel);
    hasil.push(baris);
  }
  return hasil;
}

const bersih = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();
const kunciJudul = (s) =>
  bersih(s)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/** Letak kolom tiap tingkat: { kode: indeks, nama: indeks|-1 }. */
function petaKolom(judul) {
  const cari = (...nama) => {
    for (const n of nama) {
      const i = judul.indexOf(n);
      if (i !== -1) return i;
    }
    return -1;
  };
  return [0, 1, 2, 3].map((t) =>
    t === 0
      ? { kode: cari('kop', 'kodekop'), nama: cari('keterangankop', 'namakop', 'uraiankop') }
      : {
          kode: cari(`kode${t}`, `kodesurat${t}`),
          nama: cari(
            `keterangankode${t}`,
            `namakode${t}`,
            `uraiankode${t}`,
            `keterangan${t}`,
            `keterangankodesurat${t}`,
          ),
        },
  );
}

/**
 * Susun rencana impor.
 * @param {string} teks  isi berkas CSV
 * @param {{ id, kode, nama, tingkat: number, indukId: string|null, aktif: boolean }[]} nodesDb
 *   kode surat yang sudah ada (semua, termasuk nonaktif)
 * @param {() => string} buatId  pembuat id dokumen baru
 * @returns {{
 *   galatUmum?: string,
 *   baru: { id, kode, nama, tingkat, indukId }[],
 *   ubah: [string, { nama?: string, aktif?: true }][],
 *   ringkas: { baruPerTingkat: number[], namaBerubah: number, diaktifkan: number, sama: number,
 *     barisData: number, dipadatkan: number },
 *   peringatan: { baris: number, pesan: string }[], galat: { baris: number, pesan: string }[],
 *   jumlahPeringatan: number, jumlahGalat: number,
 * }}
 */
export function rencanaImporKode(teks, nodesDb, buatId) {
  const ringkas = {
    baruPerTingkat: [0, 0, 0, 0],
    namaBerubah: 0,
    diaktifkan: 0,
    sama: 0,
    barisData: 0,
    dipadatkan: 0,
  };
  const kosong = (galatUmum) => ({
    galatUmum,
    baru: [],
    ubah: [],
    ringkas,
    peringatan: [],
    galat: [],
    jumlahPeringatan: 0,
    jumlahGalat: 0,
  });

  const tabel = uraiCsv(teks);
  if (!tabel.length || tabel.every((r) => r.every((s) => !bersih(s)))) {
    return kosong('Berkas kosong.');
  }
  const kolom = petaKolom(tabel[0].map(kunciJudul));
  const hilang = [
    kolom[0].kode === -1 && 'KOP',
    kolom[1].kode === -1 && 'KODE 1',
    kolom[1].nama === -1 && 'KETERANGAN KODE 1',
  ].filter(Boolean);
  if (hilang.length) {
    return kosong(
      `Kolom wajib tidak ditemukan di baris judul: ${hilang.join(', ')}. Gunakan template.`,
    );
  }

  // Peta kode per induk: "indukId|KODE" → node (kode dibandingkan tanpa beda huruf besar/kecil)
  const kunci = (indukId, kode) => `${indukId ?? ''}|${kode.toUpperCase()}`;
  const peta = new Map();
  nodesDb.forEach((n) => {
    const k = kunci(n.indukId, String(n.kode || ''));
    if (!peta.has(k)) peta.set(k, { ...n, asal: 'db' });
  });

  const baru = [];
  const ubah = new Map();
  const dariCsv = new Map(); // kunci → { nama, baris } kemunculan pertama di berkas
  const peringatan = [];
  const galat = [];
  let jumlahPeringatan = 0;
  let jumlahGalat = 0;
  const catat = (daftar, baris, pesan) => {
    if (daftar === galat) jumlahGalat += 1;
    else jumlahPeringatan += 1;
    if (daftar.length < BATAS_DAFTAR) daftar.push({ baris, pesan });
  };
  const jalurTeks = (jalur) => jalur.map((j) => j.kode).join('.');

  tabel.slice(1).forEach((row, i) => {
    const baris = i + 2;
    if (row.every((s) => !bersih(s))) return;
    ringkas.barisData += 1;

    // 1. Baca & periksa seluruh jalur dulu; baris bermasalah dilewati utuh
    const jalur = [];
    let berhenti = false;
    for (let t = 0; t < 4; t += 1) {
      const kol = kolom[t];
      let kode = kol.kode === -1 ? '' : bersih(row[kol.kode]).replace(/\s/g, '');
      const nama = kol.nama === -1 ? '' : bersih(row[kol.nama]);
      if (!kode) {
        if (t === 0) return catat(galat, baris, 'KOP kosong.');
        if (nama) return catat(galat, baris, `${HIERARKI_KODE[t]}: keterangan terisi tanpa kode.`);
        berhenti = true;
        continue;
      }
      if (berhenti) {
        return catat(galat, baris, `${HIERARKI_KODE[t]} terisi, tetapi tingkat sebelumnya kosong.`);
      }
      // Excel membuang nol di depan ("01" → "1"): kode angka tingkat 2–3 dikembalikan ke dua digit
      const padat = t >= 2 && /^\d$/.test(kode);
      if (padat) kode = `0${kode}`;
      if (kode.length > PANJANG.kodeSurat || !KODE_SAH.test(kode)) {
        return catat(
          galat,
          baris,
          `${HIERARKI_KODE[t]} "${kode}" tidak sah (maks. ${PANJANG.kodeSurat} karakter: huruf, angka, titik, garis miring, tanda hubung).`,
        );
      }
      if (nama.length > PANJANG.namaKodeSurat) {
        return catat(
          galat,
          baris,
          `Keterangan ${HIERARKI_KODE[t]} "${kode}" lebih dari ${PANJANG.namaKodeSurat} karakter.`,
        );
      }
      jalur.push({ t, kode, nama, padat });
    }

    // 2. Terapkan jalur: pakai kode yang sudah ada, atau buat baru
    let indukId = null;
    const lewat = [];
    for (const { t, kode, nama, padat } of jalur) {
      const k = kunci(indukId, kode);
      lewat.push({ kode });
      const pertama = dariCsv.get(k);
      let node = peta.get(k);
      if (padat && !pertama) ringkas.dipadatkan += 1; // dihitung sekali per kode

      if (pertama) {
        // Sudah diproses di baris sebelumnya: keterangan berbeda = kode ganda di berkas
        if (nama && nama !== pertama.nama) {
          catat(
            peringatan,
            baris,
            `Kode ${jalurTeks(lewat)} sudah dipakai "${pertama.nama}" (baris ${pertama.baris}); "${nama}" dilewati.`,
          );
          return; // tingkat di bawahnya ikut dilewati agar tidak masuk ke induk yang keliru
        }
      } else if (node) {
        const namaAkhir = nama || node.nama;
        dariCsv.set(k, { nama: namaAkhir, baris });
        const perubahan = {};
        if (nama && nama !== node.nama) {
          perubahan.nama = nama;
          ringkas.namaBerubah += 1;
        }
        if (node.aktif === false) {
          perubahan.aktif = true;
          ringkas.diaktifkan += 1;
        }
        if (Object.keys(perubahan).length) ubah.set(node.id, perubahan);
        else ringkas.sama += 1;
      } else {
        const namaBaru = nama || (t === 0 ? `KOP ${kode}` : '');
        if (!namaBaru) {
          catat(galat, baris, `Keterangan ${HIERARKI_KODE[t]} "${kode}" kosong.`);
          return;
        }
        node = { id: buatId(), kode, nama: namaBaru, tingkat: t, indukId, aktif: true };
        peta.set(k, node);
        dariCsv.set(k, { nama: namaBaru, baris });
        baru.push({ id: node.id, kode, nama: namaBaru, tingkat: t, indukId });
        ringkas.baruPerTingkat[t] += 1;
      }
      indukId = node.id;
    }
  });

  if (!ringkas.barisData) return kosong('Berkas hanya berisi baris judul.');
  if (nodesDb.length + baru.length > LIMIT_KUERI.kodeSurat) {
    return kosong(
      `Jumlah kode surat akan menjadi ${nodesDb.length + baru.length}, melebihi batas ${LIMIT_KUERI.kodeSurat}.`,
    );
  }
  // Induk dibuat lebih dulu (urutan tingkat) agar pohon tampil bertahap dengan rapi
  baru.sort((a, b) => a.tingkat - b.tingkat);
  return {
    baru,
    ubah: [...ubah],
    ringkas,
    peringatan,
    galat,
    jumlahPeringatan,
    jumlahGalat,
  };
}
