import React, { useMemo } from 'react';
import {
  PDFViewer,
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  Image,
  Font,
  Svg,
  Path,
} from '@react-pdf/renderer';
import { pangkatBergolongan } from '@/utils/dataPegawai';
import { menjorok, nomorButir, uraiTeks } from '@/utils/teksBerformat';
import { JARAK_FOTO, KET_FOTO, tataFoto } from '@/utils/tataFoto';
import { isiPlaceholder } from './isiPlaceholder';
import { lebarKolomTtd, lebarKotakTtd, ukuranMuat } from './lebarTeks';

// Jangan memenggal kata dengan tanda (-) di akhir baris; kata utuh pindah ke baris berikutnya
Font.registerHyphenationCallback((word) => [word]);

// ─── UTILS ──────────────────────────────────────────────────────────────────
// ─── TANDA TANGAN FLEKSIBEL ──────────────────────────────────────────────────
// Nama penanda tangan selalu satu baris: kotak/kolom TTD melebar mengikuti nama terpanjang
// (posisinya bergeser), dan bila ruangnya tetap tidak cukup, hurufnya diperkecil (lebarTeks.js).

/** Nama penanda tangan satu baris; huruf diperkecil bila tidak muat selebar `lebar` (pt). */
const NamaTtd = ({ teks, font, ukuran, lebar, style }) => (
  <Text style={[{ fontFamily: font }, style, { fontSize: ukuranMuat(teks, font, ukuran, lebar) }]}>
    {teks}
  </Text>
);

/**
 * Kotak TTD rata kanan: lebarnya minimal `min` (lebar bawaan template) dan melebar ke kiri
 * sampai `maks` (lebar area isi halaman) bila baris terpanjang (`baris`: [teks, font, ukuran])
 * lebih panjang. `children(lebar)` mengisi kotak.
 */
const KotakTtd = ({ baris, min, maks, style, gayaIsi, children }) => {
  const lebar = lebarKotakTtd(baris, { min, maks });
  return (
    <View style={[{ alignItems: 'flex-end' }, style]} wrap={false}>
      <View style={[{ width: lebar }, gayaIsi]}>{children(lebar)}</View>
    </View>
  );
};

/**
 * Kolom TTD berdampingan: kolom yang namanya panjang melebar memakai sisa ruang baris (`total`
 * = lebar area isi). `kolom[i]` = { min, baris, gaya, isi: (lebar) => isi kolom }.
 */
const KolomTtd = ({ kolom, total, jarak = 12, style }) => {
  const lebar = lebarKolomTtd(kolom, total, jarak);
  return (
    <View style={style} wrap={false}>
      {kolom.map((k, i) => (
        <View key={i} style={[{ width: lebar[i] }, k.gaya]}>
          {k.isi(lebar[i])}
        </View>
      ))}
    </View>
  );
};

/** NIP 18 digit → "00000000 000000 0 000"; selain itu dikembalikan apa adanya. */
const fmtNip = (nip) => {
  const s = String(nip || '').replace(/\s/g, '');
  return /^\d{18}$/.test(s)
    ? `${s.slice(0, 8)} ${s.slice(8, 14)} ${s.slice(14, 15)} ${s.slice(15)}`
    : nip;
};

/**
 * Nomor identitas pelaksana di string pegawai baku & label transaksi: NIP pegawai tanpa awalan, atau
 * bertanda untuk supplier ('NIK. 5101…', 'NPWP. 01.…'). labelId/nomorId/teksId mencetaknya dengan
 * label yang benar.
 */
const RE_ID_LAIN = /^(NIK|NPWP)\.\s*/;
const RE_ID = /^(NIP|NIK|NPWP)\./;
const labelId = (v) => String(v || '').match(RE_ID_LAIN)?.[1] || 'NIP';
const nomorId = (v) => String(v || '').replace(RE_ID_LAIN, '');
const teksId = (v) => `${labelId(v)}. ${nomorId(v)}`;

/** Pisahkan string pegawai baku ("Nama\nNIP. ...\n...") menjadi nama & NIP. */
const namaNip = (str) => {
  const l = String(str || '').split('\n');
  const nip = l[1]?.replace('NIP. ', '').trim();
  return { nama: l[0]?.trim() || '', nip: nip && nip !== '-' ? fmtNip(nip) : '' };
};

// Jabatan penandatangan Surat Perintah menurut kategori pejabat (Kepala/PLT/PLH)
const JABATAN_SP = {
  kepala: { judul: 'KEPALA', ttd: 'Kepala', spd: 'Kepala,' },
  plt: { judul: 'PLT KEPALA', ttd: 'Plt. Kepala', spd: 'Plt. Kepala,' },
  plh: { judul: 'PLH KEPALA', ttd: 'Plh. Kepala', spd: 'Plh. Kepala,' },
};
const jabatanSP = (kategori) => JABATAN_SP[kategori] || JABATAN_SP.kepala;

/**
 * Penerima uang di Nota Dinas, Kwitansi, dan SPBy: pelaksana utama berkas
 * (`pelaksana_utama`, format baku pegawai); tanpa itu pelaksana pertama di detail transaksi.
 */
const penerimaUang = (data) => {
  if (data.pelaksana_utama) {
    const [nama, nip] = data.pelaksana_utama.split('\n');
    return { nama, nip: nip?.replace('NIP. ', '') || '[NIP]' };
  }
  const [nip, nama] = (data.detail_transaksi?.[0]?.pegawai || '').split(' - ');
  return nama ? { nama, nip } : { nama: nip || '[NAMA PENERIMA]', nip: '[NIP]' };
};

const NAMA_BULAN = [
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
/** 'YYYY-MM-DD' → '18 November 2026' (blok tanda tangan surat). */
const tanggalTtd = (iso) => {
  const [y, m, d] = String(iso || '')
    .split('-')
    .map(Number);
  return y && m && d ? `${d} ${NAMA_BULAN[m - 1]} ${y}` : '[Tanggal Surat]';
};

const fmtDateDash = (v) => {
  if (!v) return '...';
  const d = new Date(v);
  return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
};

// ─── STYLES (Menggunakan Yoga Flexbox ala React Native) ────────────────────
const styles = StyleSheet.create({
  page: {
    paddingTop: 56, // ~20mm
    paddingBottom: 56, // ~20mm
    paddingLeft: 70, // ~25mm
    paddingRight: 70, // ~25mm
    fontFamily: 'Times-Roman',
    fontSize: 11,
    lineHeight: 1.5,
  },
  // KOP SURAT
  kopContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  logoBox: { width: 85, alignItems: 'center', justifyContent: 'center' }, // Dikurangi sedikit agar ruang teks lebih luas
  logo: { width: 75, height: 75 },
  kopText: { flex: 1, alignItems: 'center', paddingRight: 0 }, // Hapus padding kanan agar teks bisa membentang penuh
  title1: { fontFamily: 'Helvetica', fontSize: 9.5, textTransform: 'uppercase', lineHeight: 1.25 }, // Kurangi sedikit ukurannya agar muat 1 baris
  title2: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 12.5,
    textTransform: 'uppercase',
    marginTop: 1,
    marginBottom: 1,
    letterSpacing: 0.5,
    lineHeight: 1.25,
  },
  address: { fontFamily: 'Helvetica', fontSize: 8.5, lineHeight: 1.25 },
  kopLink: { color: '#0563C1' },
  line1: { borderBottomWidth: 3, borderBottomColor: '#000', marginBottom: 12 },

  // GLOBAL COMPONENTS
  header: { alignItems: 'center', marginBottom: 16 },
  headerTitle: {
    fontFamily: 'Helvetica-Bold',
    textDecoration: 'underline',
    fontSize: 11.5,
    marginBottom: 2,
  },
  headerNumber: { fontFamily: 'Helvetica-Bold', fontSize: 11.5 },
  row: { flexDirection: 'row', marginBottom: 4 },
  labelCol: { width: 75 },
  colonCol: { width: 10 },
  valueCol: { flex: 1, textAlign: 'justify' },

  // TANDA TANGAN
  ttdContainer: { alignItems: 'flex-end', marginTop: 30 },
  ttdBox: { width: 200 },
  ttdName: { fontFamily: 'Times-Bold' },
  ttdTteRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 8,
  },
  ttdTteLogo: { width: 190, height: 52 },
});

// ─── SUB-COMPONENTS ────────────────────────────────────────────────────────
const KopSurat = () => (
  <View>
    <View style={styles.kopContainer}>
      <View style={styles.logoBox}>
        {/* Mengambil logo dari folder public/logo-imigrasi.png menggunakan absolute URL */}
        <Image src={window.location.origin + '/logo-imigrasi.png'} style={styles.logo} />
      </View>
      <View style={styles.kopText}>
        <Text style={styles.title1}>
          Kementerian Imigrasi dan Pemasyarakatan Republik Indonesia
        </Text>
        <Text style={styles.title1}>Direktorat Jenderal Imigrasi</Text>
        <Text style={styles.title1}>Kantor Wilayah Bali</Text>
        <Text style={styles.title2}>Kantor Imigrasi Kelas II TPI Buleleng</Text>
        <Text style={styles.address}>
          Jl. Raya Singaraja Seririt, Pemaron, Buleleng, Bali. Telepon ( 0362 ) 32174
        </Text>
        <Text style={styles.address}>
          Laman: <Text style={styles.kopLink}>www.singaraja.imigrasi.go.id</Text> Email:{' '}
          <Text style={styles.kopLink}>kanim_singaraja@imigrasi.go.id</Text>
        </Text>
      </View>
    </View>
    <View style={styles.line1} />
  </View>
);

/** Kotak TTD Surat Perintah: ≥200 pt, melebar mengikuti nama pejabat (area isi 455 pt). */
const ttdSuratPerintah = (data) => {
  const nama = data['pejabat_ttd']?.split('\n')[0] || '[Nama Pejabat]';
  const tempatTanggal = `${data['tempat_terbit'] || 'Singaraja'} ${tanggalTtd(
    data['tanggal_dibuat_sp'] || data['tanggal_sp'],
  )}`;
  const lebar = lebarKotakTtd(
    [
      [tempatTanggal, 'Times-Roman', 11],
      [jabatanSP(data['kategori_pejabat']).ttd, 'Times-Bold', 11],
      [nama, 'Times-Bold', 11],
    ],
    { min: 200, maks: 455 },
  );
  return { nama, lebar, ukuran: ukuranMuat(nama, 'Times-Bold', 11, lebar) };
};

/** Blok tanda tangan Surat Perintah & lampirannya; `bertanggal` = dengan baris tempat & tanggal. */
const TtdSuratPerintah = ({ data, bertanggal = false }) => {
  const ttd = ttdSuratPerintah(data);
  return (
    <View style={styles.ttdContainer} wrap={false}>
      <View style={[styles.ttdBox, { width: ttd.lebar }]}>
        {/* "Singaraja 18 November 2026" lalu "Kepala" (Plt./Plh. Kepala menurut kategori) */}
        {bertanggal && (
          <Text>
            {data['tempat_terbit'] || 'Singaraja'}{' '}
            {tanggalTtd(data['tanggal_dibuat_sp'] || data['tanggal_sp'])}
          </Text>
        )}
        <Text style={{ fontFamily: 'Times-Bold', marginTop: 4 }}>
          {jabatanSP(data['kategori_pejabat']).ttd}
        </Text>
      </View>
      {/* Kode ${ttd_pengirim} (rata kiri, sebaris dengan logo) diganti Srikandi dengan tanda tangan elektronik */}
      <View style={styles.ttdTteRow}>
        <Text>{'${ttd_pengirim}'}</Text>
        <View style={[styles.ttdBox, { width: ttd.lebar }]}>
          <Image
            src={window.location.origin + '/logo-tte-kemenimipas.jpg'}
            style={styles.ttdTteLogo}
          />
        </View>
      </View>
      <View style={[styles.ttdBox, { width: ttd.lebar }]}>
        <Text style={[styles.ttdName, { fontSize: ttd.ukuran }]}>{ttd.nama}</Text>
      </View>
    </View>
  );
};

// Lebih dari ini, nama pegawai dipindah ke halaman Lampiran
const MAKS_KEPADA_SP = 2;
const kepadaTerlampir = (data) => (data['pegawai_list']?.length || 0) > MAKS_KEPADA_SP;

// Poin 2–4 "Untuk" yang selalu sama
const UNTUK_BAKU_SP = [
  'Melaksanakan tugas ini dengan penuh tanggung jawab;',
  'Segera melaporkan hasil pelaksanaan tugas kepada Kepala Kantor Imigrasi Kelas II TPI Buleleng;',
  'Surat perintah ini berlaku sejak tanggal dikeluarkan.',
];
const POIN_IKUT_TTD = 2; // poin terakhir yang selalu sehalaman dengan tanda tangan

const PoinUntuk = ({ no, teks }) => (
  <View style={{ flexDirection: 'row', marginBottom: 3 }} wrap={false}>
    <Text style={styles.labelCol}>{no === 1 ? 'Untuk' : ''}</Text>
    <Text style={styles.colonCol}>{no === 1 ? ':' : ''}</Text>
    <Text style={{ width: 15 }}>{no}.</Text>
    <Text style={styles.valueCol}>{teks}</Text>
  </View>
);

// Nomor dan tanda tangan diisi Srikandi saat TTE, jadi template memakai kode isian Srikandi
const SuratPerintah = ({ data }) => {
  const untuk = [data['kegiatan_poin_1'] || 'Melaksanakan tugas...', ...UNTUK_BAKU_SP];
  return (
    <View>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>SURAT PERINTAH</Text>
        <Text>NOMOR : {'${nomor_naskah}'}</Text>
        <Text style={{ fontFamily: 'Times-Bold', marginTop: 8 }}>
          {jabatanSP(data['kategori_pejabat']).judul} KANTOR IMIGRASI KELAS II TPI BULELENG
        </Text>
      </View>

      <View style={{ marginBottom: 10 }}>
        <View style={styles.row}>
          <Text style={styles.labelCol}>Menimbang</Text>
          <Text style={styles.colonCol}>:</Text>
          <Text style={styles.valueCol}>{data['menimbang']}</Text>
        </View>
        <View style={[styles.row, { marginBottom: 10 }]} wrap={false}>
          <Text style={styles.labelCol}>Dasar</Text>
          <Text style={styles.colonCol}>:</Text>
          <View style={styles.valueCol}>
            {Array.isArray(data['dasar']) ? (
              data['dasar'].map((poin, idx) => (
                <View key={idx} style={{ flexDirection: 'row', marginBottom: 2 }}>
                  <Text style={{ width: 15 }}>{idx + 1}.</Text>
                  <Text style={{ flex: 1, textAlign: 'justify' }}>{poin || '...'}</Text>
                </View>
              ))
            ) : (
              <Text style={{ textAlign: 'justify' }}>{data['dasar']}</Text>
            )}
          </View>
        </View>
      </View>

      <Text
        style={{ fontFamily: 'Times-Bold', textAlign: 'center', marginTop: 5, marginBottom: 10 }}
      >
        MENUGASKAN :
      </Text>

      <View style={styles.row}>
        <Text style={styles.labelCol}>Kepada</Text>
        <Text style={styles.colonCol}>:</Text>
        <View style={styles.valueCol}>
          {kepadaTerlampir(data) ? (
            <Text style={{ fontFamily: 'Times-Italic' }}>
              (Pegawai sebagaimana tersebut dalam daftar terlampir)
            </Text>
          ) : data['pegawai_list']?.length > 0 ? (
            data['pegawai_list'].map((p, i) => {
              const l = p.split('\n');
              return (
                <View key={i} style={{ flexDirection: 'row', marginBottom: 10 }} wrap={false}>
                  <Text style={{ width: 15 }}>{i + 1}</Text>
                  <View style={{ flex: 1 }}>
                    <View style={styles.row}>
                      <Text style={{ width: 50 }}>Nama</Text>
                      <Text style={styles.colonCol}>:</Text>
                      <Text style={{ fontFamily: 'Times-Bold' }}>{l[0]}</Text>
                    </View>
                    <View style={styles.row}>
                      <Text style={{ width: 50 }}>{labelId(l[1]?.replace('NIP. ', ''))}</Text>
                      <Text style={styles.colonCol}>:</Text>
                      <Text>{nomorId(l[1]?.replace('NIP. ', '')) || '-'}</Text>
                    </View>
                    <View style={styles.row}>
                      <Text style={{ width: 50 }}>Pangkat</Text>
                      <Text style={styles.colonCol}>:</Text>
                      <Text>{pangkatBergolongan(l[2]?.replace('Pangkat: ', '')) || '-'}</Text>
                    </View>
                    <View style={styles.row}>
                      <Text style={{ width: 50 }}>Jabatan</Text>
                      <Text style={styles.colonCol}>:</Text>
                      <Text>{l[3]?.replace('Jabatan: ', '') || '-'}</Text>
                    </View>
                  </View>
                </View>
              );
            })
          ) : (
            <Text style={{ fontStyle: 'italic', color: 'gray' }}>Belum ada pegawai dipilih...</Text>
          )}
        </View>
      </View>

      <View style={{ marginTop: 5 }}>
        {untuk.slice(0, -POIN_IKUT_TTD).map((teks, n) => (
          <PoinUntuk key={n} no={n + 1} teks={teks} />
        ))}
      </View>
      {/* Poin terakhir sehalaman dengan tanda tangan, supaya halaman 2 tidak hanya berisi TTD */}
      <View wrap={false}>
        {untuk.slice(-POIN_IKUT_TTD).map((teks, n) => (
          <PoinUntuk key={n} no={untuk.length - POIN_IKUT_TTD + n + 1} teks={teks} />
        ))}
        <TtdSuratPerintah data={data} bertanggal />
      </View>
    </View>
  );
};

/**
 * Lampiran Surat Perintah: daftar semua pegawai yang ditugaskan, bertanda tangan sendiri. Orang
 * terakhir selalu sehalaman dengan tanda tangan.
 */
const LampiranSuratPerintah = ({ data }) => {
  const daftar = data['pegawai_list'].map((p, i) => {
    const [nama, nip, pangkat, jabatan] = p.split('\n');
    const isi = (baris, awalan) => baris?.replace(awalan, '') || '-';
    return (
      <View key={i} style={{ flexDirection: 'row', marginBottom: 12 }} wrap={false}>
        <Text style={{ width: 28 }}>{i + 1}.</Text>
        <View style={{ flex: 1 }}>
          {[
            ['Nama', nama.toUpperCase()],
            [labelId(isi(nip, 'NIP. ')), nomorId(isi(nip, 'NIP. '))],
            ['Pangkat / Gol Ruang', pangkatBergolongan(isi(pangkat, 'Pangkat: '))],
            ['Jabatan', isi(jabatan, 'Jabatan: ')],
          ].map(([label, nilai]) => (
            <View key={label} style={{ flexDirection: 'row', marginBottom: 1 }}>
              <Text style={{ width: 120 }}>{label}</Text>
              <Text style={{ width: 14 }}>:</Text>
              <Text
                style={{ flex: 1, fontFamily: label === 'Nama' ? 'Times-Bold' : 'Times-Roman' }}
              >
                {nilai}
              </Text>
            </View>
          ))}
        </View>
      </View>
    );
  });
  return (
    <Page size="A4" style={styles.page}>
      <View style={{ marginLeft: 150, marginBottom: 22 }}>
        <Text>LAMPIRAN</Text>
        <Text>
          Surat Perintah {jabatanSP(data['kategori_pejabat']).ttd} Kantor Imigrasi Kelas II TPI
          Buleleng
        </Text>
        {[
          ['Nomor', '${nomor_naskah}'],
          ['Tanggal', tanggalTtd(data['tanggal_dibuat_sp'] || data['tanggal_sp'])],
        ].map(([label, nilai]) => (
          <View key={label} style={{ flexDirection: 'row' }}>
            <Text style={{ width: 50 }}>{label}</Text>
            <Text>: {nilai}</Text>
          </View>
        ))}
      </View>
      <Text style={{ fontFamily: 'Times-Bold', textAlign: 'center', marginBottom: 16 }}>
        DAFTAR PEGAWAI YANG DITUGASKAN
      </Text>
      {daftar.slice(0, -1)}
      <View wrap={false}>
        {daftar.at(-1)}
        <TtdSuratPerintah data={data} />
      </View>
    </Page>
  );
};

// ─── SPD: lembar depan (Lampiran 1) + lembar belakang (Lampiran 2), masing-masing 1 halaman ──
const spdStyles = StyleSheet.create({
  page: {
    paddingTop: 28,
    paddingBottom: 28,
    paddingLeft: 45,
    paddingRight: 45,
    fontFamily: 'Helvetica',
    fontSize: 9.5,
    lineHeight: 1.3,
  },
  kop: { alignItems: 'center', fontFamily: 'Helvetica', fontSize: 10, lineHeight: 1.25 },
  kopLine: { borderBottomWidth: 1.2, borderBottomColor: '#000', marginTop: 5, marginBottom: 10 },
  kanan: { marginLeft: '62%' },
  judul: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 11,
    textDecoration: 'underline',
    textAlign: 'center',
    marginTop: 12,
    marginBottom: 10,
  },
  table: { borderTopWidth: 1, borderLeftWidth: 1, borderColor: '#000' },
  tr: { flexDirection: 'row' },
  td: {
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#000',
    paddingVertical: 5,
    paddingHorizontal: 6,
  },
  tdNum: { width: 26, textAlign: 'center' },
  tdLabel: { width: '42%' },
  tdVal: { flex: 1 },
  bold: { fontFamily: 'Helvetica-Bold' },
  ttdWadah: { marginTop: 8 },

  // Lampiran 2
  page2: {
    paddingTop: 28,
    paddingBottom: 28,
    paddingLeft: 45,
    paddingRight: 45,
    fontFamily: 'Times-Roman',
    fontSize: 10,
    lineHeight: 1.25,
  },
  garudaRow: { position: 'relative', marginBottom: 8 },
  garuda: { width: 52, height: 56, alignSelf: 'center' },
  // Teks lampiran PMK rata kanan, sejajar dengan lambang Garuda
  lampiranPmk: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 200,
    fontSize: 6.5,
    lineHeight: 1.2,
    textAlign: 'right',
  },
  cell: {
    width: '50%',
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#000',
    padding: 6,
  },
  cellFull: { flex: 1, borderRightWidth: 1, borderBottomWidth: 1, borderColor: '#000', padding: 6 },
  kv: { flexDirection: 'row' },
  kvLabel: { width: 70 },
  romawi: { width: 22 },
  tebal: { fontFamily: 'Times-Bold' },
});

const KopSPD = () => (
  <View>
    <View style={spdStyles.kop}>
      <Text>KEMENTERIAN IMIGRASI DAN PEMASYARAKATAN RI</Text>
      <Text>KANTOR WILAYAH DIREKTORAT JENDERAL IMIGRASI BALI</Text>
      <Text style={spdStyles.bold}>KANTOR IMIGRASI KELAS II TPI BULELENG</Text>
      <Text>JL. SERIRIT - SINGARAJA, PEMARON</Text>
      <Text>TELP. ( 0362 ) 32174 FAX. ( 0362 ) 31175</Text>
    </View>
    <View style={spdStyles.kopLine} />
  </View>
);

const lamaPerjalanan = (berangkat, kembali) => {
  if (!berangkat || !kembali) return '...';
  const selisih = new Date(kembali).getTime() - new Date(berangkat).getTime();
  return Math.max(0, Math.ceil(selisih / (1000 * 60 * 60 * 24))) + 1;
};

const SuratPerjalananDinas = ({ data }) => {
  const ppk = namaNip(data['ppk']);
  const pegawai = String(data['pegawai'] || '').split('\n');
  const rows = [
    [
      1,
      'Pejabat Pembuat Komitmen',
      <Text>
        Kantor Imigrasi Kelas II TPI Buleleng{'\n'}
        <Text style={spdStyles.bold}>{ppk.nama ? ppk.nama.toUpperCase() : '[NAMA PPK]'}</Text>
      </Text>,
    ],
    [
      2,
      'Nama/ NIP pegawai yang melaksanakan tugas',
      <Text>
        <Text style={spdStyles.bold}>{pegawai[0]?.toUpperCase() || '[NAMA PEGAWAI]'}</Text>
        {'\n'}
        {pegawai[1]?.replace('NIP. ', '') || '[NIP]'}
      </Text>,
    ],
    [
      3,
      <View>
        <Text>a. Pangkat dan Golongan</Text>
        <Text>b. Jabatan/Instansi</Text>
        <Text>c. Tingkat Biaya Perjalanan Dinas</Text>
      </View>,
      <View>
        <Text>a. {pegawai[2]?.replace('Pangkat: ', '') || '[Pangkat]'}</Text>
        <Text>b. {pegawai[3]?.replace('Jabatan: ', '') || '[Jabatan]'}</Text>
        <Text>c. {data['tingkat_biaya'] || 'Tingkat C'}</Text>
      </View>,
    ],
    [
      4,
      'Maksud Perjalanan Dinas',
      <Text style={{ textAlign: 'justify' }}>{data['maksud'] || '[Maksud perjalanan]'}</Text>,
    ],
    [
      5,
      'Alat Angkut Yang Digunakan',
      <Text>{data['alat_angkut'] ? data['alat_angkut'].toLowerCase() : 'kendaraan'}</Text>,
    ],
    [
      6,
      <View>
        <Text>a. Berangkat Dari</Text>
        <Text>b. Tempat Tujuan</Text>
      </View>,
      <View>
        <Text>a. {data['berangkat_dari'] || 'Singaraja'}</Text>
        <Text>b. {data['tempat_tujuan'] || '[Tujuan]'}</Text>
      </View>,
    ],
    [
      7,
      <View>
        <Text>a. Lama Perjalanan Dinas</Text>
        <Text>b. Tanggal Berangkat</Text>
        <Text>c. Tanggal Harus Kembali / Tiba Ditempat Baru</Text>
      </View>,
      <View>
        <Text>a. {lamaPerjalanan(data['tanggal_berangkat'], data['tanggal_kembali'])}</Text>
        <Text>b. {data['tanggal_berangkat'] ? fmtDateDash(data['tanggal_berangkat']) : '...'}</Text>
        <Text>c. {data['tanggal_kembali'] ? fmtDateDash(data['tanggal_kembali']) : '...'}</Text>
      </View>,
    ],
    [
      8,
      <View>
        <Text>Pengikut : Nama</Text>
        <Text>1.</Text>
        <Text>2.</Text>
        <Text>3.</Text>
      </View>,
      <View style={{ flexDirection: 'row' }}>
        <Text style={{ width: '50%' }}>Tanggal lahir</Text>
        <Text>Keterangan</Text>
      </View>,
    ],
    [
      9,
      <View>
        <Text>Pembebanan Anggaran</Text>
        <Text>a. Instansi</Text>
        <Text>b. Akun</Text>
      </View>,
      <View>
        <Text> </Text>
        <Text>a. Kantor Imigrasi Kelas II TPI Buleleng</Text>
        <Text>b. {data['akun'] || '[Kode MAK]'}</Text>
      </View>,
    ],
    [10, 'Keterangan lain-lain', <Text></Text>],
  ];

  return (
    <>
      <Page size="A4" style={spdStyles.page}>
        <KopSPD />
        <View style={spdStyles.kanan}>
          <Text>Lembar ke I:</Text>
          <Text>Kode No. :</Text>
          <Text>Nomor : {data['nomor_spd'] || ''}</Text>
        </View>

        <Text style={spdStyles.judul}>SURAT PERJALANAN DINAS (SPD)</Text>

        <View style={spdStyles.table}>
          {rows.map(([no, label, val]) => (
            <View key={no} style={spdStyles.tr} wrap={false}>
              <View style={[spdStyles.td, spdStyles.tdNum]}>
                <Text>{no}</Text>
              </View>
              <View style={[spdStyles.td, spdStyles.tdLabel]}>
                {typeof label === 'string' ? <Text>{label}</Text> : label}
              </View>
              <View style={[spdStyles.td, spdStyles.tdVal]}>{val}</View>
            </View>
          ))}
        </View>

        {/* Rata kanan (bawaan 38% lebar isi), melebar ke kiri bila nama PPK panjang */}
        <KotakTtd
          style={spdStyles.ttdWadah}
          min={192}
          maks={505}
          baris={[
            [`Dikeluarkan di : ${data['tempat_dikeluarkan'] || 'Singaraja'}`, 'Helvetica', 9.5],
            [ppk.nama ? ppk.nama.toUpperCase() : '[NAMA PPK]', 'Helvetica', 9.5],
            [`NIP. ${ppk.nip || '[NIP PPK]'}`, 'Helvetica', 9.5],
          ]}
        >
          {(lebar) => (
            <>
              <Text>Dikeluarkan di : {data['tempat_dikeluarkan'] || 'Singaraja'}</Text>
              <Text>
                Tanggal :{' '}
                {data['tanggal_dikeluarkan'] ? fmtDateDash(data['tanggal_dikeluarkan']) : '...'}
              </Text>
              <Text>Pejabat Pembuat Komitmen</Text>
              <View style={{ height: 36 }} />
              <NamaTtd
                teks={ppk.nama ? ppk.nama.toUpperCase() : '[NAMA PPK]'}
                font="Helvetica"
                ukuran={9.5}
                lebar={lebar}
              />
              <Text>NIP. {ppk.nip || '[NIP PPK]'}</Text>
            </>
          )}
        </KotakTtd>
      </Page>
      <LembarBelakangSPD data={data} />
    </>
  );
};

const Romawi = ({ no, children }) => (
  <View style={{ flexDirection: 'row' }}>
    <Text style={spdStyles.romawi}>{no}</Text>
    <View style={{ flex: 1 }}>{children}</View>
  </View>
);

const Kv = ({ label, value }) => (
  <View style={spdStyles.kv}>
    <Text style={spdStyles.kvLabel}>{label}</Text>
    <Text>: {value}</Text>
  </View>
);

const TtdKosong = () => (
  <View>
    <Text>Kepala,</Text>
    <View style={{ height: 26 }} />
    <Text>................................</Text>
  </View>
);

const TtdPpk = ({ ppk }) => (
  <View>
    <Text>Pejabat Pembuat Komitmen</Text>
    <View style={{ height: 32 }} />
    <NamaTtd teks={ppk.nama || '[Nama PPK]'} font="Times-Bold" ukuran={10} lebar={215} />
    <Text>NIP. {ppk.nip || '[NIP PPK]'}</Text>
  </View>
);

// Lembar belakang SPD: tanpa kop, hanya lambang Garuda
const LembarBelakangSPD = ({ data }) => {
  const kepala = namaNip(data['pejabat_ttd']);
  const ppk = namaNip(data['ppk']);
  const asal = data['berangkat_dari'] || 'Singaraja';
  const tgl = (v) => (v ? fmtDateDash(v) : '');

  return (
    <Page size="A4" style={spdStyles.page2}>
      <View style={spdStyles.garudaRow}>
        <Image src={window.location.origin + '/logo-garuda.png'} style={spdStyles.garuda} />
        <Text style={spdStyles.lampiranPmk}>
          LAMPIRAN{'\n'}
          PERATURAN MENTERI KEUANGAN REPUBLIK INDONESIA{'\n'}
          NOMOR 113/PMK.05/2012 TENTANG PERJALANAN DINAS{'\n'}
          JABATAN DALAM NEGERI BAGI PEJABAT NEGARA,{'\n'}
          PEGAWAI NEGERI, DAN PEGAWAI TIDAK TETAP
        </Text>
      </View>
      <View style={spdStyles.table}>
        <View style={spdStyles.tr} wrap={false}>
          <View style={spdStyles.cell} />
          <View style={spdStyles.cell}>
            <Romawi no="I.">
              <Kv label="Berangkat dari" value={asal} />
              <Kv label="Ke" value="" />
              <Kv label="Pada Tanggal" value={tgl(data['tanggal_berangkat'])} />
              <Text>{jabatanSP(data['kategori_pejabat']).spd}</Text>
              <View style={{ height: 32 }} />
              <NamaTtd
                teks={kepala.nama || '[Nama Pejabat]'}
                font="Times-Bold"
                ukuran={10}
                lebar={215}
              />
              <Text>NIP. {kepala.nip || '[NIP]'}</Text>
            </Romawi>
          </View>
        </View>

        {['II.', 'III.', 'IV.'].map((no) => (
          <View key={no} style={spdStyles.tr} wrap={false}>
            <View style={spdStyles.cell}>
              <Romawi no={no}>
                <Kv label="Tiba di" value="" />
                <Text> </Text>
                <Kv label="Pada Tanggal" value="" />
                <TtdKosong />
              </Romawi>
            </View>
            <View style={spdStyles.cell}>
              <Romawi no={no}>
                <Kv label="Berangkat dari" value="" />
                <Kv label="ke" value="" />
                <Kv label="Pada Tanggal" value="" />
                <TtdKosong />
              </Romawi>
            </View>
          </View>
        ))}

        <View style={spdStyles.tr} wrap={false}>
          <View style={[spdStyles.cell, { justifyContent: 'space-between' }]}>
            <Romawi no="V.">
              <Kv label="Tiba di" value={asal} />
              <Kv label="Pada Tanggal" value={tgl(data['tanggal_kembali'])} />
            </Romawi>
            <View style={{ paddingLeft: 22, marginTop: 10 }}>
              <TtdPpk ppk={ppk} />
            </View>
          </View>
          <View style={[spdStyles.cell, { justifyContent: 'space-between' }]}>
            <Text style={{ textAlign: 'justify' }}>
              Telah diperiksa dengan keterangan bahwa perjalanan tersebut atas perintahnya dan
              semata-mata untuk kepentingan jabatan dalam waktu yang sesingkat-singkatnya.
            </Text>
            <TtdPpk ppk={ppk} />
          </View>
        </View>

        <View style={spdStyles.tr} wrap={false}>
          <View style={[spdStyles.cellFull, { minHeight: 24 }]}>
            <Text>VI. Catatan lain-lain :</Text>
          </View>
        </View>

        <View style={spdStyles.tr} wrap={false}>
          <View style={spdStyles.cellFull}>
            <Text style={spdStyles.tebal}>Perhatian :</Text>
            <Text style={{ textAlign: 'justify' }}>
              PPK yang menerbitkan SPD, pegawai yang melakukan perjalanan dinas, para pejabat yang
              mengesahkan tanggal berangkat / tiba, serta bendaharawan bertanggung jawab berdasarkan
              peraturan-peraturan Keuangan Negara apabila Negara menderita rugi akibat kesalahan,
              kelalaian dan kealpaan.
            </Text>
          </View>
        </View>
      </View>
    </Page>
  );
};

// ─── DOKUMEN UTAMA ────────────────────────────────────────────────────────
const terbilang = (angka) => {
  const bilangan = [
    '',
    'satu',
    'dua',
    'tiga',
    'empat',
    'lima',
    'enam',
    'tujuh',
    'delapan',
    'sembilan',
    'sepuluh',
    'sebelas',
  ];
  let terbilangString = '';
  const num = Math.abs(angka);
  if (num < 12) {
    terbilangString = ' ' + bilangan[num];
  } else if (num < 20) {
    terbilangString = terbilang(num - 10) + ' belas';
  } else if (num < 100) {
    terbilangString = terbilang(Math.floor(num / 10)) + ' puluh' + terbilang(num % 10);
  } else if (num < 200) {
    terbilangString = ' seratus' + terbilang(num - 100);
  } else if (num < 1000) {
    terbilangString = terbilang(Math.floor(num / 100)) + ' ratus' + terbilang(num % 100);
  } else if (num < 2000) {
    terbilangString = ' seribu' + terbilang(num - 1000);
  } else if (num < 1000000) {
    terbilangString = terbilang(Math.floor(num / 1000)) + ' ribu' + terbilang(num % 1000);
  } else if (num < 1000000000) {
    terbilangString = terbilang(Math.floor(num / 1000000)) + ' juta' + terbilang(num % 1000000);
  } else if (num < 1000000000000) {
    terbilangString =
      terbilang(Math.floor(num / 1000000000)) + ' miliar' + terbilang(num % 1000000000);
  } else if (num < 1000000000000000) {
    terbilangString =
      terbilang(Math.floor(num / 1000000000000)) + ' triliun' + terbilang(num % 1000000000000);
  }
  return terbilangString;
};

const RincianSPBy = ({ data }) => {
  // Kelompokkan detail_transaksi berdasarkan pegawai
  const grouped = {};
  if (Array.isArray(data.detail_transaksi)) {
    data.detail_transaksi.forEach((row) => {
      const pName = row.pegawai || '[NAMA PEGAWAI]';
      if (data._filterPegawai && pName !== data._filterPegawai) return;

      if (!grouped[pName]) grouped[pName] = [];
      grouped[pName].push(row);
    });
  }

  const pages = Object.entries(grouped);
  if (pages.length === 0) {
    pages.push([data._filterPegawai || '[NAMA PEGAWAI]', []]);
  }

  const namaPpk = data.pejabat_ppk?.split('\n')[0] || '[NAMA PPK]';
  const nipPpk = data.pejabat_ppk?.split('\n')[1]?.replace('NIP. ', '') || '[NIP PPK]';
  const tglSpd = data.tanggal_mulai
    ? new Date(data.tanggal_mulai).toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      })
    : '[TANGGAL SPD]';
  const noSpd = data.nomor_sp || data.nomor_sp_ref || '[NOMOR SP]';
  const tglPembuatan = data.tanggal_spby ? fmtDateDash(data.tanggal_spby) : '[TANGGAL]';

  return (
    <>
      {pages.map(([pegawaiStr, rows], idx) => {
        // Parse pegawai string
        const pParts = pegawaiStr.split(' - ');
        let pNip = '';
        let pName = pegawaiStr;
        if (pParts.length > 1) {
          pNip = pParts[0];
          pName = pParts[1];
        }

        let pJabatan = '[JABATAN]';
        if (Array.isArray(data.pegawai_list)) {
          const match = data.pegawai_list.find((p) => p.includes(pName));
          if (match) {
            const mParts = match.split('\n');
            const jabLine = mParts.find((m) => m.startsWith('Jabatan:'));
            if (jabLine) pJabatan = jabLine.replace('Jabatan:', '').trim();
          }
        }

        let total = 0;
        rows.forEach((r) => {
          total += parseInt(r.jumlah?.toString().replace(/[^0-9]/g, ''), 10) || 0;
        });

        return (
          <Page
            key={idx}
            size="A4"
            style={{
              fontSize: 11,
              fontFamily: 'Times-Roman',
              lineHeight: 1.3,
              paddingTop: 40,
              paddingLeft: 60,
              paddingRight: 40,
              paddingBottom: 40,
            }}
          >
            {/* Header */}
            <View style={{ alignItems: 'center', marginBottom: 20 }}>
              <Text style={{ fontFamily: 'Times-Bold', fontSize: 11 }}>
                KEMENTERIAN IMIGRASI DAN PEMASYARAKATAN RI
              </Text>
              <Text style={{ fontFamily: 'Times-Bold', fontSize: 11 }}>
                KANTOR WILAYAH DIREKTORAT JENDERAL IMIGRASI BALI
              </Text>
              <Text style={{ fontFamily: 'Times-Bold', fontSize: 11 }}>
                KANTOR IMIGRASI KELAS II TPI BULELENG
              </Text>
              <Text style={{ fontFamily: 'Times-Bold', fontSize: 11 }}>
                Jl. Seririt - Singaraja, Pemaron
              </Text>
              <Text style={{ fontFamily: 'Times-Bold', fontSize: 11 }}>
                Telp. (0362) 32174 Fax. (0362) 31175
              </Text>
              <View style={{ borderBottom: '2px solid black', width: '100%', marginTop: 5 }} />
            </View>

            {/* Body */}
            <Text style={{ fontFamily: 'Times-Bold', fontSize: 11, marginBottom: 8 }}>
              Yang bertanda tangan di bawah ini:
            </Text>
            <View style={{ flexDirection: 'row', marginBottom: 2 }}>
              <View style={{ width: 100 }}>
                <Text>Nama</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text>: {pName}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', marginBottom: 2 }}>
              <View style={{ width: 100 }}>
                <Text>{labelId(pNip)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text>: {nomorId(pNip)}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', marginBottom: 12 }}>
              <View style={{ width: 100 }}>
                <Text>Jabatan</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text>: {pJabatan}</Text>
              </View>
            </View>

            <Text style={{ marginBottom: 6, textAlign: 'justify' }}>
              Berdasarkan Surat Perjalanan Dinas tanggal {tglSpd} nomor {noSpd}, dengan ini
              menyatakan dengan sesungguhnya bahwa:
            </Text>

            <View style={{ paddingLeft: 15, marginBottom: 12 }}>
              <View style={{ flexDirection: 'row', marginBottom: 3 }}>
                <Text style={{ width: 15 }}>1.</Text>
                <Text style={{ flex: 1, textAlign: 'justify' }}>
                  Biaya transportasi pegawai dan/atau biaya penginapan di bawah ini yang tidak dapat
                  diperoleh bukti-bukti pengeluaran meliputi:
                </Text>
              </View>
              <View style={{ flexDirection: 'row' }}>
                <Text style={{ width: 15 }}>2.</Text>
                <Text style={{ flex: 1, textAlign: 'justify' }}>
                  Jumlah uang tersebut pada kolom di bawah benar-benar untuk pelaksanaan perjalanan
                  dinas dimaksud dan apabila dikemudian hari terdapat kelebihan atas pembayaran kami
                  bersedia menyetorkan kelebihan tersebut ke Kas Negara.
                </Text>
              </View>
            </View>

            <Text style={{ marginBottom: 6 }}>Perincian Biaya:</Text>

            {/* Tabel */}
            <View style={{ border: '1px solid black' }}>
              <View style={{ flexDirection: 'row', borderBottom: '1px solid black' }}>
                <View
                  style={{
                    width: '10%',
                    borderRight: '1px solid black',
                    padding: 5,
                    textAlign: 'center',
                  }}
                >
                  <Text style={{ fontFamily: 'Times-Bold' }}>No</Text>
                </View>
                <View
                  style={{
                    width: '60%',
                    borderRight: '1px solid black',
                    padding: 5,
                    textAlign: 'center',
                  }}
                >
                  <Text style={{ fontFamily: 'Times-Bold' }}>Keterangan</Text>
                </View>
                <View style={{ width: '30%', padding: 5, textAlign: 'center' }}>
                  <Text style={{ fontFamily: 'Times-Bold' }}>Jumlah (Rp)</Text>
                </View>
              </View>

              {rows.map((r, i) => (
                <View key={i} style={{ flexDirection: 'row', borderBottom: '1px solid black' }}>
                  <View
                    style={{
                      width: '10%',
                      borderRight: '1px solid black',
                      padding: 5,
                      textAlign: 'center',
                    }}
                  >
                    <Text>{i + 1}</Text>
                  </View>
                  <View style={{ width: '60%', borderRight: '1px solid black', padding: 5 }}>
                    <Text>{r.detail}</Text>
                  </View>
                  <View style={{ width: '30%', padding: 5, textAlign: 'right' }}>
                    <Text>
                      {new Intl.NumberFormat('id-ID').format(
                        parseInt(r.jumlah?.toString().replace(/[^0-9]/g, ''), 10) || 0,
                      )}
                    </Text>
                  </View>
                </View>
              ))}

              <View style={{ flexDirection: 'row' }}>
                <View
                  style={{
                    width: '70%',
                    borderRight: '1px solid black',
                    padding: 5,
                    textAlign: 'center',
                  }}
                >
                  <Text style={{ fontFamily: 'Times-Bold' }}>Jumlah</Text>
                </View>
                <View style={{ width: '30%', padding: 5, textAlign: 'right' }}>
                  <Text style={{ fontFamily: 'Times-Bold' }}>
                    {new Intl.NumberFormat('id-ID').format(total)}
                  </Text>
                </View>
              </View>
            </View>

            {/* TTD: kolom melebar mengikuti nama (area isi 495 pt) */}
            <KolomTtd
              style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 28 }}
              total={495}
              kolom={[
                {
                  min: 240,
                  kecil: 150,
                  gaya: { textAlign: 'center' },
                  baris: [[namaPpk.toUpperCase(), 'Times-Bold', 11]],
                  isi: (lebar) => (
                    <>
                      <Text style={{ marginBottom: 3 }}>Mengetahui / Menyetujui</Text>
                      <Text style={{ marginBottom: 50 }}>Pejabat Pembuat Komitmen</Text>
                      <NamaTtd
                        teks={namaPpk.toUpperCase()}
                        font="Times-Bold"
                        ukuran={11}
                        lebar={lebar}
                      />
                      <Text>NIP. {nipPpk}</Text>
                    </>
                  ),
                },
                {
                  min: 240,
                  kecil: 150,
                  gaya: { textAlign: 'center' },
                  baris: [[pName.toUpperCase(), 'Times-Bold', 11]],
                  isi: (lebar) => (
                    <>
                      <Text style={{ marginBottom: 3 }}>Singaraja, {tglPembuatan}</Text>
                      <Text style={{ marginBottom: 50 }}>Yang Membuat Pernyataan</Text>
                      <NamaTtd
                        teks={pName.toUpperCase()}
                        font="Times-Bold"
                        ukuran={11}
                        lebar={lebar}
                      />
                      <Text>{teksId(pNip)}</Text>
                    </>
                  ),
                },
              ]}
            />
          </Page>
        );
      })}
    </>
  );
};

const Kwitansi = ({ data }) => {
  // Hitung total KESELURUHAN dari semua detail_transaksi
  let totalJumlah = 0;
  if (Array.isArray(data.detail_transaksi)) {
    totalJumlah = data.detail_transaksi.reduce((sum, row) => {
      const val = parseInt(row.jumlah?.toString().replace(/[^0-9]/g, ''), 10) || 0;
      return sum + val;
    }, 0);
  }

  const formatRupiah = (angka) => {
    return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0 })
      .format(angka || 0)
      .replace(/,/g, '.');
  };

  // Satu penerima sebagai perwakilan seluruh pelaksana
  const { nama: namaPenerima, nip: nipPenerima } = penerimaUang(data);

  const namaPpk = data.pejabat_ppk?.split('\n')[0] || '[NAMA PPK]';
  const nipPpk = data.pejabat_ppk?.split('\n')[1]?.replace('NIP. ', '') || '[NIP PPK]';

  const namaBendahara = data.bendahara?.split('\n')[0] || '[NAMA BENDAHARA]';
  const nipBendahara = data.bendahara?.split('\n')[1]?.replace('NIP. ', '') || '[NIP BENDAHARA]';

  const mak = data.mak || '[Kode MAK]';
  const tanggal = data.tanggal_spby ? fmtDateDash(data.tanggal_spby) : '[Tanggal]';

  // "Untuk Pembayaran" sama dengan SPBy: uraian berkas LPJ
  const uraian = data.uraian || '[Uraian Pembayaran]';

  return (
    <Page
      size="A4"
      style={{
        ...styles.page,
        paddingTop: 40,
        paddingLeft: 40,
        paddingRight: 30,
        paddingBottom: 40,
      }}
    >
      <View style={{ fontSize: 11, fontFamily: 'Helvetica', lineHeight: 1.5, paddingTop: 20 }}>
        {/* HEADER */}
        <View style={{ alignItems: 'center', marginBottom: 30 }}>
          <Text style={{ fontFamily: 'Helvetica-Bold', fontSize: 12 }}>
            KWITANSI / BUKTI PEMBAYARAN
          </Text>
        </View>

        <View style={{ flexDirection: 'row', marginBottom: 20 }}>
          <View style={{ width: 250 }}>
            <View style={{ flexDirection: 'row', marginBottom: 5 }}>
              <View style={{ width: 80 }}>
                <Text>Tahun</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text>: {tanggal.split('-')[2] || '2026'}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', marginBottom: 5 }}>
              <View style={{ width: 80 }}>
                <Text>MAK</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text>: {mak}</Text>
              </View>
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', marginBottom: 5 }}>
              <View style={{ width: 80 }}>
                <Text>No Bukti</Text>
              </View>
              <View style={{ flex: 1 }}>
                {/* No Bukti = id SPBy (ID berkas LPJ) */}
                <Text>: {data.nomor_bundle || '[No Bukti]'}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={{ height: 20 }}></View>

        <View style={{ flexDirection: 'row', marginBottom: 5 }}>
          <View style={{ width: 140 }}>
            <Text>Sudah diterima dari</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text>: Pejabat Pembuat Komitmen Satker Kantor Imigrasi Kelas II TPI Buleleng</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', marginBottom: 5 }}>
          <View style={{ width: 140 }}>
            <Text>Jumlah Uang</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text>: Rp {formatRupiah(totalJumlah)}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', marginBottom: 5 }}>
          <View style={{ width: 140 }}>
            <Text>Terbilang</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text>: {terbilang(totalJumlah).trim()} Rupiah</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', marginBottom: 20 }}>
          <View style={{ width: 140 }}>
            <Text>Untuk Pembayaran</Text>
          </View>
          <View style={{ flex: 1, textAlign: 'justify' }}>
            <Text>: {uraian}</Text>
          </View>
        </View>

        <View style={{ height: 40 }}></View>

        {/* Penerima */}
        <KotakTtd
          style={{ marginBottom: 40 }}
          min={250}
          maks={525}
          baris={[[namaPenerima.toUpperCase(), 'Helvetica-Bold', 11]]}
        >
          {(lebar) => (
            <>
              <Text style={{ marginBottom: 5 }}>Singaraja, {tanggal}</Text>
              <Text style={{ marginBottom: 50 }}>Yang Menerima</Text>
              <NamaTtd
                teks={namaPenerima.toUpperCase()}
                font="Helvetica-Bold"
                ukuran={11}
                lebar={lebar}
              />
              <Text>{teksId(nipPenerima)}</Text>
            </>
          )}
        </KotakTtd>

        {/* TTD PPK dan Bendahara: kolom melebar mengikuti nama (area isi 525 pt) */}
        <KolomTtd
          style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 20 }}
          total={525}
          kolom={[
            {
              min: 250,
              kecil: 170,
              baris: [[namaPpk.toUpperCase(), 'Helvetica-Bold', 11]],
              isi: (lebar) => (
                <>
                  <Text style={{ marginBottom: 5 }}>Setuju dibayar,</Text>
                  <Text style={{ marginBottom: 50 }}>Pejabat Pembuat Komitmen</Text>
                  <NamaTtd
                    teks={namaPpk.toUpperCase()}
                    font="Helvetica-Bold"
                    ukuran={11}
                    lebar={lebar}
                  />
                  <Text>NIP. {nipPpk}</Text>
                </>
              ),
            },
            {
              min: 250,
              kecil: 170,
              baris: [[namaBendahara.toUpperCase(), 'Helvetica-Bold', 11]],
              isi: (lebar) => (
                <>
                  <Text style={{ marginBottom: 5 }}>Lunas dibayar,</Text>
                  <Text style={{ marginBottom: 50 }}>Bendahara</Text>
                  <NamaTtd
                    teks={namaBendahara.toUpperCase()}
                    font="Helvetica-Bold"
                    ukuran={11}
                    lebar={lebar}
                  />
                  <Text>NIP. {nipBendahara}</Text>
                </>
              ),
            },
          ]}
        />
      </View>
    </Page>
  );
};

const SuratPerintahBayar = ({ data }) => {
  let totalJumlah = 0;
  if (Array.isArray(data.detail_transaksi)) {
    totalJumlah = data.detail_transaksi.reduce((sum, row) => {
      const val = parseInt(row.jumlah?.toString().replace(/[^0-9]/g, ''), 10) || 0;
      return sum + val;
    }, 0);
  }
  const formatRupiah = (angka) =>
    new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0 }).format(angka);

  const { nama: namaPenerima, nip: nipPenerima } = penerimaUang(data);

  const ppkFull = data.pejabat_ppk || '[NAMA PPK]\nNIP. [NIP]';
  const namaPpk = ppkFull.split('\n')[0];
  const nipPpk = ppkFull.split('\n')[1]?.replace('NIP. ', '') || '';

  const bendaharaFull = data.bendahara || '[NAMA BENDAHARA]\nNIP. [NIP]';
  const namaBendahara = bendaharaFull.split('\n')[0];
  const nipBendahara = bendaharaFull.split('\n')[1]?.replace('NIP. ', '') || '';

  const uraian = data.uraian || data.detail_transaksi?.[0]?.uraian || '[Uraian Pembayaran]';
  const makFull = data.mak || '[Kode MAK]';
  const makOutput = makFull.split(' ').pop() || makFull;

  const idValue = data.nomor_bundle || '...';
  const tahunSpby = data.tanggal_spby ? data.tanggal_spby.split('-')[0] : '2026';
  const nomorPb = `/PB/692951/${tahunSpby}`;

  return (
    <View style={{ fontSize: 10, fontFamily: 'Helvetica', lineHeight: 1.5, paddingTop: 10 }}>
      {/* HEADER */}
      <View style={{ alignItems: 'center', marginBottom: 20 }}>
        <Text style={{ fontFamily: 'Helvetica-Bold' }}>
          KEMENTERIAN IMIGRASI DAN PEMASYARAKATAN
        </Text>
        <Text style={{ fontFamily: 'Helvetica-Bold' }}>
          KANTOR IMIGRASI KELAS II TPI BULELENG (692951)
        </Text>
        <Text style={{ fontFamily: 'Helvetica-Bold', marginTop: 10 }}>SURAT PERINTAH BAYAR</Text>
      </View>

      <Text style={{ marginBottom: 4 }}>id : {idValue}</Text>

      {/* TABLE */}
      <View
        style={{
          borderTop: '1px solid black',
          borderLeft: '1px solid black',
          borderRight: '1px solid black',
        }}
      >
        {/* ROW 1 */}
        <View style={{ flexDirection: 'row', borderBottom: '1px solid black' }}>
          <View style={{ width: '50%', borderRight: '1px solid black', flexDirection: 'row' }}>
            <View style={{ width: '30%', padding: 4 }}>
              <Text>Tanggal</Text>
            </View>
            {/* Tanggal SPBy diisi manual */}
            <View style={{ width: '70%', padding: 4, borderLeft: '1px solid black' }}>
              <Text>:</Text>
            </View>
          </View>
          <View style={{ width: '50%', flexDirection: 'row' }}>
            <View style={{ width: '30%', padding: 4 }}>
              <Text>Nomor :</Text>
            </View>
            <View style={{ width: '70%', padding: 4, borderLeft: '1px solid black' }}>
              <Text>{nomorPb}</Text>
            </View>
          </View>
        </View>

        {/* ROW 2 */}
        <View style={{ borderBottom: '1px solid black', padding: '8 4' }}>
          <Text>
            Saya yang bertanda tangan di bawah ini Pejabat Pembuat Komitmen memerintahkan Bendahara
            Pengeluaran agar melakukan pembayaran sejumlah uang :
          </Text>
          <Text style={{ fontFamily: 'Helvetica-Bold', fontSize: 12, marginTop: 10 }}>
            Rp {formatRupiah(totalJumlah)}
          </Text>
        </View>

        {/* ROW 3 */}
        <View style={{ borderBottom: '1px solid black', padding: 4 }}>
          <Text>
            <Text style={{ fontFamily: 'Helvetica-Bold' }}>Terbilang: </Text>
            {terbilang(totalJumlah).trim()} Rupiah
          </Text>
        </View>

        {/* ROW 4 */}
        <View style={{ flexDirection: 'row', borderBottom: '1px solid black' }}>
          <View style={{ width: '30%', padding: 4 }}>
            <Text>Kepada</Text>
          </View>
          <View style={{ width: '70%', padding: 4, borderLeft: '1px solid black' }}>
            <Text>: {namaPenerima.toUpperCase()}</Text>
          </View>
        </View>

        {/* ROW 5 */}
        <View style={{ flexDirection: 'row', borderBottom: '1px solid black' }}>
          <View style={{ width: '30%', padding: 4 }}>
            <Text>Untuk Pembayaran</Text>
          </View>
          <View
            style={{
              width: '70%',
              padding: 4,
              borderLeft: '1px solid black',
              textAlign: 'justify',
            }}
          >
            <Text>: {uraian}</Text>
          </View>
        </View>

        {/* ROW 6 */}
        <View style={{ borderBottom: '1px solid black', padding: 4 }}>
          <Text>Atas dasar :</Text>
        </View>

        {/* ROW 7 */}
        <View style={{ borderBottom: '1px solid black', padding: 4 }}>
          <Text>1. Kwitansi / Bukti pembelian :</Text>
        </View>

        {/* ROW 8 */}
        <View style={{ borderBottom: '1px solid black', padding: 4 }}>
          <Text>2. Nota / Bukti penermaan barang /jasa :</Text>
        </View>

        {/* ROW 9 */}
        <View style={{ flexDirection: 'row', borderBottom: '1px solid black' }}>
          <View style={{ width: '40%', padding: 4 }}>
            <Text>Dibebankan pada :</Text>
          </View>
          <View style={{ width: '60%', padding: 4, borderLeft: '1px solid black' }}>
            <Text></Text>
          </View>
        </View>

        {/* ROW 10 */}
        <View style={{ flexDirection: 'row', borderBottom: '1px solid black' }}>
          <View style={{ width: '40%', padding: 4 }}>
            <Text>Kegiatan output MAK</Text>
          </View>
          <View style={{ width: '60%', padding: 4, borderLeft: '1px solid black' }}>
            <Text>: {makOutput}</Text>
          </View>
        </View>

        {/* ROW 11 */}
        <View style={{ flexDirection: 'row', borderBottom: '1px solid black' }}>
          <View style={{ width: '40%', padding: 4 }}>
            <Text>Kode :</Text>
          </View>
          <View style={{ width: '60%', padding: 4, borderLeft: '1px solid black' }}>
            <Text>: {makFull}</Text>
          </View>
        </View>
      </View>

      {/* SIGNATURES */}
      {/* Bendahara | Penerima | PPK: kolom melebar mengikuti nama (area isi 525 pt) */}
      <KolomTtd
        style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 30 }}
        total={525}
        jarak={8}
        kolom={[
          {
            min: 157,
            kecil: 130,
            baris: [[namaBendahara.toUpperCase(), 'Helvetica-Bold', 10]],
            isi: (lebar) => (
              <>
                <Text>Setuju dibayar,</Text>
                <Text>Bendahara Pengeluaran</Text>
                <View style={{ height: 50 }} />
                <NamaTtd
                  teks={namaBendahara.toUpperCase()}
                  font="Helvetica-Bold"
                  ukuran={10}
                  lebar={lebar}
                />
                <Text>NIP. {nipBendahara}</Text>
              </>
            ),
          },
          {
            min: 157,
            kecil: 130,
            baris: [[namaPenerima.toUpperCase(), 'Helvetica-Bold', 10]],
            isi: (lebar) => (
              <>
                <Text>Diterima,</Text>
                <Text>Penerima Uang</Text>
                <View style={{ height: 50 }} />
                <NamaTtd
                  teks={namaPenerima.toUpperCase()}
                  font="Helvetica-Bold"
                  ukuran={10}
                  lebar={lebar}
                />
                <Text>{teksId(nipPenerima)}</Text>
              </>
            ),
          },
          {
            min: 157,
            kecil: 130,
            baris: [[namaPpk.toUpperCase(), 'Helvetica-Bold', 10]],
            isi: (lebar) => (
              <>
                <Text>Singaraja,</Text>
                <Text>Pejabat Pembuat Komitmen</Text>
                <View style={{ height: 50 }} />
                <NamaTtd
                  teks={namaPpk.toUpperCase()}
                  font="Helvetica-Bold"
                  ukuran={10}
                  lebar={lebar}
                />
                <Text>NIP. {nipPpk}</Text>
              </>
            ),
          },
        ]}
      />

      {/* Nomor kwitansi SAKTI diisi tangan */}
      <Text style={{ marginTop: 24 }}>
        No Kwitansi : _______________/KW/692951/{tahunSpby}/_______________
      </Text>
    </View>
  );
};

const RincianPerjalananTugas = ({ data }) => {
  // Group by employee
  const transaksiByPegawai = {};
  if (Array.isArray(data.detail_transaksi)) {
    data.detail_transaksi.forEach((row) => {
      const peg = row.pegawai || '[NAMA PEGAWAI]';
      // Filter jika _filterPegawai diberikan
      if (data._filterPegawai && peg !== data._filterPegawai) return;

      if (!transaksiByPegawai[peg]) transaksiByPegawai[peg] = [];
      transaksiByPegawai[peg].push(row);
    });
  }

  if (Object.keys(transaksiByPegawai).length === 0) {
    transaksiByPegawai[data._filterPegawai || '[NAMA PEGAWAI]'] = [
      { uraian: 'Uang Harian', jumlah: 0 },
    ];
  }

  const formatRupiah = (angka) => {
    return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0 })
      .format(angka || 0)
      .replace(/,/g, '.');
  };

  const tanggalSp = data.tanggal_sp ? fmtDateDash(data.tanggal_sp) : '[Tanggal SP]';
  const nomorSp = data.nomor_sp || '[Nomor SP]';
  const tanggalSpby = data.tanggal_spby ? fmtDateDash(data.tanggal_spby) : '[Tanggal]';

  const bendaharaFull = data.bendahara || '[NAMA BENDAHARA]\nNIP. [NIP]';
  const namaBendahara = bendaharaFull.split('\n')[0];
  const nipBendahara = bendaharaFull.split('\n')[1]?.replace('NIP. ', '') || '';

  const ppkFull = data.pejabat_ppk || '[NAMA PPK]\nNIP. [NIP]';
  const namaPpk = ppkFull.split('\n')[0];
  const nipPpk = ppkFull.split('\n')[1]?.replace('NIP. ', '') || '';

  return (
    <>
      {Object.entries(transaksiByPegawai).map(([pegawaiStr, rows], index) => {
        // Parse nama dan NIP pegawai
        const partsPenerima = pegawaiStr.split(' - ');
        let nipPenerima = partsPenerima[0] || '[NIP]';
        let namaPenerima = partsPenerima[1] || pegawaiStr;
        // fallback if dash isn't used
        if (partsPenerima.length === 1) {
          nipPenerima = '';
          namaPenerima = pegawaiStr;
        }

        let totalJumlah = rows.reduce((sum, r) => {
          const val = parseInt(r.jumlah?.toString().replace(/[^0-9]/g, ''), 10) || 0;
          return sum + val;
        }, 0);

        return (
          <Page
            key={index}
            size="A4"
            style={{
              ...styles.page,
              paddingTop: 40,
              paddingLeft: 40,
              paddingRight: 40,
              paddingBottom: 40,
            }}
          >
            {/* KOP SURAT (simplified text only per user image) */}
            <View style={{ alignItems: 'center', marginBottom: 15 }}>
              <Text style={{ fontFamily: 'Times-Bold', fontSize: 11 }}>
                KEMENTERIAN IMIGRASI DAN PEMASYARAKATAN RI
              </Text>
              <Text style={{ fontFamily: 'Times-Bold', fontSize: 11 }}>
                KANTOR WILAYAH DIREKTORAT JENDERAL IMIGRASI BALI
              </Text>
              <Text style={{ fontFamily: 'Times-Bold', fontSize: 11 }}>
                KANTOR IMIGRASI KELAS II TPI BULELENG
              </Text>
              <Text style={{ fontSize: 10, fontFamily: 'Times-Roman' }}>
                Jl. Seririt - Singaraja, Pemaron
              </Text>
              <Text style={{ fontSize: 10, fontFamily: 'Times-Roman' }}>
                Telp. (0362) 32174 Fax. (0362) 31175
              </Text>
            </View>
            <View style={{ borderBottom: '2px solid black', marginBottom: 15 }} />

            {/* TITLE */}
            <View style={{ alignItems: 'center', marginBottom: 20 }}>
              <Text style={{ fontFamily: 'Times-Bold', fontSize: 11 }}>
                RINCIAN BIAYA PERJALANAN DINAS
              </Text>
            </View>

            {/* INFO */}
            <View
              style={{ fontSize: 10, fontFamily: 'Times-Roman', marginBottom: 15, lineHeight: 1.5 }}
            >
              <View style={{ flexDirection: 'row' }}>
                <Text style={{ width: 180 }}>Lampiran Surat Perintah Nomor</Text>
                <Text>: {nomorSp},</Text>
              </View>
              <View style={{ flexDirection: 'row' }}>
                <Text style={{ width: 180 }}>Tanggal</Text>
                <Text>: {tanggalSp}</Text>
              </View>
            </View>

            {/* TABLE */}
            <View
              style={{
                borderTop: '1px solid black',
                borderLeft: '1px solid black',
                fontSize: 10,
                fontFamily: 'Times-Roman',
                marginBottom: 20,
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  borderBottom: '1px solid black',
                  fontFamily: 'Times-Bold',
                  textAlign: 'center',
                  alignItems: 'center',
                }}
              >
                <View style={{ width: '8%', borderRight: '1px solid black', padding: 4 }}>
                  <Text>No</Text>
                </View>
                <View style={{ width: '52%', borderRight: '1px solid black', padding: 4 }}>
                  <Text>Perincian Biaya</Text>
                </View>
                <View style={{ width: '20%', borderRight: '1px solid black', padding: 4 }}>
                  <Text>Jumlah (Rp)</Text>
                </View>
                <View style={{ width: '20%', borderRight: '1px solid black', padding: 4 }}>
                  <Text>Keterangan</Text>
                </View>
              </View>

              {rows.map((r, i) => {
                const kodeNama = [r.itemKode, r.itemName].filter(Boolean).join('. ');
                const textUraian = [kodeNama, r.uraian].filter(Boolean).join('\n');
                return (
                  <View key={i} style={{ flexDirection: 'row', borderBottom: '1px solid black' }}>
                    <View
                      style={{
                        width: '8%',
                        borderRight: '1px solid black',
                        padding: 4,
                        textAlign: 'center',
                      }}
                    >
                      <Text>{i + 1}</Text>
                    </View>
                    <View style={{ width: '52%', borderRight: '1px solid black', padding: 4 }}>
                      <Text>{textUraian || '[Perincian Biaya]'}</Text>
                    </View>
                    <View
                      style={{
                        width: '20%',
                        borderRight: '1px solid black',
                        padding: 4,
                        textAlign: 'right',
                      }}
                    >
                      <Text>{formatRupiah(r.jumlah)}</Text>
                    </View>
                    <View style={{ width: '20%', borderRight: '1px solid black', padding: 4 }}>
                      <Text></Text>
                    </View>
                  </View>
                );
              })}

              <View
                style={{
                  flexDirection: 'row',
                  borderBottom: '1px solid black',
                  fontFamily: 'Times-Bold',
                }}
              >
                <View
                  style={{
                    width: '60%',
                    borderRight: '1px solid black',
                    padding: 4,
                    textAlign: 'center',
                  }}
                >
                  <Text>Jumlah</Text>
                </View>
                <View
                  style={{
                    width: '20%',
                    borderRight: '1px solid black',
                    padding: 4,
                    textAlign: 'right',
                  }}
                >
                  <Text>{formatRupiah(totalJumlah)}</Text>
                </View>
                <View style={{ width: '20%', borderRight: '1px solid black', padding: 4 }}>
                  <Text></Text>
                </View>
              </View>
            </View>

            {/* SIGNATURES 1 */}
            <KolomTtd
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                fontSize: 10,
                fontFamily: 'Times-Roman',
                textAlign: 'center',
                marginBottom: 40,
              }}
              total={515}
              kolom={[
                {
                  min: 231,
                  kecil: 170,
                  baris: [[namaBendahara.toUpperCase(), 'Times-Bold', 10]],
                  isi: (lebar) => (
                    <>
                      <Text>Telah dibayarkan sejumlah :</Text>
                      <Text>Rp. {formatRupiah(totalJumlah)}</Text>
                      <Text>Bendahara Pengeluaran</Text>
                      <View style={{ height: 50 }} />
                      <NamaTtd
                        teks={namaBendahara.toUpperCase()}
                        font="Times-Bold"
                        ukuran={10}
                        lebar={lebar}
                      />
                      <Text>NIP. {nipBendahara}</Text>
                    </>
                  ),
                },
                {
                  min: 231,
                  kecil: 170,
                  baris: [[namaPenerima.toUpperCase(), 'Times-Bold', 10]],
                  isi: (lebar) => (
                    <>
                      <Text>Singaraja, {tanggalSpby}</Text>
                      <Text>Telah menerima jumlah uang sebesar :</Text>
                      <Text>Rp. {formatRupiah(totalJumlah)}</Text>
                      <Text>Yang Membuat Pernyataan</Text>
                      <View style={{ height: 50 }} />
                      <NamaTtd
                        teks={namaPenerima.toUpperCase()}
                        font="Times-Bold"
                        ukuran={10}
                        lebar={lebar}
                      />
                      {nipPenerima && <Text>{teksId(nipPenerima)}</Text>}
                    </>
                  ),
                },
              ]}
            />

            {/* SIGNATURES 2 */}
            <View style={{ fontSize: 10, fontFamily: 'Times-Roman', marginTop: 10 }}>
              <Text style={{ fontFamily: 'Times-Bold', textAlign: 'center', marginBottom: 15 }}>
                PEHITUNGAN SPD RAMPUNG
              </Text>

              <View style={{ flexDirection: 'row', marginBottom: 2 }}>
                <Text style={{ width: 180 }}>Ditetapkan sejumlah</Text>
                <Text>Rp. {formatRupiah(totalJumlah)}</Text>
              </View>
              <View style={{ flexDirection: 'row', marginBottom: 2 }}>
                <Text style={{ width: 180 }}>Yang harus dibayarkan sejumlah</Text>
                <Text>Rp. {formatRupiah(totalJumlah)}</Text>
              </View>
              <View style={{ flexDirection: 'row', marginBottom: 20 }}>
                <Text style={{ width: 180 }}>Sisa yang harus dibayarkan</Text>
                <Text>Rp. -</Text>
              </View>

              <View style={{ alignItems: 'center', marginTop: 10 }}>
                <Text>Pejabat Pembuat Komitmen</Text>
                <View style={{ height: 50 }} />
                <Text style={{ fontFamily: 'Times-Bold' }}>{namaPpk.toUpperCase()}</Text>
                <Text>NIP. {nipPpk}</Text>
              </View>
            </View>
          </Page>
        );
      })}
    </>
  );
};

const Nominatif = ({ data }) => {
  const expenseColumnsMap = new Map();
  const pegawaiMap = {};

  if (Array.isArray(data.detail_transaksi)) {
    data.detail_transaksi.forEach((row) => {
      const peg = row.pegawai || '[NAMA PEGAWAI]';
      const parts = peg.split(' - ');
      const namaPendek = parts[1] || parts[0];

      if (!pegawaiMap[namaPendek]) {
        pegawaiMap[namaPendek] = {
          nama: namaPendek,
          expenses: {},
          total: 0,
        };
      }

      const kodeNama =
        [row.itemKode, row.itemName].filter(Boolean).join('. ') || row.uraian || 'Biaya Lainnya';
      if (!expenseColumnsMap.has(kodeNama)) {
        expenseColumnsMap.set(kodeNama, kodeNama);
      }

      const val = parseInt(row.jumlah?.toString().replace(/[^0-9]/g, ''), 10) || 0;
      pegawaiMap[namaPendek].expenses[kodeNama] =
        (pegawaiMap[namaPendek].expenses[kodeNama] || 0) + val;
      pegawaiMap[namaPendek].total += val;
    });
  }

  const expenseColumns = Array.from(expenseColumnsMap.keys());
  const rows = Object.values(pegawaiMap);

  const formatRupiah = (angka) =>
    new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0 })
      .format(angka || 0)
      .replace(/,/g, '.');

  const namaPpk = data.pejabat_ppk?.split('\n')[0] || '[NAMA PPK]';
  const nipPpk = data.pejabat_ppk?.split('\n')[1]?.replace('NIP. ', '') || '[NIP PPK]';
  const namaBendahara = data.bendahara?.split('\n')[0] || '[NAMA BENDAHARA]';
  const nipBendahara = data.bendahara?.split('\n')[1]?.replace('NIP. ', '') || '[NIP BENDAHARA]';
  const tanggal = data.tanggal_spby ? fmtDateDash(data.tanggal_spby) : '[Tanggal]';

  const grandTotal = rows.reduce((sum, r) => sum + r.total, 0);

  const getPegawaiInfo = (namaPendek) => {
    let pNama = namaPendek;
    let pNip = '';
    let pPangkat = '';
    let pJabatan = '';

    if (Array.isArray(data.pegawai_list)) {
      const found = data.pegawai_list.find((p) =>
        p.toUpperCase().includes(namaPendek.toUpperCase()),
      );
      if (found) {
        const lines = found.split('\n');
        pNama = lines[0];
        pNip = lines.find((l) => RE_ID.test(l)) || '';
        const pangkat = lines.find((l) => l.startsWith('Pangkat: '))?.replace('Pangkat: ', '');
        pPangkat = pangkat && pangkat !== '-' ? pangkatBergolongan(pangkat) : '';
        pJabatan =
          lines
            .find((l) => l.startsWith('Jabatan'))
            ?.replace('Jabatan: ', '')
            ?.replace('Jabatan : ', '') || '';
      }
    }
    return { pNama, pNip, pPangkat, pJabatan };
  };

  // Calculate lama
  let lama = data.lama_perjalanan;
  if (!lama && data.tanggal_berangkat && data.tanggal_kembali) {
    const start = new Date(data.tanggal_berangkat);
    const end = new Date(data.tanggal_kembali);
    const diffTime = Math.abs(end - start);
    lama = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
  }
  if (!lama) lama = '-';
  else if (!/hari/i.test(String(lama))) lama = `${lama} Hari`;

  const fixedTotal = 4 + 18 + 10 + 10 + 5 + 10 + 10 + 8; // 75
  const dynWidth = expenseColumns.length > 0 ? 25 / expenseColumns.length : 10;

  return (
    <Page
      size="A4"
      orientation="landscape"
      style={{
        ...styles.page,
        paddingTop: 30,
        paddingLeft: 30,
        paddingRight: 30,
        paddingBottom: 30,
      }}
    >
      <View style={{ alignItems: 'center', marginBottom: 20 }}>
        <Text style={{ fontFamily: 'Helvetica-Bold', fontSize: 11 }}>
          DAFTAR NOMINATIF PEMBAYARAN PERJALANAN DINAS
        </Text>
        <Text style={{ fontFamily: 'Helvetica-Bold', fontSize: 11 }}>
          KANTOR IMIGRASI KELAS II TPI BULELENG
        </Text>
      </View>

      {/* Garis kiri/atas dipasang per baris (bukan di bingkai luar) supaya tabel yang
          berlanjut ke halaman berikutnya tidak menyisakan garis menjulur di area kosong. */}
      <View
        style={{
          fontSize: 9,
          fontFamily: 'Helvetica',
          lineHeight: 1.25,
        }}
      >
        {/* HEADER (diulang di tiap halaman bila tabel berlanjut) */}
        <View
          fixed
          style={{
            flexDirection: 'row',
            borderTop: '1px solid black',
            borderLeft: '1px solid black',
            borderBottom: '1px solid black',
            fontFamily: 'Helvetica-Bold',
            textAlign: 'center',
            alignItems: 'stretch',
          }}
        >
          <View
            style={{
              width: '4%',
              borderRight: '1px solid black',
              padding: 4,
              justifyContent: 'center',
            }}
          >
            <Text>No</Text>
          </View>
          <View
            style={{
              width: '18%',
              borderRight: '1px solid black',
              padding: 4,
              justifyContent: 'center',
            }}
          >
            <Text>URAIAN</Text>
          </View>
          <View
            style={{
              width: '10%',
              borderRight: '1px solid black',
              padding: 4,
              justifyContent: 'center',
            }}
          >
            <Text>Tujuan</Text>
          </View>
          <View
            style={{
              width: '10%',
              borderRight: '1px solid black',
              padding: 4,
              justifyContent: 'center',
            }}
          >
            <Text>Tgl Berangkat</Text>
          </View>
          <View
            style={{
              width: '5%',
              borderRight: '1px solid black',
              padding: 4,
              justifyContent: 'center',
            }}
          >
            <Text>Lama</Text>
          </View>
          {expenseColumns.map((col, idx) => (
            <View
              key={idx}
              style={{
                width: `${dynWidth}%`,
                borderRight: '1px solid black',
                padding: 4,
                justifyContent: 'center',
              }}
            >
              <Text>{col}</Text>
            </View>
          ))}
          <View
            style={{
              width: '10%',
              borderRight: '1px solid black',
              padding: 4,
              justifyContent: 'center',
            }}
          >
            <Text>Total</Text>
          </View>
          <View
            style={{
              width: '10%',
              borderRight: '1px solid black',
              padding: 4,
              justifyContent: 'center',
            }}
          >
            <Text>No Rek</Text>
          </View>
          <View
            style={{
              width: '8%',
              borderRight: '1px solid black',
              padding: 4,
              justifyContent: 'center',
            }}
          >
            <Text>TTD</Text>
          </View>
        </View>

        {/* ROWS */}
        {rows.map((r, idx) => {
          const info = getPegawaiInfo(r.nama);
          return (
            <View
              key={idx}
              wrap={false}
              style={{
                flexDirection: 'row',
                borderLeft: '1px solid black',
                borderBottom: '1px solid black',
              }}
            >
              <View
                style={{
                  width: '4%',
                  borderRight: '1px solid black',
                  padding: 4,
                  textAlign: 'center',
                }}
              >
                <Text>{idx + 1}</Text>
              </View>
              <View style={{ width: '18%', borderRight: '1px solid black', padding: 4 }}>
                <Text>{info.pNama.toUpperCase()}</Text>
                {info.pNip && <Text>{info.pNip}</Text>}
                {info.pPangkat && <Text>{info.pPangkat}</Text>}
                {info.pJabatan && <Text>{info.pJabatan.toUpperCase()}</Text>}
              </View>
              <View
                style={{
                  width: '10%',
                  borderRight: '1px solid black',
                  padding: 4,
                  textAlign: 'center',
                }}
              >
                <Text>{data.tempat_tujuan || 'Denpasar'}</Text>
              </View>
              <View
                style={{
                  width: '10%',
                  borderRight: '1px solid black',
                  padding: 4,
                  textAlign: 'center',
                }}
              >
                <Text>{data.tanggal_berangkat ? fmtDateDash(data.tanggal_berangkat) : ''}</Text>
              </View>
              <View
                style={{
                  width: '5%',
                  borderRight: '1px solid black',
                  padding: 4,
                  textAlign: 'center',
                }}
              >
                <Text>{lama}</Text>
              </View>

              {expenseColumns.map((col, cIdx) => (
                <View
                  key={cIdx}
                  style={{
                    width: `${dynWidth}%`,
                    borderRight: '1px solid black',
                    padding: 4,
                    textAlign: 'right',
                  }}
                >
                  <Text>{formatRupiah(r.expenses[col])}</Text>
                </View>
              ))}

              <View
                style={{
                  width: '10%',
                  borderRight: '1px solid black',
                  padding: 4,
                  textAlign: 'right',
                  fontFamily: 'Helvetica-Bold',
                }}
              >
                <Text>{formatRupiah(r.total)}</Text>
              </View>
              <View style={{ width: '10%', borderRight: '1px solid black', padding: 4 }}></View>
              <View style={{ width: '8%', borderRight: '1px solid black', padding: 4 }}></View>
            </View>
          );
        })}

        {/* FOOTER JUMLAH: total per item + total keseluruhan */}
        <View
          wrap={false}
          style={{
            flexDirection: 'row',
            borderLeft: '1px solid black',
            borderBottom: '1px solid black',
            fontFamily: 'Helvetica-Bold',
          }}
        >
          <View
            style={{
              width: `${4 + 18 + 10 + 10 + 5}%`,
              borderRight: '1px solid black',
              padding: 4,
              textAlign: 'center',
            }}
          >
            <Text>Jumlah</Text>
          </View>
          {expenseColumns.map((col, cIdx) => (
            <View
              key={cIdx}
              style={{
                width: `${dynWidth}%`,
                borderRight: '1px solid black',
                padding: 4,
                textAlign: 'right',
              }}
            >
              <Text>{formatRupiah(rows.reduce((sum, r) => sum + (r.expenses[col] || 0), 0))}</Text>
            </View>
          ))}
          <View
            style={{ width: '10%', borderRight: '1px solid black', padding: 4, textAlign: 'right' }}
          >
            <Text>{formatRupiah(grandTotal)}</Text>
          </View>
          <View style={{ width: '18%', borderRight: '1px solid black', padding: 4 }}></View>
        </View>
      </View>

      <Text style={{ fontSize: 9, marginTop: 4 }}>id : {data.nomor_bundle || '...'}</Text>

      {/* SIGNATURES — tidak boleh terpotong; bila tidak muat, pindah utuh ke halaman berikutnya */}
      <KolomTtd
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          marginTop: 20,
          fontSize: 10,
          textAlign: 'center',
        }}
        total={782}
        kolom={[
          {
            min: 313,
            kecil: 140,
            baris: [[namaPpk.toUpperCase(), 'Helvetica-Bold', 10]],
            isi: (lebar) => (
              <>
                <Text>Mengetahui,</Text>
                <Text>Pejabat Pembuat Komitmen</Text>
                <View style={{ height: 50 }} />
                <NamaTtd
                  teks={namaPpk.toUpperCase()}
                  font="Helvetica-Bold"
                  ukuran={10}
                  lebar={lebar}
                />
                <Text>NIP. {nipPpk}</Text>
              </>
            ),
          },
          {
            min: 313,
            kecil: 140,
            baris: [[namaBendahara.toUpperCase(), 'Helvetica-Bold', 10]],
            isi: (lebar) => (
              <>
                <Text>Singaraja, {tanggal}</Text>
                <Text>Bendahara Pengeluaran</Text>
                <View style={{ height: 50 }} />
                <NamaTtd
                  teks={namaBendahara.toUpperCase()}
                  font="Helvetica-Bold"
                  ukuran={10}
                  lebar={lebar}
                />
                <Text>NIP. {nipBendahara}</Text>
              </>
            ),
          },
        ]}
      />
    </Page>
  );
};

const SPTJMPelaksana = ({ data, packItem }) => {
  let pegawaiName = packItem?.assigned_name || '[NAMA PEGAWAI]';
  let nip = '[NIP]';
  let jabatan = '[JABATAN]';

  // SPTJM tanpa penugasan (paket lama, satu SPTJM per paket): pakai pegawai pertama
  if (
    !packItem?.assigned_name &&
    Array.isArray(data.pegawai_list) &&
    data.pegawai_list.length > 0
  ) {
    const lines = data.pegawai_list[0].split('\n');
    pegawaiName = lines[0] || '[NAMA PEGAWAI]';
    nip = lines[1]?.replace('NIP. ', '') || '[NIP]';
    jabatan = lines[3]?.replace('Jabatan: ', '') || '[JABATAN]';
  } else if (packItem && Array.isArray(data.pegawai_list)) {
    const match = data.pegawai_list.find((p) => p.includes(pegawaiName));
    if (match) {
      const lines = match.split('\n');
      nip = lines[1]?.replace('NIP. ', '') || nip;
      jabatan = lines[3]?.replace('Jabatan: ', '') || jabatan;
    }
  } else if (packItem && !data.pegawai_list) {
    const parts = packItem._filterPegawai
      ? packItem._filterPegawai.split(' - ')
      : pegawaiName.split(' - ');
    if (parts.length > 1) {
      nip = parts[0];
      pegawaiName = parts[1];
    }
  }

  const tglTtd = data.tanggal_spby
    ? fmtDateDash(data.tanggal_spby)
    : data.tanggal_ttd
      ? fmtDateDash(data.tanggal_ttd)
      : '[Tanggal]';
  const tempat = data.tempat_dikeluarkan || data.tempat_terbit || 'Singaraja';
  // Non-Perjadin: uraian berkas (tanpa titik di akhir), tanggal SPBy, dan jumlah transaksi
  // pelaksana ini (baris transaksi berlabel "NIP - Nama")
  const uraianNp = String(data.uraian || '[Uraian Pembayaran]')
    .trim()
    .replace(/[.;\s]+$/, '');
  const jumlahNp = (data.detail_transaksi || [])
    .filter((r) => r.pegawai === `${nip} - ${pegawaiName}`)
    .reduce((sum, r) => sum + (parseInt(String(r.jumlah).replace(/[^0-9]/g, ''), 10) || 0), 0);

  return (
    <Page size="A4" style={sptjmStyles.page}>
      <KopSPD />
      <Text style={sptjmStyles.judul}>SURAT PERNYATAAN TANGGUNG JAWAB MUTLAK</Text>

      {[
        ['Nama', pegawaiName.toUpperCase()],
        [labelId(nip), nomorId(nip)],
        ['Jabatan', jabatan],
      ].map(([label, value]) => (
        <View key={label} style={sptjmStyles.kv}>
          <Text style={sptjmStyles.kvLabel}>{label}</Text>
          <Text style={{ flex: 1 }}>: {value}</Text>
        </View>
      ))}

      <Text style={sptjmStyles.menyatakan}>Menyatakan dengan sesungguhnya bahwa:</Text>

      {data.non_perjadin ? (
        <>
          <Text style={sptjmStyles.paragraf}>
            1. Sehubungan dengan pembayaran {uraianNp} tanggal{' '}
            {fmtTanggalPanjang(data.tanggal_spby)}, maka saya telah melaksanakan pembayaran sebesar
            Rp. {new Intl.NumberFormat('id-ID').format(jumlahNp)} telah dihitung dengan benar;
          </Text>
          <Text style={sptjmStyles.paragraf}>
            2. Apabila dikemudian hari terdapat kesalahan dan/atau kelebihan atas pembayaran
            tersebut, sebagian atau seluruhnya, kami bertanggung jawab sepenuhnya dan bersedia
            menyetorkan atas kesalahan dan/atau kelebihan pembayaran tersebut ke Kas Negara.
          </Text>
        </>
      ) : (
        <>
          {/* Surat Perintah selalu ditandatangani KPA (Kepala Kantor) */}
          <Text style={sptjmStyles.paragraf}>
            1. Sehubungan dengan Surat Perintah Kepala Kantor Imigrasi Kelas II TPI Buleleng, maka
            saya telah melaksanakan perjalanan dinas dimaksud dan perhitungan sebagaimana daftar
            pengeluaran riil dan rincian biaya perjalanan dinas telah dihitung dengan benar;
          </Text>
          <Text style={sptjmStyles.paragraf}>
            2. Apabila dikemudian hari terdapat kesalahan dan/atau kelebihan atas pembayaran Surat
            Perintah Perjalanan Dinas (SPPD) kegiatan tersebut, sebagian atau seluruhnya, kami
            bertanggung jawab sepenuhnya dan bersedia menyetorkan atas kesalahan dan/atau kelebihan
            pembayaran tersebut ke Kas Negara.
          </Text>
        </>
      )}
      <Text style={sptjmStyles.paragraf}>
        Demikian pernyataan ini kami buat dengan sebenar-benarnya.
      </Text>

      {/* TTD di sisi kanan, teks rata kiri */}
      <KotakTtd
        style={sptjmStyles.ttdWadah}
        min={182}
        maks={480}
        baris={[
          [`${tempat}, ${tglTtd}`, 'Times-Roman', 11.5],
          [pegawaiName.toUpperCase(), 'Times-Bold', 11.5],
          [teksId(nip), 'Times-Roman', 11.5],
        ]}
      >
        {(lebar) => (
          <>
            <Text>
              {tempat}, {tglTtd}
            </Text>
            <Text>Yang Membuat Pernyataan,</Text>
            <View style={{ height: 60 }} />
            <NamaTtd
              teks={pegawaiName.toUpperCase()}
              font="Times-Bold"
              ukuran={11.5}
              lebar={lebar}
            />
            <Text>{teksId(nip)}</Text>
          </>
        )}
      </KotakTtd>
    </Page>
  );
};

const sptjmStyles = StyleSheet.create({
  page: {
    paddingTop: 28,
    paddingBottom: 40,
    paddingLeft: 60,
    paddingRight: 55,
    fontFamily: 'Times-Roman',
    fontSize: 11.5,
    lineHeight: 1.5,
  },
  judul: {
    fontFamily: 'Times-Bold',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 18,
  },
  kv: { flexDirection: 'row', marginBottom: 2 },
  kvLabel: { width: 80 },
  menyatakan: { fontFamily: 'Times-Bold', marginTop: 22, marginBottom: 10 },
  paragraf: { textAlign: 'justify', marginBottom: 12 },
  ttdWadah: { marginTop: 24 },
});

// ─── SURAT PERNYATAAN PENGELUARAN BIAYA PERJALANAN DINAS ────────────────────
// Dokumen tersendiri (bukan Rincian SPBy). Format: "Rincian Biaya Perjalanan Dinas" +
// "Perhitungan SPD Rampung", satu halaman per pelaksana (detail_transaksi dikelompokkan per
// `pegawai` "NIP - Nama"; `_filterPegawai` membatasi ke satu pelaksana).
const sppStyles = StyleSheet.create({
  page: {
    fontSize: 11,
    fontFamily: 'Times-Roman',
    paddingTop: 40,
    paddingLeft: 60,
    paddingRight: 60,
    paddingBottom: 40,
    lineHeight: 1.3,
  },
  kop: { alignItems: 'center', marginBottom: 18 },
  kopText: { fontFamily: 'Times-Bold', fontSize: 11 },
  kopLine: { borderBottomWidth: 1.5, borderBottomColor: '#000', width: '100%', marginTop: 6 },
  title: { fontFamily: 'Times-Bold', textAlign: 'center', marginBottom: 20 },
  meta: { marginBottom: 8 },
  table: { borderTopWidth: 1, borderLeftWidth: 1, borderColor: '#000', marginTop: 8 },
  tr: { flexDirection: 'row' },
  cell: {
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#000',
    paddingVertical: 5,
    paddingHorizontal: 5,
  },
  colNo: { width: '7%', textAlign: 'center' },
  colUraian: { width: '55%' },
  colJumlah: { width: '20%', textAlign: 'right' },
  colKet: { width: '18%' },
  colNoUraian: { width: '62%', textAlign: 'center' },
  center: { textAlign: 'center' },
  bold: { fontFamily: 'Times-Bold' },
  ttdRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  ttdCol: { alignItems: 'center' },
  ttdSpace: { height: 62 },
  subTitle: { fontFamily: 'Times-Bold', textAlign: 'center', marginTop: 26, marginBottom: 18 },
  hitungRow: { flexDirection: 'row', paddingLeft: 6 },
  hitungLabel: { width: 260 },
  ppk: { alignItems: 'center', marginTop: 26 },
});

const SuratPernyataanPengeluaran = ({ data }) => {
  const rupiah = (n) => new Intl.NumberFormat('id-ID').format(n || 0);
  const angka = (v) => parseInt(v?.toString().replace(/[^0-9]/g, ''), 10) || 0;
  const barisPegawai = (str, placeholderNama, placeholderNip) => {
    const lines = (str || '').split('\n');
    return {
      nama: lines[0] || placeholderNama,
      nip: lines[1]?.replace('NIP. ', '') || placeholderNip,
    };
  };

  // Kelompokkan transaksi per pelaksana ("NIP - Nama")
  const grouped = {};
  if (Array.isArray(data.detail_transaksi)) {
    data.detail_transaksi.forEach((row) => {
      const key = row.pegawai || '[NIP] - [NAMA PELAKSANA]';
      if (data._filterPegawai && key !== data._filterPegawai) return;
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(row);
    });
  }
  const pages = Object.entries(grouped);
  if (pages.length === 0) pages.push([data._filterPegawai || '[NIP] - [NAMA PELAKSANA]', []]);

  const nomorSp = data.nomor_sp || data.nomor_sp_ref || '[NOMOR SURAT PERINTAH]';
  const tanggalSp = data.tanggal_sp ? fmtDateDash(data.tanggal_sp) : '[TANGGAL]';
  const tanggalTtd = data.tanggal_spby ? fmtDateDash(data.tanggal_spby) : '[TANGGAL]';
  const bendahara = barisPegawai(data.bendahara, '[NAMA BENDAHARA]', '[NIP BENDAHARA]');
  const ppk = barisPegawai(data.pejabat_ppk, '[NAMA PPK]', '[NIP PPK]');

  return (
    <>
      {pages.map(([pegawaiStr, rows], idx) => {
        const parts = pegawaiStr.split(' - ');
        const pelaksana =
          parts.length > 1
            ? { nip: parts[0], nama: parts.slice(1).join(' - ') }
            : { nip: '[NIP]', nama: pegawaiStr };
        const total = rows.reduce((sum, r) => sum + angka(r.jumlah), 0);
        const dibayarkan = total;
        const sisa = total - dibayarkan;

        return (
          <Page key={idx} size="A4" style={sppStyles.page}>
            <View style={sppStyles.kop}>
              <Text style={sppStyles.kopText}>KEMENTERIAN IMIGRASI DAN PEMASYARAKATAN RI</Text>
              <Text style={sppStyles.kopText}>
                KANTOR WILAYAH DIREKTORAT JENDERAL IMIGRASI BALI
              </Text>
              <Text style={sppStyles.kopText}>KANTOR IMIGRASI KELAS II TPI BULELENG</Text>
              <Text style={sppStyles.kopText}>Jl. Seririt - Singaraja, Pemaron</Text>
              <Text style={sppStyles.kopText}>Telp. (0362) 32174 Fax. (0362) 31175</Text>
              <View style={sppStyles.kopLine} />
            </View>

            <Text style={sppStyles.title}>RINCIAN BIAYA PERJALANAN DINAS</Text>

            <Text style={sppStyles.meta}>Lampiran Surat Perintah Nomor : {nomorSp},</Text>
            <Text style={sppStyles.meta}>Tanggal : {tanggalSp}</Text>

            {/* Tabel perincian biaya */}
            <View style={sppStyles.table}>
              <View style={sppStyles.tr}>
                <Text style={[sppStyles.cell, sppStyles.colNo, sppStyles.bold]}>No</Text>
                <Text
                  style={[sppStyles.cell, sppStyles.colUraian, sppStyles.center, sppStyles.bold]}
                >
                  Perincian Biaya
                </Text>
                <Text
                  style={[sppStyles.cell, sppStyles.colJumlah, sppStyles.center, sppStyles.bold]}
                >
                  Jumlah (Rp)
                </Text>
                <Text style={[sppStyles.cell, sppStyles.colKet, sppStyles.center, sppStyles.bold]}>
                  Keterangan
                </Text>
              </View>
              {rows.map((r, i) => (
                <View key={i} style={sppStyles.tr} wrap={false}>
                  <Text style={[sppStyles.cell, sppStyles.colNo]}>{i + 1}</Text>
                  <Text style={[sppStyles.cell, sppStyles.colUraian]}>
                    {[r.itemKode, r.itemName].filter(Boolean).join('. ') ||
                      r.detail ||
                      r.uraian ||
                      '-'}
                  </Text>
                  <Text style={[sppStyles.cell, sppStyles.colJumlah]}>
                    {rupiah(angka(r.jumlah))}
                  </Text>
                  <Text style={[sppStyles.cell, sppStyles.colKet]}> </Text>
                </View>
              ))}
              <View style={sppStyles.tr} wrap={false}>
                <Text style={[sppStyles.cell, sppStyles.colNoUraian, sppStyles.bold]}>Jumlah</Text>
                <Text style={[sppStyles.cell, sppStyles.colJumlah, sppStyles.bold]}>
                  {rupiah(total)}
                </Text>
                <Text style={[sppStyles.cell, sppStyles.colKet]}> </Text>
              </View>
            </View>

            {/* Tanda terima: Bendahara (kiri) & pelaksana yang membuat pernyataan (kanan) */}
            <KolomTtd
              style={sppStyles.ttdRow}
              total={475}
              kolom={[
                {
                  min: 228,
                  kecil: 185,
                  gaya: sppStyles.ttdCol,
                  baris: [[bendahara.nama.toUpperCase(), 'Times-Bold', 11]],
                  isi: (lebar) => (
                    <>
                      <Text> </Text>
                      <Text>Telah dibayarkan sejumlah :</Text>
                      <Text>Rp. {rupiah(dibayarkan)}</Text>
                      <Text>Bendahara Pengeluaran</Text>
                      <View style={sppStyles.ttdSpace} />
                      <NamaTtd
                        teks={bendahara.nama.toUpperCase()}
                        font="Times-Bold"
                        ukuran={11}
                        lebar={lebar}
                      />
                      <Text>NIP. {bendahara.nip}</Text>
                    </>
                  ),
                },
                {
                  min: 228,
                  kecil: 185,
                  gaya: sppStyles.ttdCol,
                  baris: [
                    [pelaksana.nama.toUpperCase(), 'Times-Bold', 11],
                    ['Telah menerima jumlah uang sebesar :', 'Times-Roman', 11],
                  ],
                  isi: (lebar) => (
                    <>
                      <Text>Singaraja, {tanggalTtd}</Text>
                      <Text>Telah menerima jumlah uang sebesar :</Text>
                      <Text>Rp. {rupiah(total)}</Text>
                      <Text>Yang Membuat Pernyataan</Text>
                      <View style={sppStyles.ttdSpace} />
                      <NamaTtd
                        teks={pelaksana.nama.toUpperCase()}
                        font="Times-Bold"
                        ukuran={11}
                        lebar={lebar}
                      />
                      <Text>{teksId(pelaksana.nip)}</Text>
                    </>
                  ),
                },
              ]}
            />

            {/* Perhitungan SPD rampung */}
            <View wrap={false}>
              <Text style={sppStyles.subTitle}>PERHITUNGAN SPD RAMPUNG</Text>
              <View style={sppStyles.hitungRow}>
                <Text style={sppStyles.hitungLabel}>Ditetapkan sejumlah</Text>
                <Text>Rp. {rupiah(total)}</Text>
              </View>
              <View style={sppStyles.hitungRow}>
                <Text style={sppStyles.hitungLabel}>Yang harus dibayarkan sejumlah</Text>
                <Text>Rp. {rupiah(dibayarkan)}</Text>
              </View>
              <View style={sppStyles.hitungRow}>
                <Text style={sppStyles.hitungLabel}>Sisa yang harus dibayarkan</Text>
                <Text>Rp. {sisa ? rupiah(sisa) : '-'}</Text>
              </View>

              <View style={sppStyles.ppk}>
                <Text>Pejabat Pembuat Komitmen</Text>
                <View style={sppStyles.ttdSpace} />
                <Text style={sppStyles.bold}>{ppk.nama.toUpperCase()}</Text>
                <Text>NIP. {ppk.nip}</Text>
              </View>
            </View>
          </Page>
        );
      })}
    </>
  );
};

// ─── LAPORAN KEGIATAN ──────────────────────────────────────────────────────
// A. Pendahuluan (1. Umum, 2. Maksud dan Tujuan, 3. Ruang Lingkup, 4. Dasar), B. Kegiatan yang
// dilaksanakan (1. Pelaksana, 2. Waktu dan Tempat, 3. Uraian), C. Hasil yang dicapai, D. Simpulan
// dan Saran, E. Penutup, lalu TTD pegawai yang melaksanakan tugas. Dasar, Pelaksana, serta Waktu &
// Tempat otomatis dari SP & SPD; sisanya dari form laporan.
const BULAN_ID = [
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

/** "2026-03-02" → "02 Maret 2026" */
const fmtTanggalPanjang = (iso) => {
  const [y, m, d] = String(iso || '')
    .split('-')
    .map(Number);
  return y && m && d ? `${String(d).padStart(2, '0')} ${BULAN_ID[m - 1]} ${y}` : '[Tanggal]';
};

/** Isian textarea → baris tidak kosong. */
const barisIsi = (teks) =>
  String(teks || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

/** Buang penomoran/butir yang diketik pengguna ("1.", "2)", "-", "•"). */
const tanpaNomor = (s) => s.replace(/^(\d+[.)]|[-•*])\s*/, '');

const lapStyles = StyleSheet.create({
  page: {
    paddingTop: 40,
    paddingBottom: 45,
    paddingLeft: 60,
    paddingRight: 55,
    fontFamily: 'Helvetica',
    fontSize: 10.5,
    lineHeight: 1.4,
  },
  judul: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 11.5,
    textDecoration: 'underline',
    textAlign: 'center',
  },
  subjudul: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 2,
    marginBottom: 12,
    paddingHorizontal: 20,
  },
  bagian: { flexDirection: 'row', marginTop: 10 },
  nomor: { width: 18 },
  indent: { marginLeft: 18 },
  baris: { flexDirection: 'row', marginTop: 2 },
  isi: { flex: 1, textAlign: 'justify' },
  paragraf: { textAlign: 'justify', textIndent: 36, marginTop: 2 },
  paragrafRata: { textAlign: 'justify', marginTop: 2 },
  kiri: { textAlign: 'left' },
  tengah: { textAlign: 'center' },
  kanan: { textAlign: 'right' },
  lanjut: { textAlign: 'justify', marginTop: 2 },
  kvLabel: { width: 82 },
  ttd: { marginLeft: '52%', marginTop: 20 },
  ttdLabel: { width: 74 },
  ttdJudul: { textAlign: 'center', marginTop: 10 },
  ttdBaris: { flexDirection: 'row', justifyContent: 'center' },
  ttdKolom: { width: '50%', alignItems: 'center', paddingHorizontal: 8, marginTop: 6 },
  ttdSebutan: { marginTop: 6 },
  ttdTengah: { alignItems: 'center', marginTop: 18 },
  // Lampiran foto dokumentasi: ukuran tiap foto dari tataFoto (@/utils/tataFoto)
  fotoBaris: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: JARAK_FOTO,
  },
  foto: { objectFit: 'cover', borderWidth: 0.6, borderColor: '#9CA3AF' },
  fotoGagal: { justifyContent: 'center', alignItems: 'center', color: '#6B7280', fontSize: 9 },
  // Tinggi keterangan + jaraknya = KET_FOTO (tataFoto)
  fotoKet: {
    marginTop: 3,
    marginBottom: KET_FOTO - 12.5,
    lineHeight: 1,
    fontSize: 9.5,
    textAlign: 'center',
  },
});

/**
 * Satu blok TTD pelaksana: ruang tanda tangan, nama, NIP. `lebar` = ruang nama (pt); nama yang
 * lebih panjang diperkecil hurufnya supaya tetap satu baris (bawaan: kolom TTD 50% − padding).
 */
const TtdPelaksana = ({ pegawai, no, lebar = 224, kosong = '[Nama Pelaksana]' }) => {
  const [nama, nip] = String(pegawai || '').split('\n');
  return (
    <>
      <View style={{ height: 50 }} />
      <NamaTtd
        teks={`${no ? `${no}. ` : ''}${nama || kosong}`}
        font="Helvetica"
        ukuran={10.5}
        lebar={lebar}
      />
      <Text>{teksId(nip?.replace('NIP. ', '') || '[NIP]')}</Text>
    </>
  );
};

// Judul tidak boleh tertinggal sendirian di bawah halaman: judul + `pembuka` selalu satu halaman,
// dan judul baru diletakkan bila masih ada ruang untuk beberapa baris isi sesudahnya
// (`minPresenceAhead`; bagian `utuh` = isi biasanya pendek, minta ruang lebih). Isi sendiri boleh
// berlanjut ke halaman berikutnya, supaya isi panjang tidak meninggalkan halaman kosong.
const SISA_JUDUL = { biasa: 32, utuh: 46 };

const BagianLap = ({ huruf, judul, pembuka, utuh, children }) => (
  <View>
    <View wrap={false} minPresenceAhead={SISA_JUDUL[utuh ? 'utuh' : 'biasa']}>
      <View style={lapStyles.bagian}>
        <Text style={lapStyles.nomor}>{huruf}.</Text>
        <Text>{judul}</Text>
      </View>
      {pembuka && <View style={lapStyles.indent}>{pembuka}</View>}
    </View>
    <View style={lapStyles.indent}>{children}</View>
  </View>
);

const SubPoinLap = ({ no, judul, pembuka, utuh, children }) => (
  <View style={{ marginTop: 4 }}>
    <View wrap={false} minPresenceAhead={SISA_JUDUL[utuh ? 'utuh' : 'biasa']}>
      <View style={{ flexDirection: 'row' }}>
        <Text style={lapStyles.nomor}>{no}.</Text>
        <Text>{judul}</Text>
      </View>
      {pembuka && <View style={lapStyles.indent}>{pembuka}</View>}
    </View>
    <View style={lapStyles.indent}>{children}</View>
  </View>
);

const DaftarLap = ({ items, penanda }) =>
  items.map((teks, i) => (
    <View key={i} style={lapStyles.baris}>
      <Text style={lapStyles.nomor}>{penanda(i)}</Text>
      <Text style={lapStyles.isi}>{tanpaNomor(teks)}</Text>
    </View>
  ));

const ParagrafLap = ({ teks, kosong }) => {
  const baris = barisIsi(teks);
  return (baris.length ? baris : [kosong]).map((p, i) => (
    <Text key={i} style={lapStyles.paragraf}>
      {p}
    </Text>
  ));
};

// Teks bertanda (format 2, editor di atas kertas): paragraf rata kanan-kiri dengan inden baris
// pertama, daftar butir/angka/huruf bertingkat, serta tebal/miring/garis bawah.
const FONT_LAP = {
  '': 'Helvetica',
  b: 'Helvetica-Bold',
  i: 'Helvetica-Oblique',
  bi: 'Helvetica-BoldOblique',
};

const PotonganLap = ({ isi }) =>
  isi.map((p, k) => (
    <Text
      key={k}
      style={{
        fontFamily: FONT_LAP[`${p.b ? 'b' : ''}${p.i ? 'i' : ''}`],
        textDecoration: p.u ? 'underline' : 'none',
      }}
    >
      {p.teks}
    </Text>
  ));

// Butir sampai sepanjang ini (±10 baris) dicetak utuh dalam satu halaman; penutup sampai
// sepanjang ini dicetak satu halaman bersama tanda tangan
const BUTIR_UTUH = 1400;
const PENUTUP_UTUH = 1200;

const panjangIsi = (b) => (b ? b.isi.reduce((n, p) => n + p.teks.length, 0) : 0);

// awal = penanda daftar tertulis tingkat teratas ('huruf' di bawah judul bernomor, lihat
// rapikanDaftarManual); perataan & inden baris pertama milik tiap paragraf (b.rata, b.inden)
const TeksLap = ({ teks, kosong, awal }) => {
  const blok = uraiTeks(teks, { awal });
  if (!blok.length) return <Text style={lapStyles.paragraf}>{kosong}</Text>;
  const nomor = nomorButir(blok);
  const hasil = [];
  for (let k = 0; k < blok.length; k++) {
    const b = blok[k];
    if (b.jenis !== 'li') {
      hasil.push(satuBlokLap(b, k, nomor));
      continue;
    }
    // Nomor tidak boleh terpisah dari teksnya, dan butir tidak tertinggal sendirian di dasar
    // halaman tanpa penjelasannya: butir + paragraf lanjutan pertamanya satu kesatuan (kecuali
    // sangat panjang, maka boleh terpotong)
    const ikut = blok[k + 1]?.jenis === 'lanjut' ? blok[k + 1] : null;
    hasil.push(
      <View key={k} wrap={panjangIsi(b) + panjangIsi(ikut) > BUTIR_UTUH}>
        {satuBlokLap(b, k, nomor)}
        {ikut && satuBlokLap(ikut, k + 1, nomor)}
      </View>,
    );
    if (ikut) k++;
  }
  return hasil;
};

/** Satu blok teks bertanda Laporan Kegiatan: butir, paragraf lanjutan, atau paragraf. */
const satuBlokLap = (b, k, nomor) =>
  b.jenis === 'li' ? (
    <View key={k} style={[lapStyles.baris, { marginLeft: b.tingkat * 18 }]}>
      <Text style={lapStyles.nomor}>{nomor[k]}</Text>
      <Text style={[lapStyles.isi, lapStyles[b.rata]]}>
        <PotonganLap isi={b.isi} />
      </Text>
    </View>
  ) : b.jenis === 'lanjut' ? (
    // Paragraf lanjutan butir: sejajar teks butirnya, tanpa nomor & tanpa inden baris pertama
    <Text
      key={k}
      style={[lapStyles.lanjut, lapStyles[b.rata], { marginLeft: (b.tingkat + 1) * 18 }]}
    >
      <PotonganLap isi={b.isi} />
    </Text>
  ) : (
    <Text
      key={k}
      style={[menjorok(b) ? lapStyles.paragraf : lapStyles.paragrafRata, lapStyles[b.rata]]}
    >
      {/* textIndent baru berlaku bila anak pertama berupa teks, bukan <Text> bersarang */}
      {'\u200b'}
      <PotonganLap isi={b.isi} />
    </Text>
  );

// F4 / Folio 21,5 × 33 cm (pt)
const UKURAN_F4 = [609.45, 935.43];

const LaporanKegiatan = ({ data }) => {
  // format 2 = isian teks bertanda dari editor di atas kertas; berkas lama memakai aturan lama
  const baru = data.lap_format === 2;
  const Isi = baru ? TeksLap : ParagrafLap;
  const dasar = (Array.isArray(data.dasar) ? data.dasar : []).filter(Boolean);
  const pelaksana = Array.isArray(data.pegawai_list) ? data.pegawai_list : [];
  const hasil = barisIsi(data.lap_hasil);
  const huruf = (i) => `${String.fromCharCode(97 + i)}.`;

  // B.1 Pelaksana: a., b., c. … masing-masing Nama / NIP / Pangkat/Gol. / Jabatan
  const kartuPelaksana = (pelaksana.length ? pelaksana : ['[Nama Pelaksana]']).map((p, i) => {
    const l = p.split('\n');
    return (
      <View key={i} style={lapStyles.baris} wrap={false}>
        <Text style={lapStyles.nomor}>{huruf(i)}</Text>
        <View style={{ flex: 1 }}>
          {[
            ['Nama', l[0]?.toUpperCase()],
            [labelId(l[1]?.replace('NIP. ', '')), nomorId(l[1]?.replace('NIP. ', ''))],
            ['Pangkat/Gol.', l[2]?.replace('Pangkat: ', '')],
            ['Jabatan', l[3]?.replace('Jabatan: ', '')],
          ].map(([label, nilai]) => (
            <View key={label} style={{ flexDirection: 'row' }}>
              <Text style={lapStyles.kvLabel}>{label}</Text>
              <Text style={{ flex: 1 }}>: {nilai || '-'}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  });

  // B.2 Waktu dan Tempat: dari tanggal berangkat–kembali & tujuan SPD (format 2: bisa disunting)
  const berangkat = data.tanggal_berangkat;
  const kembali = data.tanggal_kembali;
  const waktu = berangkat
    ? `${fmtTanggalPanjang(berangkat)}${kembali && kembali !== berangkat ? ` s.d. ${fmtTanggalPanjang(kembali)}` : ''}`
    : '[Tanggal kegiatan]';
  const waktuTempat = baru
    ? data.lap_waktu_tempat
    : `Kegiatan dilaksanakan pada tanggal ${waktu} bertempat di ${data.tempat_tujuan || '[Tempat kegiatan]'}.`;

  // D. Simpulan dan Saran (berkas lama: isian Rekomendasi ikut dicetak di sini)
  const simpulan = baru
    ? data.lap_kesimpulan
    : [data.lap_kesimpulan, data.lap_rekomendasi].filter(Boolean).join('\n');

  // Penanda tangan. Berkas lama: setiap pelaksana Surat Perintah (tanpa pelaksana: penanda tangan
  // lama). Format 2 menurut pilihan di form: semua pelaksana yang ada di SPBy, penanggung jawab
  // yang dipilih untuk laporan itu, atau keduanya (penanggung jawab di blok terpisah di bawahnya).
  const mode = baru ? data.lap_ttd_mode || 'pelaksana' : 'pelaksana';
  const daftarTtd = baru
    ? Array.isArray(data.lap_ttd_pelaksana) && data.lap_ttd_pelaksana.length
      ? data.lap_ttd_pelaksana
      : pelaksana
    : pelaksana.length
      ? pelaksana
      : [data.lap_ttd];
  const tempatTanggal = (
    <>
      <View style={{ flexDirection: 'row' }}>
        <Text style={lapStyles.ttdLabel}>Dikeluarkan di</Text>
        <Text>: {data.lap_tempat_terbit || 'Singaraja'}</Text>
      </View>
      <View style={{ flexDirection: 'row' }}>
        <Text style={lapStyles.ttdLabel}>Pada tanggal</Text>
        <Text>: {fmtTanggalPanjang(data.lap_tanggal)}</Text>
      </View>
    </>
  );
  const rowTtd = (baris, r) => (
    <View key={r} style={lapStyles.ttdBaris} wrap={false}>
      {baris.map((p, k) => (
        <View key={k} style={lapStyles.ttdKolom}>
          <TtdPelaksana pegawai={p} no={r * 2 + k + 1} />
        </View>
      ))}
    </View>
  );

  // Penanggung jawab laporan (dipilih di form); beda dari pelaksana utama dokumen Fase 3
  const PJ_KOSONG = '[Nama Penanggung Jawab]';
  const ttdPj = <TtdPelaksana pegawai={data.lap_penanggung_jawab} kosong={PJ_KOSONG} />;

  // Satu penanda tangan rata kanan (bawaan 48% lebar isi), melebar ke kiri bila nama panjang
  const ttdTunggal = (pegawai, judul, bertanggal, gaya, kosong) => (
    <KotakTtd
      style={gaya}
      min={230}
      maks={480}
      baris={[
        [String(pegawai || '').split('\n')[0], 'Helvetica', 10.5],
        [judul, 'Helvetica', 10.5],
      ]}
    >
      {(lebar) => (
        <>
          {bertanggal && tempatTanggal}
          <Text style={bertanggal ? { marginTop: 6 } : undefined}>{judul}</Text>
          <TtdPelaksana pegawai={pegawai} lebar={lebar} kosong={kosong} />
        </>
      )}
    </KotakTtd>
  );

  // Semua pelaksana: satu orang di kanan; lebih dari satu disusun dua kolom bernomor (baris
  // ganjil terakhir di tengah)
  const ttdPelaksana = () => {
    if (daftarTtd.length === 1) {
      return ttdTunggal(daftarTtd[0], 'Pegawai yang Melaksanakan Tugas,', true, { marginTop: 20 });
    }
    const barisTtd = [];
    for (let i = 0; i < daftarTtd.length; i += 2) barisTtd.push(daftarTtd.slice(i, i + 2));
    return (
      <>
        {/* Tempat/tanggal + judul tidak boleh terpisah dari baris TTD pertama */}
        <View wrap={false}>
          <View style={lapStyles.ttd}>{tempatTanggal}</View>
          <Text style={lapStyles.ttdJudul}>Pegawai yang Melaksanakan Tugas,</Text>
          {rowTtd(barisTtd[0], 0)}
        </View>
        {barisTtd.slice(1).map((baris, r) => rowTtd(baris, r + 1))}
      </>
    );
  };

  // Keduanya: satu pelaksana → Penanggung Jawab di kiri & pelaksana di kanan dalam satu baris;
  // beberapa pelaksana → kolom pelaksana, lalu Penanggung Jawab di tengah di bawahnya. Semua blok
  // rata tengah supaya sejajar.
  const ttdKeduanya = () => {
    if (daftarTtd.length > 1) {
      return (
        <>
          {ttdPelaksana()}
          <View wrap={false} style={lapStyles.ttdTengah}>
            <Text>Penanggung Jawab,</Text>
            {ttdPj}
          </View>
        </>
      );
    }
    return (
      <View wrap={false}>
        <View style={lapStyles.ttd}>{tempatTanggal}</View>
        <View style={lapStyles.ttdBaris}>
          <View style={lapStyles.ttdKolom}>
            <Text style={lapStyles.ttdSebutan}>Penanggung Jawab,</Text>
            {ttdPj}
          </View>
          <View style={lapStyles.ttdKolom}>
            <Text style={lapStyles.ttdSebutan}>Pegawai yang Melaksanakan Tugas,</Text>
            <TtdPelaksana pegawai={daftarTtd[0]} />
          </View>
        </View>
      </View>
    );
  };

  const ukuran = baru && data.lap_ukuran === 'F4' ? UKURAN_F4 : 'A4';
  return (
    <>
      <Page size={ukuran} style={lapStyles.page}>
        <KopSurat />
        <Text style={lapStyles.judul}>LAPORAN KEGIATAN</Text>
        <Text style={lapStyles.subjudul}>{data.lap_judul || '[Judul Kegiatan]'}</Text>

        <BagianLap huruf="A" judul="Pendahuluan">
          <SubPoinLap no={1} judul="Umum" utuh>
            <Isi awal="huruf" teks={data.lap_pendahuluan} kosong="[Umum]" />
          </SubPoinLap>
          <SubPoinLap no={2} judul="Maksud dan Tujuan" utuh>
            <Isi awal="huruf" teks={data.lap_maksud} kosong="[Maksud dan tujuan]" />
          </SubPoinLap>
          <SubPoinLap no={3} judul="Ruang Lingkup" utuh>
            <Isi awal="huruf" teks={data.lap_ruang_lingkup} kosong="[Ruang lingkup]" />
          </SubPoinLap>
          <SubPoinLap no={4} judul="Dasar">
            {baru ? (
              <TeksLap awal="huruf" teks={data.lap_dasar} kosong="[Dasar]" />
            ) : (
              <DaftarLap items={dasar.length ? dasar : ['[Dasar]']} penanda={huruf} />
            )}
          </SubPoinLap>
        </BagianLap>

        <BagianLap huruf="B" judul="Kegiatan yang dilaksanakan">
          <SubPoinLap no={1} judul="Pelaksana Kegiatan" pembuka={kartuPelaksana[0]}>
            {kartuPelaksana.slice(1)}
          </SubPoinLap>
          <SubPoinLap no={2} judul="Waktu dan Tempat Kegiatan" utuh>
            <Isi awal="huruf" teks={waktuTempat} kosong="[Waktu dan tempat kegiatan]" />
          </SubPoinLap>
          <SubPoinLap no={3} judul="Uraian Kegiatan">
            <Isi awal="huruf" teks={data.lap_pelaksanaan} kosong="[Uraian kegiatan]" />
          </SubPoinLap>
        </BagianLap>

        <BagianLap huruf="C" judul="Hasil yang dicapai">
          {baru ? (
            <TeksLap teks={data.lap_hasil} kosong="[Hasil yang dicapai]" />
          ) : hasil.length > 1 ? (
            <DaftarLap items={hasil} penanda={(i) => `${i + 1}.`} />
          ) : (
            <ParagrafLap teks={hasil[0] && tanpaNomor(hasil[0])} kosong="[Hasil yang dicapai]" />
          )}
        </BagianLap>

        <BagianLap huruf="D" judul="Simpulan dan Saran" utuh>
          <Isi teks={simpulan} kosong="[Simpulan dan saran]" />
        </BagianLap>

        {/* Penutup + tanda tangan satu halaman (tanda tangan tidak sendirian di halaman
            terakhir), kecuali penutupnya panjang */}
        <View wrap={String(data.lap_penutup || '').length > PENUTUP_UTUH}>
          <BagianLap huruf="E" judul="Penutup" utuh>
            <Isi teks={data.lap_penutup} kosong="[Penutup]" />
          </BagianLap>

          {mode === 'utama'
            ? ttdTunggal(
                data.lap_penanggung_jawab,
                'Penanggung Jawab,',
                true,
                { marginTop: 20 },
                PJ_KOSONG,
              )
            : mode === 'keduanya'
              ? ttdKeduanya()
              : ttdPelaksana()}
        </View>
      </Page>
      <LampiranFotoLaporan data={data} ukuran={ukuran} />
    </>
  );
};

/**
 * Halaman lampiran foto dokumentasi Laporan Kegiatan (`data.lap_foto`: data URL per foto, diisi
 * modul LPJ tepat sebelum PDF disusun; `null` = foto gagal dimuat; `data.lap_foto_rasio`: rasio
 * lebar/tinggi tiap foto). Susunan & ukuran foto dari `tataFoto` (@/utils/tataFoto), sama dengan
 * pratinjau kertas di form Laporan Kegiatan. Tanpa foto → tidak ada halaman.
 */
const LampiranFotoLaporan = ({ data, ukuran }) => {
  const foto = Array.isArray(data.lap_foto) ? data.lap_foto : [];
  if (!foto.length) return null;
  const rasio = Array.isArray(data.lap_foto_rasio) ? data.lap_foto_rasio : [];
  const { halaman } = tataFoto(
    foto.map((_, i) => rasio[i]),
    ukuran === 'A4' ? 'A4' : 'F4',
  );
  return halaman.map((baris, h) => (
    <Page key={h} size={ukuran} style={lapStyles.page}>
      {h === 0 && (
        <>
          <Text style={lapStyles.judul}>LAMPIRAN DOKUMENTASI KEGIATAN</Text>
          <Text style={lapStyles.subjudul}>{data.lap_judul || '[Judul Kegiatan]'}</Text>
        </>
      )}
      {baris.map((b, r) => (
        <View key={r} style={lapStyles.fotoBaris}>
          {b.foto.map((f, k) => {
            const ukuranFoto = { width: f.lebar, height: b.tinggi };
            return (
              <View key={f.indeks} style={{ width: f.lebar, marginLeft: k ? JARAK_FOTO : 0 }}>
                {foto[f.indeks] ? (
                  <Image src={foto[f.indeks]} style={[lapStyles.foto, ukuranFoto]} />
                ) : (
                  <View style={[lapStyles.foto, lapStyles.fotoGagal, ukuranFoto]}>
                    <Text>[Foto tidak dapat dimuat]</Text>
                  </View>
                )}
                <Text style={lapStyles.fotoKet}>Foto {f.indeks + 1}</Text>
              </View>
            );
          })}
        </View>
      ))}
    </Page>
  ));
};

// ─── LEMBAR VERIFIKASI PPK ────────────────────────────────────────────────────
// Lembar Verifikasi berkas LPJ (LembarSheet purwarupa admin). `data.lembar` disusun modul LPJ
// (dataLembar di lpj/utils/verifikasiLogic.js): { id, jenisTeks, meta, nom, rows,
// catatan }. Bingkai, huruf tebal, dan warna mengikuti lembar cetak yang dipakai kantor.
// Huruf standar PDF tidak punya tanda centang, jadi centang digambar dengan SVG.
const LV_GARIS = '#111827';
const LV_MERAH = '#C00000';
const LV_BIRU = '#4472C4';

// `rapat` = jarak & huruf lebih kecil, supaya berkas dengan banyak Item MAK tetap satu halaman;
// `tepi` = jarak bingkai ke tepi atas & bawah kertas
const buatLvStyles = (rapat, tepi) =>
  StyleSheet.create({
    page: {
      paddingVertical: tepi,
      paddingHorizontal: 64,
      fontFamily: 'Helvetica',
      fontSize: rapat ? 8.5 : 9.5,
      color: '#111827',
    },
    // Bingkai ganda: garis luar tebal, garis dalam tipis, setinggi halaman
    bingkaiLuar: { borderWidth: 4, borderColor: LV_GARIS, padding: 1.5 },
    bingkai: { borderWidth: 1, borderColor: LV_GARIS, minHeight: 812 - 2 * tepi },
    kepala: { flexDirection: 'row', borderBottomWidth: 0.8, borderColor: LV_GARIS },
    judul: {
      flex: 1,
      paddingVertical: rapat ? 8 : 18,
      textAlign: 'center',
      fontFamily: 'Helvetica-Bold',
      fontSize: 18,
      lineHeight: 1.15,
    },
    ppk: {
      flex: 1,
      borderLeftWidth: 2.5,
      borderColor: LV_GARIS,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 8,
    },
    ppkB: { fontFamily: 'Helvetica-Bold', fontSize: 18, color: LV_BIRU },
    ppkS: { fontFamily: 'Helvetica-Bold', fontSize: 11, marginTop: 3, color: LV_BIRU },
    meta: {
      paddingTop: rapat ? 6 : 10,
      paddingHorizontal: 20,
      borderBottomWidth: 0.8,
      borderColor: LV_GARIS,
      fontFamily: 'Helvetica-Bold',
    },
    grup: { marginBottom: rapat ? 5 : 10 },
    baris: { flexDirection: 'row', marginVertical: 1 },
    dt: { width: 62 },
    dtLebar: { width: 118 },
    dd: { flex: 1 },
    items: { width: '100%' },
    item: { flexDirection: 'row', marginBottom: 1 },
    itemKode: { width: 52 },
    itemNama: { flex: 1 },
    itemNilai: { width: 92, textAlign: 'right' },
    tabel: {
      marginTop: rapat ? 8 : 12,
      marginHorizontal: 24,
      borderWidth: 0.8,
      borderTopWidth: 0,
      borderColor: LV_GARIS,
    },
    tr: { flexDirection: 'row', borderTopWidth: 0.8, borderColor: LV_GARIS },
    th: { fontFamily: 'Helvetica-Bold', textAlign: 'center' },
    cNo: {
      width: 30,
      padding: 3,
      paddingVertical: rapat ? 1.5 : 3,
      textAlign: 'center',
      borderRightWidth: 0.8,
      borderColor: LV_GARIS,
    },
    cDok: {
      flex: 1,
      padding: 3,
      paddingVertical: rapat ? 1.5 : 3,
      paddingLeft: 5,
      borderRightWidth: 0.8,
      borderColor: LV_GARIS,
    },
    cCek: {
      width: 42,
      padding: 3,
      paddingVertical: rapat ? 1.5 : 3,
      alignItems: 'center',
      justifyContent: 'center',
      borderRightWidth: 0.8,
      borderColor: LV_GARIS,
    },
    cKet: { width: 96, padding: 3, paddingVertical: rapat ? 1.5 : 3, paddingLeft: 5 },
    catatan: {
      minHeight: rapat ? 18 : 24,
      paddingVertical: rapat ? 2.5 : 4,
      paddingHorizontal: 5,
      borderTopWidth: 0.8,
      borderColor: LV_GARIS,
    },
    merah: { color: LV_MERAH },
    // Dua kotak paraf di kanan bawah; sisa ruang dibagi di atas (3) dan di bawahnya (2)
    ruangAtas: { flexGrow: 3, minHeight: 14 },
    ruangBawah: { flexGrow: 2, minHeight: 12 },
    paraf: { flexDirection: 'row', justifyContent: 'flex-end', paddingRight: 46 },
    parafKotak: {
      width: 80,
      height: 70,
      marginLeft: 26,
      borderWidth: 0.8,
      borderColor: LV_GARIS,
    },
    parafLabel: {
      paddingVertical: 4,
      textAlign: 'center',
      borderBottomWidth: 0.8,
      borderColor: LV_GARIS,
    },
    labelDaftar: { marginBottom: 3 },
    kaki: { marginTop: 6, fontSize: 7.5, color: '#6b7280' },
  });
const lvStyles = buatLvStyles(false, 64);
// Makin banyak Item MAK, makin sempit jarak ke tepi kertas
const lvStylesItem = (jumlah) => buatLvStyles(true, jumlah <= 4 ? 64 : jumlah <= 6 ? 40 : 22);

const LvCentang = () => (
  <Svg width={10} height={10} viewBox="0 0 24 24">
    <Path d="M4 12.5l5 5L20 6.5" stroke="#111827" strokeWidth={3} fill="none" />
  </Svg>
);

const lvRupiah = (n) => 'Rp.' + Math.round(Number(n) || 0).toLocaleString('id-ID') + ',-';
const lvRupiahAtauStrip = (n) => (n == null ? '—' : lvRupiah(n));
// "Tiket PP (Pulang Pergi)" → "Tiket PP", "Biaya Penginapan / Hotel" → "Penginapan / Hotel"
const lvItemSingkat = (label) =>
  String(label || '')
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/^Biaya\s+/i, '')
    .trim();

const LvDaftarItem = ({ lv, lines, nilai }) => (
  <View style={lv.items}>
    {lines.map((ln) => (
      <View key={ln.key} style={lv.item}>
        <Text style={lv.itemKode}>{ln.kode}</Text>
        <Text style={lv.itemNama}>{lvItemSingkat(ln.label)}</Text>
        <Text style={lv.itemNilai}>{lvRupiahAtauStrip(nilai(ln))}</Text>
      </View>
    ))}
  </View>
);

const LembarVerifikasi = ({ data }) => {
  const l = data.lembar || {};
  const nom = l.nom || { lines: [] };
  const rows = l.rows || [];
  const lv = nom.multi ? lvStylesItem(nom.lines.length) : lvStyles;
  return (
    <Page size="A4" style={lv.page}>
      <View style={lv.bingkaiLuar}>
        <View style={lv.bingkai}>
          <View style={lv.kepala}>
            <Text style={lv.judul}>{'LEMBAR\nVERIFIKASI'}</Text>
            <View style={lv.ppk}>
              <Text style={lv.ppkB}>PPK</Text>
              <Text style={lv.ppkS}>{l.jenisTeks || ''}</Text>
            </View>
          </View>

          <View style={lv.meta}>
            {(l.meta || []).map((grup, gi) => (
              <View key={gi} style={lv.grup}>
                {grup.map(([label, nilai]) => (
                  <View key={label} style={lv.baris}>
                    <Text style={gi === 2 ? lv.dtLebar : lv.dt}>{label}</Text>
                    <Text>: </Text>
                    {label === 'Jumlah' && nom.multi ? (
                      <View style={lv.dd}>
                        <LvDaftarItem lv={lv} lines={nom.lines} nilai={(ln) => ln.nilai} />
                      </View>
                    ) : (
                      <Text style={lv.dd}>{nilai || '—'}</Text>
                    )}
                  </View>
                ))}
              </View>
            ))}
          </View>

          <View style={lv.tabel}>
            <View style={[lv.tr, lv.th]}>
              <Text style={lv.cNo}>No.</Text>
              <Text style={lv.cDok}>Kelengkapan Dokumen</Text>
              <Text style={lv.cCek}>Staf PPK</Text>
              <Text style={lv.cCek}>PPK</Text>
              <Text style={lv.cKet}>Keterangan</Text>
            </View>
            {rows.map((r, i) => (
              <View key={r.label} style={lv.tr} wrap={false}>
                <Text style={lv.cNo}>{i + 1}</Text>
                <Text style={lv.cDok}>{r.label}</Text>
                <View style={lv.cCek}>{r.staf && <LvCentang />}</View>
                {/* PPK & Keterangan sengaja kosong: diisi tangan setelah dicetak */}
                <View style={lv.cCek} />
                <View style={lv.cKet} />
              </View>
            ))}
            <View style={lv.tr} wrap={false}>
              <Text style={lv.cNo}>{rows.length + 1}</Text>
              <Text style={lv.cDok}>POK Terakhir</Text>
              <View style={lv.cCek} />
              <View style={lv.cCek} />
              <Text style={lv.cKet}>{nom.multi || nom.pok == null ? '' : lvRupiah(nom.pok)}</Text>
            </View>
            {/* Baris SPP: semua kolomnya kosong untuk diisi tangan */}
            <View style={lv.tr} wrap={false}>
              <Text style={lv.cNo}>{rows.length + 2}</Text>
              <Text style={lv.cDok}>SPP</Text>
              <View style={lv.cCek} />
              <View style={lv.cCek} />
              <View style={lv.cKet} />
            </View>

            <View style={lv.catatan} wrap={false}>
              <Text style={lv.merah}>Catatan Staf PPK: {l.catatan || ''}</Text>
            </View>
            {nom.multi && (
              <View style={lv.catatan} wrap={false}>
                <Text style={lv.labelDaftar}>POK terakhir :</Text>
                <LvDaftarItem lv={lv} lines={nom.lines} nilai={(ln) => ln.pok} />
              </View>
            )}
            <View style={lv.catatan} wrap={false}>
              <Text>Catatan PPK:</Text>
            </View>
            <View style={lv.catatan} wrap={false}>
              {nom.multi ? (
                <>
                  <Text style={lv.labelDaftar}>Sisa Anggaran Setelah Tagihan ini :</Text>
                  <LvDaftarItem lv={lv} lines={nom.lines} nilai={(ln) => ln.sisa} />
                </>
              ) : (
                <Text>Sisa Anggaran Setelah Tagihan ini : {lvRupiahAtauStrip(nom.sisa)}</Text>
              )}
            </View>
          </View>

          <View style={lv.ruangAtas} />
          <View style={lv.paraf} wrap={false}>
            {['Paraf PPK', 'Paraf KPA'].map((label) => (
              <View key={label} style={lv.parafKotak}>
                <Text style={lv.parafLabel}>{label}</Text>
              </View>
            ))}
          </View>
          <View style={lv.ruangBawah} />
        </View>
      </View>
      {l.id ? <Text style={lv.kaki}>{l.id}</Text> : null}
    </Page>
  );
};

// Diekspor supaya modul LPJ bisa mencetak langsung (pdf().toBlob()) tanpa membuka pratinjau
export const MyPdfDocument = ({ surat, data, packItem }) => (
  <Document>
    {surat.id === 'nota-dinas' ? (
      <Page
        size="A4"
        style={{
          ...styles.page,
          paddingTop: 40,
          paddingLeft: 40,
          paddingRight: 30,
          paddingBottom: 40,
        }}
      >
        <NotaDinas data={data} />
      </Page>
    ) : surat.id === 'rincian-perjalanan-tugas' ? (
      <RincianPerjalananTugas data={data} />
    ) : surat.id === 'surat-perintah-bayar' ? (
      <Page
        size="A4"
        style={{
          ...styles.page,
          paddingTop: 40,
          paddingLeft: 40,
          paddingRight: 30,
          paddingBottom: 40,
        }}
      >
        <SuratPerintahBayar data={data} />
      </Page>
    ) : surat.id === 'kwitansi' ? (
      <Kwitansi data={data} />
    ) : surat.id === 'rincian-spby' ? (
      <RincianSPBy data={data} />
    ) : surat.id === 'nominatif' ? (
      <Nominatif data={data} />
    ) : surat.id === 'surat-pernyataan-pengeluaran' ? (
      <SuratPernyataanPengeluaran data={data} />
    ) : surat.id === 'surat-perjalanan-dinas' ? (
      <SuratPerjalananDinas data={data} />
    ) : surat.id === 'sptjm-pelaksana' ? (
      <SPTJMPelaksana data={data} packItem={packItem} />
    ) : surat.id === 'laporan' ? (
      <LaporanKegiatan data={data} />
    ) : surat.id === 'lembar-verifikasi' ? (
      <LembarVerifikasi data={data} />
    ) : surat.id === 'surat-perintah' ? (
      <>
        <Page size="A4" style={styles.page}>
          <KopSurat />
          <SuratPerintah data={data} />
        </Page>
        {kepadaTerlampir(data) && <LampiranSuratPerintah data={data} />}
      </>
    ) : (
      <Page size="A4" style={styles.page}>
        <KopSurat />
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <Text style={{ color: 'gray' }}>Template belum dikonfigurasi.</Text>
        </View>
      </Page>
    )}
  </Document>
);

// ─── KOMPONEN PREVIEWER ───────────────────────────────────────────────────
export default function SuratPreviewCanvas({ surat, formData, packItem }) {
  // Gunakan teknik Debounce (tunda render) selama 600ms.
  // Ini akan mencegah PDF iframe berkedip (blinking) saat user sedang asyik mengetik.
  const [debouncedFormData, setDebouncedFormData] = React.useState(formData);

  React.useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedFormData(formData);
    }, 600);
    return () => clearTimeout(handler);
  }, [formData]);

  const displayData = useMemo(
    () => isiPlaceholder(surat, debouncedFormData),
    [surat, debouncedFormData],
  );

  // Gunakan useMemo untuk merender PDFViewer HANYA ketika displayData benar-benar berubah.
  // Ini mencegah PDFViewer me-render ulang saat props formData masuk dengan cepat.
  const pdfElement = useMemo(
    () => (
      <PDFViewer style={{ width: '100%', height: '100%', border: 'none' }} showToolbar={true}>
        <MyPdfDocument surat={surat} data={displayData} packItem={packItem} />
      </PDFViewer>
    ),
    [surat, displayData, packItem],
  );

  if (!surat) return null;

  return <div className="w-full h-full bg-slate-200">{pdfElement}</div>;
}

const NotaDinas = ({ data }) => {
  // Hitung total dari detail_transaksi
  let totalJumlah = 0;
  if (Array.isArray(data.detail_transaksi)) {
    totalJumlah = data.detail_transaksi.reduce((sum, row) => {
      const val = parseInt(row.jumlah?.toString().replace(/[^0-9]/g, ''), 10) || 0;
      return sum + val;
    }, 0);
  }

  // Format mata uang
  const formatRupiah = (angka) => {
    return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0 }).format(angka);
  };

  const { nama: namaPenerima } = penerimaUang(data);

  // Penanda tangan: pelaksana utama; tanpa itu pelaksana pertama
  const pelaksana = (data.pelaksana_utama || data.pegawai_list?.[0])?.split('\n') || [];
  const namaPelaksana = pelaksana[0] || '[NAMA PELAKSANA]';
  const nipPelaksana = pelaksana[1]?.replace('NIP. ', '') || '[NIP PELAKSANA]';
  // "Dari" = penerima; tanpa transaksi: penanda tangan
  const namaDari = data.detail_transaksi?.length ? namaPenerima : namaPelaksana;

  return (
    <View style={{ fontSize: 11, fontFamily: 'Helvetica', lineHeight: 1.5, paddingRight: 20 }}>
      {/* HEADER */}
      <View style={{ alignItems: 'center', marginBottom: 20 }}>
        <Text style={{ fontFamily: 'Helvetica-Bold', textDecoration: 'underline', fontSize: 12 }}>
          NOTA DINAS
        </Text>
      </View>

      <View style={{ flexDirection: 'row', marginBottom: 5 }}>
        <View style={{ width: 80 }}>
          <Text>Yth.</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text>: Kepala Kantor Imigrasi Kelas II TPI Buleleng</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', marginBottom: 5 }}>
        <View style={{ width: 80 }}>
          <Text>Dari</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text>: {namaDari.toUpperCase()}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', marginBottom: 20 }}>
        <View style={{ width: 80 }}>
          <Text>Tanggal</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text>: {data.tanggal_spby ? fmtDateDash(data.tanggal_spby) : '[Tanggal]'}</Text>
        </View>
      </View>

      {/* BODY */}
      <View style={{ marginBottom: 15, textAlign: 'justify' }}>
        <Text>
          Sehubungan dengan pelaksanaan kegiatan pada DIPA Kantor Imigrasi Kelas II TPI Buleleng
          Nomor SP DIPA-137.03.2.92951/202 tanggal 01 Desember 2025 bersama ini kami sampaikan
          usulan rencana kegiatan seperti tersebut dibawah ini :
        </Text>
      </View>

      {/* TABLE */}
      <View
        style={{ borderTop: '1px solid black', borderLeft: '1px solid black', marginBottom: 20 }}
      >
        {/* Table Header */}
        <View
          style={{
            flexDirection: 'row',
            borderBottom: '1px solid black',
            fontFamily: 'Helvetica-Bold',
            textAlign: 'center',
            alignItems: 'center',
          }}
        >
          <View style={{ width: '5%', borderRight: '1px solid black', padding: 4 }}>
            <Text>No</Text>
          </View>
          <View style={{ width: '22%', borderRight: '1px solid black', padding: 4 }}>
            <Text>No SPBY</Text>
          </View>
          <View style={{ width: '38%', borderRight: '1px solid black', padding: 4 }}>
            <Text>Uraian</Text>
          </View>
          <View style={{ width: '20%', borderRight: '1px solid black', padding: 4 }}>
            <Text>Penerima</Text>
          </View>
          <View style={{ width: '15%', borderRight: '1px solid black', padding: 4 }}>
            <Text>Jumlah (Rp)</Text>
          </View>
        </View>

        {/* Table Row */}
        <View style={{ flexDirection: 'row', borderBottom: '1px solid black' }}>
          <View
            style={{ width: '5%', borderRight: '1px solid black', padding: 4, textAlign: 'center' }}
          >
            <Text>1</Text>
          </View>
          <View
            style={{
              width: '22%',
              borderRight: '1px solid black',
              padding: 4,
              textAlign: 'center',
            }}
          >
            <Text>{data.nomor_bundle || '[No SPBY]'}</Text>
          </View>
          <View
            style={{
              width: '38%',
              borderRight: '1px solid black',
              padding: 4,
              textAlign: 'justify',
            }}
          >
            <Text>{data.uraian || data.detail_transaksi?.[0]?.uraian || '[Uraian Kegiatan]'}</Text>
          </View>
          <View style={{ width: '20%', borderRight: '1px solid black', padding: 4 }}>
            <Text>{namaPenerima}</Text>
          </View>
          <View
            style={{ width: '15%', borderRight: '1px solid black', padding: 4, textAlign: 'right' }}
          >
            <Text>{formatRupiah(totalJumlah)}</Text>
          </View>
        </View>

        {/* Table Footer */}
        <View
          style={{
            flexDirection: 'row',
            borderBottom: '1px solid black',
            fontFamily: 'Helvetica-Bold',
          }}
        >
          <View
            style={{ width: '85%', borderRight: '1px solid black', padding: 4, textAlign: 'right' }}
          >
            <Text>Jumlah</Text>
          </View>
          <View
            style={{ width: '15%', borderRight: '1px solid black', padding: 4, textAlign: 'right' }}
          >
            <Text>{formatRupiah(totalJumlah)}</Text>
          </View>
        </View>
      </View>

      {/* FOOTER / TTD */}
      <KotakTtd
        style={{ marginTop: 20 }}
        gayaIsi={{ textAlign: 'center' }}
        min={250}
        maks={505}
        baris={[[namaPelaksana.toUpperCase(), 'Helvetica-Bold', 11]]}
      >
        {(lebar) => (
          <>
            <Text style={{ marginBottom: 15 }}>
              Singaraja, {data.tanggal_spby ? fmtDateDash(data.tanggal_spby) : '[Tanggal]'}
            </Text>
            <Text style={{ marginBottom: 60 }}>Pelaksana,</Text>
            <NamaTtd
              teks={namaPelaksana.toUpperCase()}
              font="Helvetica-Bold"
              ukuran={11}
              lebar={lebar}
            />
            <Text>{teksId(nipPelaksana)}</Text>
          </>
        )}
      </KotakTtd>
    </View>
  );
};
