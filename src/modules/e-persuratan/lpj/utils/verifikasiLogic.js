/**
 * Logika Berkas Verifikasi (BerkasVerifikasi.js purwarupa admin) — fungsi murni.
 *
 * Data tahap Keuangan ada di `lpj_berkas/{id}/keuangan/status` (docs/skema-database.md §5.2):
 *   verifikasi = { statusDokumen: { [kunci]: 'lengkap' }, dicetak: { [kunci]: true },
 *                  koreksi: { [itemNodeId asli]: { jumlah?, itemNodeId?, pok? } },
 *                  selesai, selesaiPada, selesaiOleh }
 *   sakti = { selesai, nomorKwitansi, berkas } · transfer = { selesai, tanggal, berkas }
 *   arsip = { selesai, tanggalArsip, berkas, drppId } · pokBeku · pejabatBeku
 *
 * Tahap berkas dihitung Function (`lpj_ringkas.tahap`): Draft → Verifikasi → Upload SAKTI →
 * Transfer → Arsip; setelah arsip selesai berkas pindah ke menu Arsip (DRPP).
 */

import {
  isPerjadin,
  lpjIdOf,
  lpjRowTotal,
  makOf,
  pelaksanaOf,
  pelaksanaUtamaOf,
  pelaksanaTransaksi,
  transaksiOf,
  uraianOf,
} from './lpjLogic';
import { tingkatUnit } from '@/utils/unitKerja';
import { sisaItem } from '../../makPohon';
import { adalahSupplier } from './supplier';

export const TAHAP = [
  { key: 'draft', label: 'Draft', kosong: 'Belum ada berkas yang belum memiliki ID LPJ.' },
  { key: 'verif', label: 'Verifikasi', kosong: 'Tidak ada berkas yang menunggu verifikasi.' },
  { key: 'sakti', label: 'Upload SAKTI', kosong: 'Tidak ada berkas yang menunggu nomor SAKTI.' },
  {
    key: 'transfer',
    label: 'Transfer',
    kosong: 'Tidak ada berkas yang menunggu bukti transfer.',
  },
  { key: 'arsip', label: 'Arsip', kosong: 'Belum ada berkas yang masuk tahap arsip.' },
];
export const TAHAP_KEYS = TAHAP.map((t) => t.key);
export const labelTahap = (key) => TAHAP.find((t) => t.key === key)?.label || key;

/** Bagian verifikasi dari dokumen keuangan/status (kosong bila belum dimulai). */
export const verifOf = (keuangan) => keuangan?.verifikasi || {};

/** Tahap Keuangan berkas bernomor dari dokumen keuangan/status (null bila arsip selesai). */
export function tahapDariKeuangan(k) {
  if (!k?.verifikasi?.selesai) return 'verif';
  if (!k.sakti?.selesai) return 'sakti';
  if (!k.transfer?.selesai) return 'transfer';
  if (!k.arsip?.selesai) return 'arsip';
  return null;
}

/**
 * Tahap Berkas Verifikasi dari dokumen ringkas: draft | verif | sakti | transfer | arsip, atau
 * null bila sudah diarsipkan (menunggu/masuk DRPP → tampil di menu Arsip).
 */
export const tahapBerkas = (r) => (TAHAP_KEYS.includes(r?.tahap) ? r.tahap : null);

/** Nominal berkas ringkas: total setelah koreksi Keuangan bila verifikasi sudah selesai. */
export const nominalRingkas = (r) => r?.keuangan?.totalVerifikasi ?? lpjRowTotal(r);

/** Cocok dengan ID LPJ, pelaksana, uraian, atau no. kwitansi SAKTI (dokumen ringkas). */
export function cocokCari(r, q) {
  if (!q) return true;
  const isi = [
    lpjIdOf(r),
    uraianOf(r),
    r.keuangan?.nomorKwitansi,
    ...pelaksanaOf(r).map((p) => p?.nama),
  ];
  return isi.some((v) =>
    String(v || '')
      .toLowerCase()
      .includes(q),
  );
}

/** Tanggal acuan urutan Daftar (tanggal SPBy, lalu waktu dibuat). */
export function tanggalUrut(r) {
  return r?.tanggalLpj || r?.dibuatPada?.toDate?.().toISOString() || '';
}

/** Nama pelaksana ringkas: banyak orang → "Nama pertama, dkk (n orang)". */
export function namaDkk(names) {
  return names.length > 3 ? `${names[0]}, dkk (${names.length} orang)` : names.join(', ');
}

/** NIP 18 digit dipisah spasi: "19900101 201501 1 001". */
export function nipSpasi(nip) {
  const s = String(nip || '');
  return s.length === 18
    ? `${s.slice(0, 8)} ${s.slice(8, 14)} ${s.slice(14, 15)} ${s.slice(15)}`
    : s || '—';
}

// ─── Dokumen yang diperiksa ──────────────────────────────────────────────────
// Dokumen: { key, nama, singkat, code, cetak, sub, opsional }
//   code  = kode singkat dokumen (sama dengan badge di Detail LPJ)
//   cetak = { jenis: 'pdf', item } (item untuk resolveDokumen) | { jenis: 'files', files } | null
//   (null = dokumen fisik dari pelaksana, mis. tiket — hanya dicentang)
//   opsional = tidak semua kegiatan punya dokumen ini; verifikasi boleh selesai tanpa dicentang

const pdf = (item) => ({ jenis: 'pdf', item });

function dokTunggal(key, nama, code) {
  return { key, nama, singkat: nama, code, cetak: pdf({ key, docKey: key, label: nama }) };
}

/** Dokumen per pelaksana; jadi kelompok yang bisa dibuka bila pelaksananya lebih dari satu. */
function perOrang(pelaksana, docKey, nama, code) {
  const docs = pelaksana.map((p) => ({
    key: `${docKey}_${p.pegawaiId}`,
    nama: `${nama} — ${p.nama}`,
    singkat: p.nama,
    code,
    cetak: pdf({
      key: `${docKey}_${p.pegawaiId}`,
      docKey,
      pegawai: p,
      label: `${nama} — ${p.nama}`,
    }),
  }));
  if (docs.length > 1) return { label: nama, code, kelompok: true, satuan: 'pelaksana', docs };
  if (docs.length === 1) {
    return {
      label: null,
      docs: [{ ...docs[0], nama, singkat: nama, sub: `Pelaksana: ${pelaksana[0].nama}` }],
    };
  }
  return { label: null, docs: [{ key: docKey, nama, singkat: nama, code, cetak: null }] };
}

/**
 * Lampiran unggahan pelaksana: kelompok berisi satu baris per berkas (Meta). `opsional` = boleh
 * kosong; berkas yang sudah diunggah tetap wajib diperiksa.
 */
function kelompokLampiran(files, code, { opsional = false } = {}) {
  if (!files.length) {
    return {
      label: null,
      docs: [
        {
          key: 'lampiran',
          nama: 'Lampiran',
          singkat: 'Lampiran',
          code,
          cetak: null,
          sub: 'Belum ada lampiran yang diunggah pelaksana',
          opsional,
        },
      ],
    };
  }
  return {
    label: 'Lampiran',
    code,
    kelompok: true,
    satuan: 'berkas',
    docs: files.map(({ key, judul, file }) => ({
      key,
      nama: `Lampiran — ${file.nama || judul}`,
      singkat: judul ? `${judul} · ${file.nama || ''}` : file.nama || 'Berkas',
      code,
      cetak: { jenis: 'files', files: [file] },
    })),
  };
}

/**
 * Kelompok dokumen Pemeriksaan Dokumen (pegawai2DocGroups purwarupa, dipetakan ke dokumen
 * berkas): { label, code, kelompok, satuan, docs }[], urut seperti Detail LPJ.
 * Kunci dokumen hanya huruf/angka/garis bawah, aman sebagai nama field Firestore.
 */
export function kelompokDokumen(berkas) {
  const pelaksana = pelaksanaOf(berkas);
  // Rincian SPBy, SPTJM, dan Surat Pernyataan: sebanyak pelaksana di Detail Transaksi
  const bertransaksi = pelaksanaTransaksi(berkas);
  if (!isPerjadin(berkas)) {
    const lamp = berkas.lampiran || {};
    const files = [
      ...(lamp.foto || []).map((file, i) => ({
        key: `foto_bukti_${i}`,
        judul: 'Foto Bukti/Produk',
        file,
      })),
      ...(lamp.nota || []).map((file, i) => ({
        key: `nota_pembayaran_${i}`,
        judul: 'Nota Pembayaran',
        file,
      })),
    ];
    return [
      {
        label: null,
        docs: [dokTunggal('spby', 'SPBy', 'SPBY'), dokTunggal('nota_dinas', 'Nota Dinas', 'ND')],
      },
      perOrang(bertransaksi, 'sptjm', 'SPTJM', 'SPTJM'),
      { label: null, docs: [dokTunggal('kwitansi', 'Kwitansi', 'KWT')] },
      kelompokLampiran(files, 'DOC'),
    ];
  }

  const fotos = (berkas.laporan?.foto || []).map((file, i) => ({
    key: `foto_laporan_${i}`,
    judul: 'Foto Kegiatan',
    file,
  }));
  return [
    { label: null, docs: [dokTunggal('sp', 'Surat Perintah (SP)', 'SP')] },
    perOrang(pelaksana, 'spd', 'SPD', 'SPD'),
    { label: null, docs: [dokTunggal('spby', 'SPBy', 'SPBY')] },
    perOrang(bertransaksi, 'rincian_spby', 'Rincian SPBy', 'RSB'),
    {
      label: null,
      docs: [
        dokTunggal('nota_dinas', 'Nota Dinas', 'ND'),
        dokTunggal('kwitansi', 'Kwitansi', 'KWT'),
      ],
    },
    perOrang(bertransaksi, 'sptjm', 'SPTJM', 'SPTJM'),
    perOrang(bertransaksi, 'suratpernyataan', 'Surat Pernyataan Pengeluaran', 'SPP'),
    { label: null, docs: [dokTunggal('nominatif', 'Daftar Nominatif', 'NOM')] },
    { label: null, docs: [dokTunggal('laporan', 'Laporan Kegiatan', 'LAP')] },
    kelompokLampiran(fotos, 'FOTO', { opsional: true }),
    {
      label: null,
      docs: [
        {
          key: 'tiket',
          nama: 'Tiket dan Boarding Pass',
          singkat: 'Tiket dan Boarding Pass',
          code: 'TKT',
          cetak: null,
          opsional: true,
        },
        {
          key: 'bill_hotel',
          nama: 'Bill Hotel',
          singkat: 'Bill Hotel',
          code: 'HTL',
          cetak: null,
          opsional: true,
        },
      ],
    },
  ];
}

export const semuaDokumen = (kelompok) => kelompok.flatMap((g) => g.docs);

export const dokLengkap = (verif, key) => verif.statusDokumen?.[key] === 'lengkap';
export const dokDicetak = (verif, key) => !!verif.dicetak?.[key];

/** Dokumen wajib yang belum dicentang; verifikasi baru bisa diselesaikan bila kosong. */
export const wajibBelum = (docs, verif) =>
  docs.filter((d) => !d.opsional && !dokLengkap(verif, d.key));

// ─── Nominal (Detail Transaksi & Lembar Verifikasi) ──────────────────────────

/**
 * POK Terakhir = sisa Item menurut SAKTI (pagu − lock − realisasi s.d. periode) di versi MAK yang
 * sedang berlaku; LPJ di aplikasi ini tidak menguranginya. Konteks `mak` (useMakBerkas):
 *   - sebelum verifikasi selesai: { byId (node versi milik berkas), setara(itemNodeId) → Item
 *     berkode sama di versi yang berlaku };
 *   - sesudahnya: { pok } (= pokBeku, dibekukan saat verifikasi).
 * null bila Item tidak ada di versi yang berlaku.
 */
export function pokItem(mak, nodeId) {
  if (mak?.pok) return mak.pok[nodeId] ?? null;
  const node = mak?.setara?.(nodeId);
  return node ? sisaItem(node) : null;
}

/** Kode & nama Item dari node MAK (cadangan: salinan di baris transaksi). */
function infoItem(mak, nodeId, cadangan) {
  const node = mak?.byId?.[nodeId];
  return {
    kode: node?.kode || cadangan.kode || '',
    label: node?.nama || cadangan.label || '',
  };
}

/**
 * Nominal tiap Item berkas (pegawai2Nominal purwarupa). Transaksi dengan Item yang sama
 * dijumlahkan. `verif.koreksi` hanya menyimpan yang DIUBAH Keuangan, berkunci Item asli:
 *   { [itemAsli]: { jumlah?, itemNodeId?, itemKode?, itemNama? (Item pengganti), pok? (POK manual) } }
 * Perjadin: Jumlah/POK/Sisa dibaca per Item; Non-Perjadin: satu Jumlah, POK, & Sisa untuk berkas.
 */
export function nominalBerkas(berkas, verif, mak) {
  const koreksi = verif?.koreksi || {};
  const urut = [];
  const asliByKey = {};
  transaksiOf(berkas).forEach((t) => {
    if (!t.itemNodeId && !t.jumlah) return;
    const key = t.itemNodeId || 'tanpa_item';
    if (!asliByKey[key]) {
      asliByKey[key] = {
        kode: t.salinan?.itemKode || '',
        label: t.salinan?.itemNama || '',
        total: 0,
      };
      urut.push(key);
    }
    asliByKey[key].total += Number.isInteger(t.jumlah) ? t.jumlah : 0;
  });

  const lines = urut.map((key) => {
    const asli = asliByKey[key];
    const k = koreksi[key] || {};
    const itemId = k.itemNodeId || key;
    // Item pengganti membawa salinan kode/nama sendiri (dipakai setelah pohon MAK tidak dimuat)
    const info =
      itemId === key
        ? infoItem(mak, key, asli)
        : infoItem(mak, itemId, { kode: k.itemKode, label: k.itemNama });
    const nilai = k.jumlah ?? asli.total;
    const pokDef = pokItem(mak, itemId);
    const pok = k.pok ?? pokDef;
    return {
      key,
      itemId,
      codeAsli: key,
      kode: info.kode,
      label: info.label,
      asli: asli.total,
      nilai,
      pokDef,
      pok,
      sisa: pok == null ? null : pok - nilai,
    };
  });

  const perItem = isPerjadin(berkas);
  const total = lines.reduce((a, l) => a + l.nilai, 0);
  const jumlahAsli = lines.reduce((a, l) => a + l.asli, 0);
  const multi = perItem && lines.length > 1;
  let pok = null;
  if (!multi) {
    const ada = lines.filter((l) => l.pok != null);
    pok = ada.length ? ada.reduce((a, l) => a + l.pok, 0) : null;
  }
  const edited =
    total !== jumlahAsli ||
    lines.some((l) => l.nilai !== l.asli || l.itemId !== l.codeAsli || koreksi[l.key]?.pok != null);
  return {
    lines,
    total,
    jumlah: total,
    jumlahAsli,
    perItem,
    multi,
    pok,
    sisa: pok == null ? null : pok - total,
    edited,
  };
}

/** POK per Item yang dibekukan saat verifikasi selesai (`keuangan/status.pokBeku`). */
export function pokUntukDibekukan(berkas, verif, mak) {
  const hasil = {};
  nominalBerkas(berkas, verif, mak).lines.forEach((l) => {
    if (l.pok != null) hasil[l.itemId] = Math.round(l.pok);
  });
  return hasil;
}

// ─── Lembar Verifikasi ───────────────────────────────────────────────────────

/** "Rp.195.000,-" seperti penulisan di lembar. */
export const rpTitik = (n) => 'Rp.' + Math.round(Number(n) || 0).toLocaleString('id-ID') + ',-';

/**
 * Baris tabel lembar menurut format kantor: [label, kunci dokumen Pemeriksaan Dokumen yang
 * mewakilinya]. Kunci dokumen per pelaksana/berkas berawalan sama ("spd_{pegawaiId}"). Setiap dokumen
 * wajib masuk ke salah satu baris. POK Terakhir dan SPP (kosong) ditambahkan template.
 */
const BARIS_PERJADIN = [
  ['Nota Dinas', ['nota_dinas']],
  ['Daftar Nominatif', ['nominatif']],
  ['Surat Perintah', ['sp']],
  ['SPD', ['spd']],
  // Lembar belakang SPD ("Tiba di") + Perhitungan SPD Rampung di Surat Pernyataan Pengeluaran
  ['Rampung Tiba', ['spd', 'suratpernyataan']],
  ['Kuitansi', ['kwitansi', 'spby']],
  ['Rincian Biaya Perjalanan Dinas', ['suratpernyataan']],
  // Rincian SPBy = pernyataan pengeluaran tanpa bukti; SPTJM menyatakan daftar ini benar
  ['Daftar Pengeluaran Riil', ['rincian_spby', 'sptjm']],
  ['Tiket dan Boarding Pass', ['tiket']],
  ['Bill Hotel/Surat Pernyataan Tidak Menginap di Hotel', ['bill_hotel']],
  ['Laporan Perjalanan Dinas', ['laporan', 'foto_laporan']],
];
const BARIS_NON_PERJADIN = [
  ['Nota Dinas', ['nota_dinas']],
  ['Kuitansi/Bukti Pembelian', ['kwitansi', 'nota_pembayaran']],
  ['Berkas Pertanggungjawaban', ['spby', 'sptjm', 'foto_bukti', 'lampiran']],
];

/**
 * Baris tabel lembar; kolom Staf PPK tercentang bila semua dokumen di baris itu tercentang. Kolom
 * PPK dan Keterangan dibiarkan kosong untuk diisi tangan.
 */
export function barisLembar(berkas, docs, verif) {
  const baris = isPerjadin(berkas) ? BARIS_PERJADIN : BARIS_NON_PERJADIN;
  return baris.map(([label, kunci]) => {
    const isi = docs.filter((d) => kunci.some((k) => d.key === k || d.key.startsWith(`${k}_`)));
    return { label, staf: isi.length > 0 && isi.every((d) => dokLengkap(verif, d.key)) };
  });
}

/**
 * "Bagian" lembar Non-Perjadin: nama urusan/subseksi pelaksana utama, atau pelaksana pertama
 * yang punya. Bila tidak ada (semuanya langsung di subbagian/seksi), nama subbagian/seksi itu;
 * pegawai tingkat kantor dilewati.
 * @param {(pegawaiId: string) => object|undefined} unitPegawai  unit kerja pegawai (`pegawai_unit`)
 */
export function bagianNonPerjadin(berkas, unitPegawai) {
  const utama = pelaksanaUtamaOf(berkas);
  const units = [utama, ...pelaksanaOf(berkas)]
    .filter(Boolean)
    .map((p) => unitPegawai?.(p.pegawaiId))
    .filter(Boolean);
  const unit = [2, 1].map((t) => units.find((u) => tingkatUnit(u.jenis) === t)).find(Boolean);
  return unit?.nama || '';
}

/**
 * Isi "Bagian" Lembar Verifikasi. Perjadin: seksi di SPD. Non-Perjadin: bagian yang dicatat
 * Keuangan (`verifikasi.bagian`, dibekukan saat verifikasi selesai); bila belum ada dan pelaksana
 * utamanya supplier: unit Alokasi Pagu MAK berkas (`bagianAlokasi`); selain itu unit kerja pelaksana.
 * @param {{ verifikasi?, unitPegawai?, bagianAlokasi?: string }} konteks
 */
export function bagianLembar(berkas, { verifikasi, unitPegawai, bagianAlokasi } = {}) {
  if (isPerjadin(berkas)) return berkas.spd?.seksi || '';
  if (verifikasi?.bagian) return verifikasi.bagian;
  if (adalahSupplier(pelaksanaUtamaOf(berkas))) return bagianAlokasi || '';
  return bagianNonPerjadin(berkas, unitPegawai);
}

/** Isi "Catatan Staf PPK": "Lengkap", atau dokumen wajib yang belum diperiksa. */
export function catatanLembar(docs, verif) {
  const tunggu = wajibBelum(docs, verif);
  if (!tunggu.length) return 'Lengkap';
  return (
    'Menunggu pemeriksaan: ' +
    (tunggu.length > 3 ? `${tunggu.length} dokumen` : tunggu.map((d) => d.nama).join(', '))
  );
}

/**
 * Data lengkap Lembar Verifikasi untuk template PDF `lembar-verifikasi` di
 * src/components/SuratPreview/SuratPreviewCanvas.jsx (lewat resolveDokumen → `data.lembar`).
 * @param {{ mak?, pejabat?, verifikasi?, unitPegawai?, bagianAlokasi? }} konteks  verifikasi = bagian
 *   verifikasi keuangan/status; unitPegawai & bagianAlokasi = lihat bagianLembar
 */
export function dataLembar(berkas, { mak, pejabat, verifikasi, unitPegawai, bagianAlokasi } = {}) {
  const verif = verifikasi || {};
  const perjadin = isPerjadin(berkas);
  const docs = semuaDokumen(kelompokDokumen(berkas));
  const nom = nominalBerkas(berkas, verif, mak);
  return {
    id: lpjIdOf(berkas),
    jenisTeks: perjadin ? 'PERJALANAN DINAS' : 'GANTI UANG PERSEDIAAN',
    meta: [
      [
        ['Biro/ Divisi', 'Sub Bagian Tata Usaha'],
        ['Bagian', bagianLembar(berkas, { verifikasi: verif, unitPegawai, bagianAlokasi })],
        ['Kegiatan', uraianOf(berkas)],
      ],
      [
        ['MAK', makOf(berkas)?.kode || ''],
        ['Jumlah', nom.multi ? null : rpTitik(nom.jumlah)],
      ],
      [
        ['Nama Pelaksana', pelaksanaUtamaOf(berkas)?.nama || ''],
        ['Nama BPP / Bendahara', pejabat?.bendahara?.nama || ''],
      ],
    ],
    nom,
    rows: barisLembar(berkas, docs, verif),
    catatan: catatanLembar(docs, verif),
  };
}
