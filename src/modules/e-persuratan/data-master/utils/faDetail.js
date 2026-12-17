/**
 * Pengurai laporan SAKTI "FA Detail (16 Segmen)" → pohon MAK + pemeriksaan hitungannya.
 * Dua jenis laporan diterima (susunannya sama): "LAPORAN KETERSEDIAAN DANA DETAIL" dan "LAPORAN
 * REALISASI SP2D". Angka Item diambil apa adanya; jumlah di tingkat atasnya tidak dipakai, hanya
 * dicocokkan dengan jumlah Item supaya salah hitung di berkas ketahuan sebelum disimpan.
 */
import { bacaXlsx } from './bacaXlsx.js';

/** Kode satuan kerja kantor di SAKTI; laporan satker lain ditolak. */
export const KODE_SATKER = '692951';

const BULAN =
  'januari februari maret april mei juni juli agustus september oktober november desember'.split(
    ' ',
  );

/** Bentuk kode tiap tingkat; `awalan` = kode wajib diawali kode induknya. */
const POLA = [
  { tingkat: 'program', re: /^[A-Z]{2}$/ },
  { tingkat: 'kegiatan', re: /^[A-Z]{2}\.\d{4}$/, awalan: true },
  { tingkat: 'kro', re: /^[A-Z]{3}$/ },
  { tingkat: 'output', re: /^[A-Z]{3}\.[A-Z0-9]{3}$/, awalan: true },
  { tingkat: 'komponen', re: /^\d{3}$/ },
  { tingkat: 'subkomponen', re: /^\d{3}\.[A-Z0-9]{2}$/, awalan: true },
  { tingkat: 'akun', re: /^\d{6}$/ },
];
const DALAM_ITEM = POLA.length;
const RE_ITEM = /^(\d{6})\.\s*([\s\S]*)$/;

/** Urutan 7 angka tiap baris laporan. */
const KOLOM = ['pagu', 'lockPagu', 'realisasiLalu', 'realisasiIni', 'realisasi', 'persen', 'sisa'];
const LABEL_KOLOM = {
  pagu: 'Pagu',
  lockPagu: 'Lock Pagu',
  realisasiLalu: 'Realisasi Periode Lalu',
  realisasiIni: 'Realisasi Periode Ini',
  realisasi: 'Realisasi s.d. Periode',
  persen: 'Persentase',
  sisa: 'Sisa Anggaran',
};
const KOLOM_RUPIAH = KOLOM.filter((k) => k !== 'persen');

const galat = (pesan) => Object.assign(new Error(pesan), { pesan });
const rapi = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();
const teksDi = (baris) => baris.sel.filter((c) => typeof c.nilai === 'string').map((c) => c.nilai);
const angkaDi = (baris) => baris.sel.filter((c) => typeof c.nilai === 'number').map((c) => c.nilai);
const keAngka = (daftar) => Object.fromEntries(KOLOM.map((k, i) => [k, daftar[i]]));

/** Kepala laporan: judul, jenis, tahun anggaran, periode, dan satker. */
function bacaKepala(baris) {
  const semua = baris.map((b) => ({ ...b, teks: teksDi(b).map(rapi) }));
  const cari = (re) => semua.map((b) => b.teks.find((t) => re.test(t))).find(Boolean) || '';
  const judul = cari(/^LAPORAN\b/i);
  const tahunAnggaran = Number(/\bTA\s+(\d{4})\b/i.exec(judul)?.[1]) || 0;
  const periode = /^Periode\s+([a-z]+)\s+(\d{4})$/i.exec(cari(/^Periode\s+[a-z]+\s+\d{4}$/i));
  const bulan = periode ? BULAN.indexOf(periode[1].toLowerCase()) + 1 : 0;
  const barisSatker = semua.find((b) => b.teks.some((t) => /^Satuan Kerja\b/i.test(t)));
  const satker = barisSatker?.teks.find((t) => /^\d{6}$/.test(t)) || '';
  const laporan = /KETERSEDIAAN DANA/i.test(judul)
    ? 'ketersediaan'
    : /REALISASI/i.test(judul)
      ? 'realisasi'
      : 'lain';
  if (!judul || !tahunAnggaran) {
    throw galat('Tahun anggaran tidak terbaca dari judul laporan (mis. "… DETAIL TA 2026").');
  }
  if (!bulan) throw galat('Periode laporan tidak terbaca (mis. "Periode Desember 2026").');
  if (satker !== KODE_SATKER) {
    throw galat(
      satker
        ? `Laporan ini milik satuan kerja ${satker}, bukan ${KODE_SATKER}.`
        : 'Kode satuan kerja tidak terbaca dari laporan.',
    );
  }
  if (Number(periode[2]) !== tahunAnggaran) {
    throw galat(`Periode laporan (${periode[2]}) berbeda dengan tahun anggarannya.`);
  }
  return {
    judul,
    laporan,
    tahunAnggaran,
    periode: `${tahunAnggaran}-${String(bulan).padStart(2, '0')}`,
  };
}

/** Teks & angka satu baris → { dalam, kode, nama } bila itu baris data, selain itu null. */
function kenaliBaris(teks) {
  const awal = rapi(teks[0]);
  const item = RE_ITEM.exec(awal);
  if (item) {
    return {
      dalam: DALAM_ITEM,
      tingkat: 'item',
      kode: item[1],
      nama: rapi([item[2], ...teks.slice(1)].join(' ')),
    };
  }
  // Tingkat selain Item selalu punya kolom kode DAN nama; potongan nama "TPI" bukan kode KRO
  if (teks.length < 2) return null;
  const dalam = POLA.findIndex((p) => p.re.test(awal));
  if (dalam < 0) return null;
  return {
    dalam,
    tingkat: POLA[dalam].tingkat,
    kode: awal.slice(awal.lastIndexOf('.') + 1),
    kodePenuh: awal,
    nama: rapi(teks.slice(1).join(' ')),
  };
}

/** Sambungan nama di halaman berikutnya: tanpa kode, angkanya mengulang baris sebelumnya. */
function sambungan(node, angka) {
  if (!node) return false;
  const a = node.angka;
  const ulang = [a.pagu, a.lockPagu, a.realisasiLalu, a.realisasiIni, a.sisa];
  return angka.length === 5 && angka.every((n, i) => n === ulang[i]);
}

/**
 * @param {{ lembar: object[][], waktu: string }} xlsx  hasil bacaXlsx
 * @returns {{ judul, laporan, tahunAnggaran, periode, dicetak, simpul: object[], total: object|null }}
 *   simpul urut induk → anak: { baris, tingkat, kode, nama, induk: indeks|-1, anak: indeks[], angka }
 * @throws galat ber-`pesan` bila laporan tidak dikenali sepenuhnya
 */
export function uraiFaDetail({ lembar, waktu }) {
  const awalData = (b) => /^JUMLAH SELURUHNYA/i.test(rapi(teksDi(b)[0]));
  const baris = lembar.find((l) => l.some(awalData));
  if (!baris) {
    throw galat(
      'Ini bukan laporan FA Detail (16 Segmen) dari SAKTI: baris "JUMLAH SELURUHNYA" tidak ditemukan.',
    );
  }
  const iAwal = baris.findIndex(awalData);
  const kepala = bacaKepala(baris.slice(0, iAwal));
  const angkaTotal = angkaDi(baris[iAwal]);

  const simpul = [];
  const jalur = []; // indeks simpul terakhir per kedalaman
  const kunciAda = new Map();
  baris.slice(iAwal + 1).forEach((b) => {
    const teks = teksDi(b).filter((t) => rapi(t));
    const angka = angkaDi(b);
    if (!teks.length && !angka.length) return;
    if (/^\*/.test(rapi(teks[0])) || awalData(b)) return; // catatan kaki halaman
    const kenal = angka.length === KOLOM.length ? kenaliBaris(teks) : null;
    if (!kenal) {
      const akhir = simpul.at(-1);
      if (teks.length && sambungan(akhir, angka)) {
        akhir.nama = rapi(`${akhir.nama} ${teks.join(' ')}`);
        return;
      }
      // Baris tanpa angka = kepala tabel/halaman yang berulang (Uraian, Hal 2 dari, …)
      if (!angka.length && !kenaliBaris(teks)) return;
      throw galat(`Baris ${b.r} tidak dikenali: "${rapi(teks.join(' ')).slice(0, 80)}".`);
    }
    const { dalam, kodePenuh, ...isi } = kenal;
    const induk = dalam === 0 ? -1 : jalur[dalam - 1];
    if (induk === undefined) {
      throw galat(`Baris ${b.r}: ${isi.kode} ${isi.nama} tidak punya tingkat di atasnya.`);
    }
    if (POLA[dalam]?.awalan) {
      const kodeInduk = simpul[induk].kode;
      if (!kodePenuh.startsWith(`${kodeInduk}.`)) {
        throw galat(`Baris ${b.r}: kode ${kodePenuh} tidak berada di bawah ${kodeInduk}.`);
      }
    }
    if (KOLOM_RUPIAH.some((k) => !Number.isInteger(keAngka(angka)[k]))) {
      throw galat(`Baris ${b.r}: ada angka yang bukan rupiah bulat.`);
    }
    const kunci = `${induk}/${isi.kode}`;
    if (kunciAda.has(kunci)) {
      throw galat(`Kode kembar: ${isi.kode} ada di baris ${kunciAda.get(kunci)} dan ${b.r}.`);
    }
    kunciAda.set(kunci, b.r);
    const i = simpul.length;
    simpul.push({
      baris: b.r,
      ...isi,
      nama: isi.nama || isi.kode,
      induk,
      anak: [],
      angka: keAngka(angka),
    });
    if (induk >= 0) simpul[induk].anak.push(i);
    jalur[dalam] = i;
    jalur.length = dalam + 1;
  });
  if (!simpul.some((n) => n.tingkat === 'item')) throw galat('Laporan ini tidak berisi data Item.');
  return {
    ...kepala,
    dicetak: waktu,
    simpul,
    total:
      angkaTotal.length === KOLOM.length
        ? { baris: baris[iAwal].r, angka: keAngka(angkaTotal) }
        : null,
  };
}

/**
 * Periksa hitungan laporan. `salah` = angka yang tidak cocok dengan penjumlahannya; `lewatPagu` =
 * Item dengan sisa minus (catatan, bukan kesalahan); `berkunci` = Item ber-Lock Pagu.
 * @returns {{ salah: { baris, tingkat, kode, nama, kolom, tertulis, seharusnya, uang }[],
 *   lewatPagu: object[], berkunci: object[] }}
 */
export function periksaHitungan({ simpul, total }) {
  const salah = [];
  const cek = (n, kolom, tertulis, seharusnya, uang = true) => {
    const { baris, tingkat, kode, nama } = n;
    salah.push({ baris, tingkat, kode, nama, kolom, tertulis, seharusnya, uang });
  };
  const periksa = (n, anak) => {
    const a = n.angka;
    const sd = a.realisasiLalu + a.realisasiIni;
    if (sd !== a.realisasi) cek(n, `${LABEL_KOLOM.realisasi} (Lalu + Ini)`, a.realisasi, sd);
    const sisa = a.pagu - a.lockPagu - a.realisasi;
    if (sisa !== a.sisa) cek(n, `${LABEL_KOLOM.sisa} (Pagu − Lock − Realisasi)`, a.sisa, sisa);
    if (a.pagu && Math.abs(a.realisasi / a.pagu - a.persen) > 1e-4) {
      cek(n, LABEL_KOLOM.persen, a.persen * 100, (a.realisasi / a.pagu) * 100, false);
    }
    if (!anak.length) return;
    KOLOM_RUPIAH.forEach((k) => {
      const jumlah = anak.reduce((t, x) => t + x.angka[k], 0);
      if (jumlah !== a[k]) cek(n, LABEL_KOLOM[k], a[k], jumlah);
    });
  };
  if (total) {
    periksa(
      { ...total, tingkat: '', kode: '', nama: 'JUMLAH SELURUHNYA' },
      simpul.filter((n) => n.induk === -1),
    );
  }
  simpul.forEach((n) =>
    periksa(
      n,
      n.anak.map((i) => simpul[i]),
    ),
  );
  const item = simpul.filter((n) => n.tingkat === 'item');
  return {
    salah: salah.sort((a, b) => a.baris - b.baris),
    lewatPagu: item.filter((n) => n.angka.sisa < 0),
    berkunci: item.filter((n) => n.angka.lockPagu !== 0),
  };
}

/** Baca berkas unggahan → laporan + hasil pemeriksaan hitungan. */
export async function bacaFaDetail(buffer) {
  const laporan = uraiFaDetail(await bacaXlsx(buffer));
  return { ...laporan, periksa: periksaHitungan(laporan) };
}

/** Isi versi untuk Function simpanVersiMak (urut induk → anak). */
export const nodesUntukSimpan = ({ simpul }) =>
  simpul.map(({ tingkat, kode, nama, induk, angka }) => ({
    tingkat,
    kode,
    nama: nama.slice(0, 300).trim(),
    induk,
    ...(tingkat === 'item'
      ? {
          pagu: angka.pagu,
          lockPagu: angka.lockPagu,
          realisasiLalu: angka.realisasiLalu,
          realisasiIni: angka.realisasiIni,
        }
      : {}),
  }));
